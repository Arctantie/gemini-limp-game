import Peer, { type DataConnection } from 'peerjs';
import {
  generateRoomCode,
  sanitizeRoomCode,
  toPeerId,
  type NetMessage,
  type NetRole,
} from './protocol';

export type PeerConnectionState =
  | 'IDLE'
  | 'CREATING'
  | 'WAITING'
  | 'CONNECTING'
  | 'CONNECTED'
  | 'ERROR'
  | 'DISCONNECTED';

export interface PeerSessionCallbacks {
  onStateChange: (state: PeerConnectionState, detail?: string) => void;
  /** `slot` is the sending guest's slot (1..3) when received by the host. */
  onMessage: (msg: NetMessage, slot?: number) => void;
  /** Host only: a guest took a slot (1..3). */
  onPeerJoin?: (slot: number) => void;
  /** Host only: a guest left a slot while other guests are still connected. */
  onPeerLeave?: (slot: number) => void;
  onDisconnect: (reason: string) => void;
}

const CONNECT_TIMEOUT_MS = 14000;
const WS_KEEPALIVE_MS = 15000;

interface RelayControlMessage {
  _relay: 'HOSTED' | 'PAIRED' | 'PEER_LEFT' | 'ERROR' | 'PONG';
  code?: string;
  role?: NetRole;
  slot?: number;
  message?: string;
  reason?: string;
}

function getRelayWebSocketUrl(): string {
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}/ws`;
}

/**
 * Dual-transport 1v1 Multiplayer Session:
 * 1. Primary: Same-origin WebSocket room relay (`/ws` on `server.js` over HTTPS/WSS port 443) —
 *    connects reliably across mobile 4G/5G CGNAT, home Wi-Fi, and restricted school/office networks
 *    with zero NAT traversal failures and zero extra infrastructure cost.
 * 2. Fallback: PeerJS WebRTC DataChannels if the app is served from a static-only host without `/ws`.
 */
export class PeerSession {
  public role: NetRole | null = null;
  public roomCode = '';
  public state: PeerConnectionState = 'IDLE';
  /** Guest: my slot (1..3). Host: always 0. */
  public slot = 0;
  /** Host: currently connected guest slots. */
  public guestSlots = new Set<number>();
  private guestCapacity = 1;

  private ws: WebSocket | null = null;
  private wsKeepaliveTimer: number | null = null;
  private wsOpened = false;

  private peer: Peer | null = null;
  private conn: DataConnection | null = null;
  private connectTimer: number | null = null;
  private destroyed = false;

  private readonly cb: PeerSessionCallbacks;

  constructor(callbacks: PeerSessionCallbacks) {
    this.cb = callbacks;
  }

  public get isConnected(): boolean {
    return this.state === 'CONNECTED';
  }

  /** Host only: how many guests may join (1 for 1v1, 3 for online 2v2). */
  public setGuestCapacity(n: number): void {
    this.guestCapacity = Math.max(1, Math.min(3, n));
    if (this.role === 'HOST' && this.ws && this.ws.readyState === WebSocket.OPEN) {
      try {
        this.ws.send(JSON.stringify({ _relay: 'CAPACITY', max: this.guestCapacity }));
      } catch {
        // ignore
      }
    }
  }

  public hostRoom(): string {
    this.cleanup();
    this.destroyed = false;
    this.guestSlots.clear();
    this.slot = 0;
    this.role = 'HOST';
    this.roomCode = generateRoomCode();
    this.setState('CREATING', `Opening room ${this.roomCode}...`);

    this.connectViaRelay('HOST', this.roomCode);
    return this.roomCode;
  }

  public joinRoom(rawCode: string): void {
    const code = sanitizeRoomCode(rawCode);
    if (code.length < 4) {
      this.setState('ERROR', 'Enter a valid 5-character room code.');
      return;
    }

    this.cleanup();
    this.destroyed = false;
    this.role = 'GUEST';
    this.slot = 0;
    this.guestSlots.clear();
    this.roomCode = code;
    this.setState('CONNECTING', `Connecting to room ${code}...`);

    this.startConnectTimeout(code);
    this.connectViaRelay('JOIN', code);
  }

  public send(msg: NetMessage): void {
    if (this.destroyed) return;
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      try {
        this.ws.send(JSON.stringify(msg));
      } catch {
        // ignore transient close error
      }
      return;
    }
    if (this.conn && this.conn.open) {
      try {
        this.conn.send(msg);
      } catch {
        // ignore transient close error
      }
    }
  }

  public disconnect(notifyPeer = true, reason = 'Opponent left the lobby.'): void {
    if (notifyPeer && this.isConnected) {
      this.send({ type: 'LEAVE', reason });
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        try {
          this.ws.send(JSON.stringify({ _relay: 'LEAVE', reason }));
        } catch {
          // ignore
        }
      }
    }
    this.cleanup();
    this.role = null;
    this.roomCode = '';
    this.setState('IDLE');
  }

  /* ============================================================================
   * PRIMARY TRANSPORT: SAME-ORIGIN WEBSOCKET RELAY (/ws over WSS/WS)
   * ==========================================================================*/
  private connectViaRelay(action: 'HOST' | 'JOIN', code: string): void {
    if (typeof WebSocket === 'undefined') {
      this.fallbackToPeerJs(action, code);
      return;
    }

    let ws: WebSocket;
    try {
      ws = new WebSocket(getRelayWebSocketUrl());
    } catch {
      this.fallbackToPeerJs(action, code);
      return;
    }

    this.ws = ws;
    this.wsOpened = false;

    ws.onopen = () => {
      if (this.destroyed || this.ws !== ws) return;
      this.wsOpened = true;
      ws.send(JSON.stringify({ _relay: action, code }));
      this.startWsKeepalive(ws);
    };

    ws.onmessage = (ev: MessageEvent<string>) => {
      if (this.destroyed || this.ws !== ws) return;
      let parsed: unknown;
      try {
        parsed = JSON.parse(String(ev.data));
      } catch {
        return;
      }
      if (!parsed || typeof parsed !== 'object') return;

      // Relay control frame
      if ('_relay' in (parsed as Record<string, unknown>)) {
        const ctrl = parsed as RelayControlMessage;
        if (ctrl._relay === 'PONG') return;

        if (ctrl._relay === 'HOSTED') {
          if (this.guestCapacity > 1) {
            ws.send(JSON.stringify({ _relay: 'CAPACITY', max: this.guestCapacity }));
          }
          this.setState('WAITING', 'Waiting for opponent...');
          return;
        }
        if (ctrl._relay === 'PAIRED') {
          this.clearConnectTimer();
          const pairedSlot = ctrl.slot ?? 1;
          if (this.role === 'HOST') this.guestSlots.add(pairedSlot);
          else this.slot = pairedSlot;
          if (this.state !== 'CONNECTED') {
            this.setState('CONNECTED', `Connected to room ${this.roomCode}`);
          }
          if (this.role) {
            this.send({ type: 'HELLO', role: this.role });
          }
          if (this.role === 'HOST') this.cb.onPeerJoin?.(pairedSlot);
          return;
        }
        if (ctrl._relay === 'ERROR') {
          if (action === 'HOST' && ctrl.code === 'ROOM_TAKEN') {
            this.roomCode = generateRoomCode();
            ws.send(JSON.stringify({ _relay: 'HOST', code: this.roomCode }));
            return;
          }
          this.clearConnectTimer();
          this.cleanup();
          this.setState('ERROR', ctrl.message || 'Could not join room.');
          return;
        }
        if (ctrl._relay === 'PEER_LEFT') {
          if (this.role === 'HOST' && ctrl.slot) {
            this.guestSlots.delete(ctrl.slot);
            if (this.guestSlots.size > 0) {
              this.cb.onPeerLeave?.(ctrl.slot);
              return;
            }
          }
          this.handleRemoteClose(ctrl.reason || 'Opponent disconnected from the match.');
          return;
        }
        return;
      }

      // Game protocol message
      if ('type' in (parsed as Record<string, unknown>)) {
        const msg = parsed as NetMessage;
        if (msg.type === 'LEAVE') {
          this.handleRemoteClose(msg.reason ?? 'Opponent left the room.');
          return;
        }
        const fromSlot = (parsed as { _slot?: number })._slot;
        this.cb.onMessage(msg, fromSlot);
      }
    };

    ws.onerror = () => {
      if (this.destroyed || this.ws !== ws) return;
      // If the WebSocket never even opened (static host without /ws), fall back cleanly to PeerJS!
      if (!this.wsOpened) {
        this.closeWsOnly();
        this.fallbackToPeerJs(action, code);
      }
    };

    ws.onclose = () => {
      if (this.destroyed || this.ws !== ws) return;
      if (!this.wsOpened) {
        this.closeWsOnly();
        this.fallbackToPeerJs(action, code);
        return;
      }
      if (this.state === 'CONNECTED') {
        this.handleRemoteClose('Connection to room lost.');
      } else if (this.state === 'WAITING' || this.state === 'CREATING' || this.state === 'CONNECTING') {
        this.clearConnectTimer();
        this.cleanup();
        this.setState('ERROR', 'Connection to game server dropped. Please try again.');
      }
    };
  }

  private startWsKeepalive(ws: WebSocket): void {
    this.clearWsKeepalive();
    this.wsKeepaliveTimer = window.setInterval(() => {
      if (ws.readyState === WebSocket.OPEN) {
        try {
          ws.send(JSON.stringify({ _relay: 'PING' }));
        } catch {
          // ignore
        }
      }
    }, WS_KEEPALIVE_MS);
  }

  private clearWsKeepalive(): void {
    if (this.wsKeepaliveTimer !== null) {
      window.clearInterval(this.wsKeepaliveTimer);
      this.wsKeepaliveTimer = null;
    }
  }

  private closeWsOnly(): void {
    this.clearWsKeepalive();
    if (this.ws) {
      const s = this.ws;
      this.ws = null;
      s.onopen = null;
      s.onmessage = null;
      s.onerror = null;
      s.onclose = null;
      try {
        s.close();
      } catch {
        // ignore
      }
    }
  }

  /* ============================================================================
   * FALLBACK TRANSPORT: PEERJS WEBRTC P2P (for static-only hosting)
   * ==========================================================================*/
  private fallbackToPeerJs(action: 'HOST' | 'JOIN', code: string): void {
    if (this.destroyed) return;
    const iceConfig = {
      iceServers: [
        { urls: 'stun:stun.l.google.com:19302' },
        { urls: 'stun:stun1.l.google.com:19302' },
        { urls: 'stun:stun.cloudflare.com:3478' },
      ],
    };

    try {
      if (action === 'HOST') {
        const peer = new Peer(toPeerId(code), { debug: 0, config: iceConfig });
        this.peer = peer;
        peer.on('open', () => {
          if (this.destroyed) return;
          this.setState('WAITING', 'Waiting for opponent... (P2P)');
        });
        peer.on('connection', (incoming) => {
          if (this.destroyed || (this.conn && this.conn.open)) {
            incoming.close();
            return;
          }
          this.bindPeerConnection(incoming);
        });
        peer.on('error', (err) => {
          if (this.destroyed) return;
          const errType = (err as { type?: string })?.type ?? 'network error';
          this.setState(
            'ERROR',
            `Could not open P2P room (${errType}). Strict school/corporate Wi-Fi can block direct P2P.`
          );
        });
      } else {
        const peer = new Peer({ debug: 0, config: iceConfig });
        this.peer = peer;
        peer.on('open', () => {
          if (this.destroyed) return;
          const conn = peer.connect(toPeerId(code), {
            reliable: true,
            serialization: 'json',
          });
          this.bindPeerConnection(conn);
        });
        peer.on('error', (err) => {
          if (this.destroyed) return;
          const errType = (err as { type?: string })?.type ?? '';
          this.clearConnectTimer();
          if (errType === 'peer-unavailable') {
            this.setState(
              'ERROR',
              `Room "${code}" was not found. Double-check the host's 5-character code.`
            );
          } else {
            this.setState(
              'ERROR',
              `Connection failed (${errType || 'P2P blocked'}). Strict school/corporate Wi-Fi can block direct P2P.`
            );
          }
        });
      }
    } catch {
      this.clearConnectTimer();
      this.setState('ERROR', 'Online connection could not initialize in this browser.');
    }
  }

  private bindPeerConnection(conn: DataConnection): void {
    this.conn = conn;
    conn.on('open', () => {
      if (this.destroyed) return;
      this.clearConnectTimer();
      if (this.role === 'HOST') this.guestSlots.add(1);
      else this.slot = 1;
      this.setState('CONNECTED', `Connected to room ${this.roomCode}`);
      if (this.role) {
        this.send({ type: 'HELLO', role: this.role });
      }
      if (this.role === 'HOST') this.cb.onPeerJoin?.(1);
    });

    conn.on('data', (raw) => {
      if (this.destroyed) return;
      if (raw && typeof raw === 'object' && 'type' in (raw as Record<string, unknown>)) {
        const msg = raw as NetMessage;
        if (msg.type === 'LEAVE') {
          this.handleRemoteClose(msg.reason ?? 'Opponent left the room.');
          return;
        }
        this.cb.onMessage(msg, this.role === 'HOST' ? 1 : undefined);
      }
    });

    conn.on('close', () => {
      if (this.destroyed) return;
      this.handleRemoteClose('Opponent disconnected from the match.');
    });

    conn.on('error', () => {
      if (this.destroyed) return;
      this.handleRemoteClose('P2P connection dropped.');
    });
  }

  private startConnectTimeout(code: string): void {
    this.clearConnectTimer();
    this.connectTimer = window.setTimeout(() => {
      if (this.state === 'CONNECTING') {
        this.cleanup();
        this.setState(
          'ERROR',
          `Connection to room ${code} timed out. Verify the code and make sure the host's room is still open.`
        );
      }
    }, CONNECT_TIMEOUT_MS);
  }

  private handleRemoteClose(reason: string): void {
    const wasConnected = this.state === 'CONNECTED';
    this.cleanup();
    if (wasConnected) {
      this.setState('DISCONNECTED', reason);
      this.cb.onDisconnect(reason);
    } else if (this.state === 'CONNECTING') {
      this.setState('ERROR', reason);
    }
  }

  private clearConnectTimer(): void {
    if (this.connectTimer !== null) {
      window.clearTimeout(this.connectTimer);
      this.connectTimer = null;
    }
  }

  private cleanup(): void {
    this.destroyed = true;
    this.clearConnectTimer();
    this.closeWsOnly();
    if (this.conn) {
      try {
        this.conn.close();
      } catch {
        // ignore
      }
      this.conn = null;
    }
    if (this.peer) {
      try {
        this.peer.destroy();
      } catch {
        // ignore
      }
      this.peer = null;
    }
  }

  private setState(next: PeerConnectionState, detail?: string): void {
    this.state = next;
    this.cb.onStateChange(next, detail);
  }
}
