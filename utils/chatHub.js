// Lightweight WebSocket hub (/ws/chat) using `ws` for real-time chat, read receipts & unread alerts.
import { WebSocketServer } from 'ws';
import jwt from 'jsonwebtoken';
import { db } from '../config/db.js';

const userSockets = new Map(); // userId -> Set<WebSocket>
const adminSockets = new Map(); // adminId -> Set<WebSocket>
const userLastSeen = new Map(); // userId -> ISO string
const adminLastSeen = new Map(); // adminId -> ISO string

function addSocket(map, id, ws) {
  let set = map.get(id);
  if (!set) {
    set = new Set();
    map.set(id, set);
  }
  set.add(ws);
}

function removeSocket(map, id, ws) {
  const set = map.get(id);
  if (!set) return;
  set.delete(ws);
  if (!set.size) map.delete(id);
}

function parseCookies(header = '') {
  const out = {};
  for (const part of String(header).split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (!key) continue;
    try {
      out[key] = decodeURIComponent(val);
    } catch {
      out[key] = val;
    }
  }
  return out;
}

async function resolveIdentity(req) {
  const cookies = parseCookies(req.headers.cookie);
  const url = new URL(req.url || '/ws/chat', 'http://localhost');
  const scope = url.searchParams.get('scope') === 'admin' ? 'admin' : 'user';
  const order = scope === 'admin' ? ['admin', 'user'] : ['user', 'admin'];

  for (const kind of order) {
    const token = cookies['kkk_' + kind];
    if (!token) continue;
    try {
      const claims = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
      if (claims.kind !== kind) continue;
      const id = Number(claims.sub);
      if (!Number.isSafeInteger(id) || id <= 0) continue;
      if (kind === 'admin') {
        const account = await db.admin.findUnique({ where: { id }, select: { id: true, username: true } });
        if (account) return { kind: 'admin', id: account.id, role: account.id === 1 ? 'superadmin' : 'vendor', name: account.username };
      } else {
        const account = await db.user.findUnique({ where: { id }, select: { id: true, name: true, version: true } });
        if (account && (account.version || 0) === (claims.version || 0)) {
          return { kind: 'user', id: account.id, role: 'user', name: account.name };
        }
      }
    } catch {
      // Try next cookie
    }
  }
  return null;
}

function sendJson(ws, payload) {
  if (ws.readyState === ws.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

export function emitToUser(userId, payload) {
  const set = userSockets.get(Number(userId));
  if (!set) return;
  for (const ws of set) sendJson(ws, payload);
}

export function emitToAdmin(adminId, payload) {
  const set = adminSockets.get(Number(adminId));
  if (!set) return;
  for (const ws of set) sendJson(ws, payload);
}

export function emitToSuperadmin(payload) {
  emitToAdmin(1, payload);
}

export function isUserOnline(userId) {
  const set = userSockets.get(Number(userId));
  return Boolean(set && set.size > 0);
}

export function isAdminOnline(adminId) {
  const set = adminSockets.get(Number(adminId));
  return Boolean(set && set.size > 0);
}

export function getUserLastSeen(userId) {
  return userLastSeen.get(Number(userId)) || null;
}

export function getAdminLastSeen(adminId) {
  return adminLastSeen.get(Number(adminId)) || null;
}

function broadcastPresence(identity, online, lastSeen = null) {
  const payload = {
    type: 'chat:presence',
    kind: identity.kind,
    id: identity.id,
    online: Boolean(online),
    lastSeen,
  };
  for (const [, set] of adminSockets) {
    for (const client of set) sendJson(client, payload);
  }
  if (identity.kind === 'admin') {
    for (const [, set] of userSockets) {
      for (const client of set) sendJson(client, payload);
    }
  }
}

export function attachChatWebSocket(server) {
  const wss = new WebSocketServer({ server, path: '/ws/chat' });

  wss.on('connection', async (ws, req) => {
    const identity = await resolveIdentity(req).catch(() => null);
    if (!identity) {
      ws.close(4001, 'Authentication required');
      return;
    }

    const map = identity.kind === 'admin' ? adminSockets : userSockets;
    const seenMap = identity.kind === 'admin' ? adminLastSeen : userLastSeen;
    const wasOffline = !map.get(identity.id)?.size;
    addSocket(map, identity.id, ws);
    seenMap.set(identity.id, new Date().toISOString());
    if (wasOffline) broadcastPresence(identity, true, null);

    ws.isAlive = true;
    ws.on('pong', () => {
      ws.isAlive = true;
    });

    sendJson(ws, { type: 'chat:connected', identity: { kind: identity.kind, id: identity.id, role: identity.role } });

    ws.on('message', async (raw) => {
      try {
        const data = JSON.parse(String(raw));
        if (data?.type === 'ping') {
          sendJson(ws, { type: 'pong' });
          return;
        }
        if (data?.type === 'chat:typing') {
          const threadId = Number(data.threadId);
          if (!Number.isSafeInteger(threadId) || threadId <= 0) return;
          const thread = await db.chatThread.findUnique({ where: { id: threadId } });
          if (!thread) return;
          const isSuper = identity.kind === 'admin' && identity.id === 1;
          const allowed =
            isSuper ||
            (identity.kind === 'user' && thread.buyerUserId === identity.id) ||
            (identity.kind === 'admin' && (thread.sellerAdminId === identity.id || thread.vendorAdminId === identity.id));
          if (!allowed) return;
          const senderType = identity.kind === 'user' ? 'USER' : isSuper ? 'ADMIN' : 'VENDOR';
          const out = {
            type: 'chat:typing',
            threadId,
            senderType,
            senderId: identity.id,
            senderName: identity.name || senderType,
            isTyping: Boolean(data.isTyping),
          };
          if (thread.buyerUserId && !(identity.kind === 'user' && identity.id === thread.buyerUserId)) {
            emitToUser(thread.buyerUserId, out);
          }
          if (thread.sellerAdminId && thread.sellerAdminId !== 1 && !(identity.kind === 'admin' && identity.id === thread.sellerAdminId)) {
            emitToAdmin(thread.sellerAdminId, out);
          }
          if (thread.vendorAdminId && thread.vendorAdminId !== 1 && !(identity.kind === 'admin' && identity.id === thread.vendorAdminId)) {
            emitToAdmin(thread.vendorAdminId, out);
          }
          if (!isSuper) {
            emitToSuperadmin(out);
          }
        }
      } catch {
        // Ignore malformed client frames
      }
    });

    ws.on('close', () => {
      removeSocket(map, identity.id, ws);
      if (!map.get(identity.id)?.size) {
        const ts = new Date().toISOString();
        seenMap.set(identity.id, ts);
        broadcastPresence(identity, false, ts);
      }
    });
    ws.on('error', () => {
      removeSocket(map, identity.id, ws);
      if (!map.get(identity.id)?.size) {
        const ts = new Date().toISOString();
        seenMap.set(identity.id, ts);
        broadcastPresence(identity, false, ts);
      }
    });
  });

  const heartbeat = setInterval(() => {
    for (const ws of wss.clients) {
      if (!ws.isAlive) {
        ws.terminate();
        continue;
      }
      ws.isAlive = false;
      ws.ping();
    }
  }, 30000);
  heartbeat.unref?.();

  wss.on('close', () => clearInterval(heartbeat));
  return wss;
}
