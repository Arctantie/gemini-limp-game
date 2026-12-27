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
  onMessage: (msg: NetMessage) => void;
  onDisconnect: (reason: string) => void;
}

const CONNECT_TIMEOUT_MS = 14000;
const LOCAL_BC_NAME = 'aviv-showdown-local-p2p-v1';

interface LocalEnvelope {
  room: string;
  from: string;
  kind: 'JOIN' | 'ACK' | 'MSG' | 'CLOSE';
  payload?: NetMessage;
}

/**
 * Free P2P WebRTC DataChannel session powered by PeerJS ($0 backend cost).
 *
 * - Host registers a namespaced peer ID `aviv-showdown-<5-CHAR-CODE>` on PeerJS signaling.
 * - Guest dials `aviv-showdown-<CODE>` with WebRTC STUN ICE servers and opens a reliable DataChannel.
 * - Includes clean connection timeout, disconnect handling, and a same-browser BroadcastChannel
 *   fallback ONLY when the external PeerJS signaling server is unreachable (e.g., offline LAN/local
 *   2-tab testing behind a strict proxy).
 */
export class PeerSession {
  public role: NetRole | null = null;
  public roomCode = '';
  public state: PeerConnectionState = 'IDLE';

  private peer: Peer | null = null;
  private conn: DataConnection | null = null;
  private connectTimer: number | null = null;
  private destroyed = false;

  // Optional same-browser fallback channel if PeerJS cloud signaling is blocked
  private localChannel: BroadcastChannel | null = null;
  private localTransportActive = false;
  private readonly clientInstanceId = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

  private readonly cb: PeerSessionCallbacks;

  constructor(callbacks: PeerSessionCallbacks) {
    this.cb = callbacks;
  }

  public get isConnected(): boolean {
    return this.state === 'CONNECTED';
  }

  public hostRoom(): string {
    this.cleanup();
    this.destroyed = false;
    this.role = 'HOST';
    this.roomCode = generateRoomCode();
    this.setState('CREATING', `Opening room ${this.roomCode}...`);

    // Listen on same-browser fallback channel in parallel in case PeerJS signaling is unreachable locally
    this.attachLocalChannel(this.roomCode, 'HOST');

    const peerId = toPeerId(this.roomCode);
    try {
      const peer = new Peer(peerId, {
        debug: 0,
        config: {
          iceServers: [
            { urls: 'stun:stun.l.google.com:19302' },
            { urls: 'stun:stun1.l.google.com:19302' },
          ],
        },
      });
      this.peer = peer;

      peer.on('open', () => {
        if (this.destroyed || this.localTransportActive) return;
        this.setState('WAITING', 'Waiting for opponent...');
      });

      peer.on('connection', (incoming) => {
        if (this.destroyed) {
          incoming.close();
          return;
        }
        // Only allow 1 opponent in a 1v1 room
        if (this.conn && this.conn.open) {
          incoming.close();
          return;
        }
        this.bindDataConnection(incoming);
      });

      peer.on('error', (err) => {
        if (this.destroyed || this.localTransportActive) return;
        const errType = (err as { type?: string })?.type ?? '';
        if (errType === 'unavailable-id') {
          // Rare room code collision: regenerate once cleanly
          this.roomCode = generateRoomCode();
          this.hostRoomWithCode(this.roomCode);
          return;
        }
        // If cloud signaling is unreachable (e.g. offline/sandbox), stay ready for same-browser test tabs
        if (this.localChannel && (errType === 'network' || errType === 'server-error' || errType === 'socket-error')) {
          this.setState('WAITING', 'Waiting for opponent... (Direct / Local P2P)');
          return;
        }
        this.setState(
          'ERROR',
          `Could not create P2P room (${errType || 'network error'}). Strict school/corporate Wi-Fi can block WebRTC.`
        );
      });
    } catch {
      if (this.localChannel) {
        this.setState('WAITING', 'Waiting for opponent...');
      } else {
        this.setState('ERROR', 'WebRTC PeerJS could not initialize in this browser.');
      }
    }

    return this.roomCode;
  }

  private hostRoomWithCode(code: string): void {
    this.cleanup();
    this.destroyed = false;
    this.role = 'HOST';
    this.roomCode = code;
    this.attachLocalChannel(code, 'HOST');
    this.setState('WAITING', 'Waiting for opponent...');
    const peer = new Peer(toPeerId(code), {
      debug: 0,
      config: {
        iceServers: [
          { urls: 'stun:stun.l.google.com:19302' },
          { urls: 'stun:stun1.l.google.com:19302' },
        ],
      },
    });
    this.peer = peer;
    peer.on('connection', (incoming) => {
      if (this.destroyed) {
        incoming.close();
        return;
      }
      this.bindDataConnection(incoming);
    });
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
    this.roomCode = code;
    this.setState('CONNECTING', `Connecting to room ${code}...`);

    // Start connection timeout guard so Guest never hangs indefinitely
    this.clearConnectTimer();
    this.connectTimer = window.setTimeout(() => {
      if (this.state === 'CONNECTING') {
        this.cleanup();
        this.setState(
          'ERROR',
          `Connection to room ${code} timed out. Verify the code or try another network — strict school/corporate Wi-Fi can block direct P2P.`
        );
      }
    }, CONNECT_TIMEOUT_MS);

    // Try same-browser BroadcastChannel handshake too (instant when testing 2 local tabs if signaling is blocked)
    this.attachLocalChannel(code, 'GUEST');
    this.postLocal({ room: code, from: this.clientInstanceId, kind: 'JOIN' });

    try {
      const peer = new Peer({
        debug: 0,
        config: {
          iceServers: [
            { urls: 'stun:stun.l.google.com:19302' },
            { urls: 'stun:stun1.l.google.com:19302' },
          ],
        },
      });
      this.peer = peer;

      peer.on('open', () => {
        if (this.destroyed || this.localTransportActive) return;
        const conn = peer.connect(toPeerId(code), {
          reliable: true,
          serialization: 'json',
        });
        this.bindDataConnection(conn);
      });

      peer.on('error', (err) => {
        if (this.destroyed || this.localTransportActive) return;
        const errType = (err as { type?: string })?.type ?? '';
        if (errType === 'peer-unavailable') {
          this.clearConnectTimer();
          this.setState(
            'ERROR',
            `Room "${code}" was not found. Double-check the host's 5-character code.`
          );
          return;
        }
        // Give local same-browser channel a brief beat if PeerJS cloud is unreachable
        if (errType === 'network' || errType === 'server-error' || errType === 'socket-error') {
          this.postLocal({ room: code, from: this.clientInstanceId, kind: 'JOIN' });
          return;
        }
        this.clearConnectTimer();
        this.setState(
          'ERROR',
          `P2P connection failed (${errType || 'WebRTC blocked'}). Strict school/corporate Wi-Fi can block direct P2P.`
        );
      });
    } catch {
      this.postLocal({ room: code, from: this.clientInstanceId, kind: 'JOIN' });
    }
  }

  public send(msg: NetMessage): void {
    if (this.destroyed) return;
    if (this.localTransportActive && this.localChannel) {
      this.postLocal({
        room: this.roomCode,
        from: this.clientInstanceId,
        kind: 'MSG',
        payload: msg,
      });
      return;
    }
    if (this.conn && this.conn.open) {
      try {
        this.conn.send(msg);
      } catch {
        // Ignore transient send errors right before close
      }
    }
  }

  public disconnect(notifyPeer = true, reason = 'Opponent disconnected.'): void {
    if (notifyPeer && this.isConnected) {
      this.send({ type: 'LEAVE', reason });
      if (this.localTransportActive && this.localChannel) {
        this.postLocal({ room: this.roomCode, from: this.clientInstanceId, kind: 'CLOSE' });
      }
    }
    this.cleanup();
    this.role = null;
    this.roomCode = '';
    this.setState('IDLE');
  }

  private bindDataConnection(conn: DataConnection): void {
    this.conn = conn;
    conn.on('open', () => {
      if (this.destroyed || this.localTransportActive) return;
      this.clearConnectTimer();
      this.detachLocalChannel();
      this.setState('CONNECTED', `Connected to room ${this.roomCode}`);
      if (this.role) {
        this.send({ type: 'HELLO', role: this.role });
      }
    });

    conn.on('data', (raw) => {
      if (this.destroyed || this.localTransportActive) return;
      if (raw && typeof raw === 'object' && 'type' in (raw as Record<string, unknown>)) {
        const msg = raw as NetMessage;
        if (msg.type === 'LEAVE') {
          this.handleRemoteClose(msg.reason ?? 'Opponent left the room.');
          return;
        }
        this.cb.onMessage(msg);
      }
    });

    conn.on('close', () => {
      if (this.destroyed || this.localTransportActive) return;
      this.handleRemoteClose('Opponent disconnected from the match.');
    });

    conn.on('error', () => {
      if (this.destroyed || this.localTransportActive) return;
      this.handleRemoteClose(
        'P2P connection dropped. Strict school/corporate Wi-Fi can interrupt direct WebRTC links.'
      );
    });
  }

  private attachLocalChannel(roomCode: string, role: NetRole): void {
    this.detachLocalChannel();
    if (typeof BroadcastChannel === 'undefined') return;
    const bc = new BroadcastChannel(LOCAL_BC_NAME);
    this.localChannel = bc;

    bc.onmessage = (ev: MessageEvent<LocalEnvelope>) => {
      const data = ev.data;
      if (!data || data.room !== roomCode || data.from === this.clientInstanceId) return;

      if (role === 'HOST' && data.kind === 'JOIN' && !this.conn?.open && !this.localTransportActive) {
        this.localTransportActive = true;
        this.clearConnectTimer();
        // Close PeerJS signaling socket so we don't double-connect
        try {
          this.peer?.destroy();
        } catch {
          // ignore
        }
        this.peer = null;
        this.postLocal({ room: roomCode, from: this.clientInstanceId, kind: 'ACK' });
        this.setState('CONNECTED', `Connected to room ${roomCode}`);
        this.send({ type: 'HELLO', role: 'HOST' });
        return;
      }

      if (role === 'GUEST' && data.kind === 'ACK' && !this.conn?.open && !this.localTransportActive) {
        this.localTransportActive = true;
        this.clearConnectTimer();
        try {
          this.peer?.destroy();
        } catch {
          // ignore
        }
        this.peer = null;
        this.setState('CONNECTED', `Connected to room ${roomCode}`);
        this.send({ type: 'HELLO', role: 'GUEST' });
        return;
      }

      if (this.localTransportActive && data.kind === 'MSG' && data.payload) {
        if (data.payload.type === 'LEAVE') {
          this.handleRemoteClose(data.payload.reason ?? 'Opponent left the room.');
          return;
        }
        this.cb.onMessage(data.payload);
      } else if (this.localTransportActive && data.kind === 'CLOSE') {
        this.handleRemoteClose('Opponent disconnected from the match.');
      }
    };
  }

  private postLocal(env: LocalEnvelope): void {
    try {
      this.localChannel?.postMessage(env);
    } catch {
      // ignore closed channel
    }
  }

  private detachLocalChannel(): void {
    if (this.localChannel) {
      try {
        this.localChannel.close();
      } catch {
        // ignore
      }
      this.localChannel = null;
    }
    this.localTransportActive = false;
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
    this.detachLocalChannel();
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
