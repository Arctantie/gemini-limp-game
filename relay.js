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
 * Attaches an in-memory 1v1 room relay on `/ws` to any Node HTTP server.
 * Works over standard HTTPS/WSS port 443 so mobile 4G/5G CGNAT and strict Wi-Fi
 * firewalls never block connections.
 */
export function attachRoomRelay(httpServer) {
  const wss = new WebSocketServer({
    noServer: true,
    maxPayload: MAX_MESSAGE_BYTES,
  });

  /** @type {Map<string, { host: import('ws').WebSocket | null, guest: import('ws').WebSocket | null, createdAt: number }>} */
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
      const guestDead = !room.guest || room.guest.readyState !== 1;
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

      const peer = role === 'HOST' ? room.guest : room.host;
      if (role === 'HOST') room.host = null;
      if (role === 'GUEST') room.guest = null;

      if (peer && peer.readyState === 1) {
        sendJson(peer, {
          _relay: 'PEER_LEFT',
          reason: notifyReason || 'Opponent disconnected from the match.',
        });
      }

      if (!room.host && !room.guest) {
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
        const peer = ws._role === 'HOST' ? room.guest : room.host;
        if (peer && peer.readyState === 1) {
          peer.send(text);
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
        rooms.set(code, { host: ws, guest: null, createdAt: Date.now() });
        ws._roomCode = code;
        ws._role = 'HOST';
        sendJson(ws, { _relay: 'HOSTED', code });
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
        if (room.guest && room.guest.readyState === 1) {
          sendJson(ws, {
            _relay: 'ERROR',
            code: 'ROOM_FULL',
            message: `Room "${code}" already has 2 players connected.`,
          });
          return;
        }

        room.guest = ws;
        ws._roomCode = code;
        ws._role = 'GUEST';
        sendJson(room.host, { _relay: 'PAIRED', role: 'HOST', code });
        sendJson(ws, { _relay: 'PAIRED', role: 'GUEST', code });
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
