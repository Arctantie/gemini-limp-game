import { WebSocketServer } from 'ws';

const MAX_MESSAGE_BYTES = 128 * 1024;
const HEARTBEAT_MS = 20000;
const STALE_ROOM_MS = 2 * 60 * 60 * 1000;

function sanitizeCode(raw) {
  return String(raw || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 8);
}

function sendJson(ws, obj) {
  if (ws && ws.readyState === 1) {
    ws.send(JSON.stringify(obj));
  }
}

/**
 * Attaches an in-memory room relay (1 host + up to 3 guests) on `/ws` to any Node HTTP server.
 * Works over standard HTTPS/WSS port 443 so mobile 4G/5G CGNAT and strict Wi-Fi
 * firewalls never block connections.
 */
export function attachRoomRelay(httpServer) {
  const wss = new WebSocketServer({
    noServer: true,
    maxPayload: MAX_MESSAGE_BYTES,
  });

  /**
   * Room = 1 host + up to `capacity` guests (default 1 for 1v1; host raises to 3 for online 2v2).
   * Guests occupy stable slots 1..3.
   * @type {Map<string, { host: import('ws').WebSocket | null, guests: Map<number, import('ws').WebSocket>, capacity: number, createdAt: number }>}
   */
  const rooms = new Map();

  httpServer.on('upgrade', (req, socket, head) => {
    try {
      const url = new URL(req.url || '/', 'http://localhost');
      if (url.pathname !== '/ws') return;
      wss.handleUpgrade(req, socket, head, (ws) => {
        wss.emit('connection', ws, req);
      });
    } catch {
      socket.destroy();
    }
  });

  const heartbeatTimer = setInterval(() => {
    const now = Date.now();
    for (const [code, room] of rooms.entries()) {
      const hostDead = !room.host || room.host.readyState !== 1;
      const guestDead = ![...room.guests.values()].some((g) => g.readyState === 1);
      if ((hostDead && guestDead) || now - room.createdAt > STALE_ROOM_MS) {
        rooms.delete(code);
      }
    }
    for (const ws of wss.clients) {
      if (ws._isAlive === false) {
        ws.terminate();
        continue;
      }
      ws._isAlive = false;
      try {
        ws.ping();
      } catch {
        // ignore
      }
    }
  }, HEARTBEAT_MS);

  if (typeof heartbeatTimer.unref === 'function') {
    heartbeatTimer.unref();
  }

  wss.on('close', () => {
    clearInterval(heartbeatTimer);
  });

  wss.on('connection', (ws) => {
    ws._isAlive = true;
    ws._roomCode = null;
    ws._role = null;

    ws.on('pong', () => {
      ws._isAlive = true;
    });

    const detachFromRoom = (notifyReason) => {
      const code = ws._roomCode;
      const role = ws._role;
      ws._roomCode = null;
      ws._role = null;
      if (!code) return;

      const room = rooms.get(code);
      if (!room) return;

      if (role === 'HOST') {
        room.host = null;
        for (const g of room.guests.values()) {
          sendJson(g, {
            _relay: 'PEER_LEFT',
            reason: notifyReason || 'Host disconnected from the match.',
          });
        }
      } else if (role === 'GUEST') {
        const slot = ws._slot;
        if (slot && room.guests.get(slot) === ws) room.guests.delete(slot);
        if (room.host && room.host.readyState === 1) {
          sendJson(room.host, {
            _relay: 'PEER_LEFT',
            slot,
            reason: notifyReason || 'A player disconnected from the match.',
          });
        }
      }
      ws._slot = 0;

      if (!room.host && room.guests.size === 0) {
        rooms.delete(code);
      }
    };

    ws.on('message', (data, isBinary) => {
      ws._isAlive = true;
      if (isBinary) return;
      const text = typeof data === 'string' ? data : data.toString('utf8');

      // Fast-path relay forwarding for active game messages (zero JSON re-serialization)
      if (!text.startsWith('{"_relay":')) {
        const code = ws._roomCode;
        if (!code) return;
        const room = rooms.get(code);
        if (!room) return;
        if (ws._role === 'HOST') {
          // Host -> every guest (snapshots / lobby state are shared)
          for (const g of room.guests.values()) {
            if (g.readyState === 1) g.send(text);
          }
        } else if (room.host && room.host.readyState === 1) {
          // Guest -> host, tagged with the guest's slot so the host can tell players apart
          let out = text;
          const brace = text.lastIndexOf('}');
          if (brace > 0 && text.startsWith('{')) {
            out = `${text.slice(0, brace)},"_slot":${ws._slot}}`;
          }
          room.host.send(out);
        }
        return;
      }

      let msg;
      try {
        msg = JSON.parse(text);
      } catch {
        return;
      }

      if (msg._relay === 'PING') {
        sendJson(ws, { _relay: 'PONG' });
        return;
      }

      if (msg._relay === 'HOST') {
        detachFromRoom();
        const code = sanitizeCode(msg.code);
        if (code.length < 4) {
          sendJson(ws, { _relay: 'ERROR', code: 'INVALID_CODE', message: 'Invalid room code.' });
          return;
        }
        const existing = rooms.get(code);
        if (existing && existing.host && existing.host.readyState === 1) {
          sendJson(ws, { _relay: 'ERROR', code: 'ROOM_TAKEN', message: 'Room code already in use.' });
          return;
        }
        rooms.set(code, { host: ws, guests: new Map(), capacity: 1, createdAt: Date.now() });
        ws._roomCode = code;
        ws._role = 'HOST';
        sendJson(ws, { _relay: 'HOSTED', code });
        return;
      }

      if (msg._relay === 'CAPACITY') {
        const room = ws._roomCode ? rooms.get(ws._roomCode) : null;
        if (room && ws._role === 'HOST') {
          room.capacity = Math.max(1, Math.min(3, Number(msg.max) || 1));
        }
        return;
      }

      if (msg._relay === 'JOIN') {
        detachFromRoom();
        const code = sanitizeCode(msg.code);
        const room = rooms.get(code);
        if (!room || !room.host || room.host.readyState !== 1) {
          sendJson(ws, {
            _relay: 'ERROR',
            code: 'ROOM_NOT_FOUND',
            message: `Room "${code}" was not found. Double-check the host's 5-character code.`,
          });
          return;
        }
        for (const [slot, g] of room.guests) {
          if (g.readyState !== 1) room.guests.delete(slot);
        }
        if (room.guests.size >= room.capacity) {
          sendJson(ws, {
            _relay: 'ERROR',
            code: 'ROOM_FULL',
            message: `Room "${code}" is full (${room.guests.size + 1}/${room.capacity + 1} players).`,
          });
          return;
        }

        let slot = 1;
        while (room.guests.has(slot)) slot++;
        room.guests.set(slot, ws);
        ws._roomCode = code;
        ws._role = 'GUEST';
        ws._slot = slot;
        sendJson(room.host, { _relay: 'PAIRED', role: 'HOST', code, slot });
        sendJson(ws, { _relay: 'PAIRED', role: 'GUEST', code, slot });
        return;
      }

      if (msg._relay === 'LEAVE') {
        detachFromRoom(msg.reason || 'Opponent left the room.');
      }
    });

    ws.on('close', () => {
      detachFromRoom('Opponent disconnected from the match.');
    });

    ws.on('error', () => {
      detachFromRoom('Opponent connection dropped.');
    });
  });

  return wss;
}
