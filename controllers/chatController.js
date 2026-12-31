import chatModel from '../models/chatModel.js';
import {
  emitToAdmin,
  emitToSuperadmin,
  emitToUser,
  getAdminLastSeen,
  getUserLastSeen,
  isAdminOnline,
  isUserOnline,
} from '../utils/chatHub.js';
import {
  canTriggerAiReply,
  generateProductReply,
  getAiSettings,
  getPausedThreadIds,
  isThreadAiPaused,
  setThreadAiPaused,
} from '../utils/aiAutoReply.js';

export default function chatController() {
  const model = chatModel();

  async function broadcastUnreadForThread(thread) {
    if (thread.buyerUserId) {
      const count = await model.countUserUnread(thread.buyerUserId);
      emitToUser(thread.buyerUserId, { type: 'chat:unread', count });
    }
    if (thread.sellerAdminId && thread.sellerAdminId !== 1) {
      const count = await model.countAdminUnread({ id: thread.sellerAdminId });
      emitToAdmin(thread.sellerAdminId, { type: 'chat:unread', count });
    }
    if (thread.vendorAdminId && thread.vendorAdminId !== 1) {
      const count = await model.countAdminUnread({ id: thread.vendorAdminId });
      emitToAdmin(thread.vendorAdminId, { type: 'chat:unread', count });
    }
    const adminCount = await model.countAdminUnread({ id: 1 });
    emitToSuperadmin({ type: 'chat:unread', count: adminCount });
  }

  function broadcastMessage(thread, message) {
    const payload = { type: 'chat:message', threadId: thread.id, thread, message };
    if (thread.buyerUserId) emitToUser(thread.buyerUserId, payload);
    if (thread.sellerAdminId && thread.sellerAdminId !== 1) emitToAdmin(thread.sellerAdminId, payload);
    if (thread.vendorAdminId && thread.vendorAdminId !== 1) emitToAdmin(thread.vendorAdminId, payload);
    emitToSuperadmin(payload);
  }

  function broadcastRead(thread, readerType, messageIds, readAt) {
    if (!messageIds.length) return;
    const payload = { type: 'chat:read', threadId: thread.id, readerType, messageIds, readAt };
    if (thread.buyerUserId) emitToUser(thread.buyerUserId, payload);
    if (thread.sellerAdminId && thread.sellerAdminId !== 1) emitToAdmin(thread.sellerAdminId, payload);
    if (thread.vendorAdminId && thread.vendorAdminId !== 1) emitToAdmin(thread.vendorAdminId, payload);
    emitToSuperadmin(payload);
  }

  function broadcastTyping(thread, isTyping, senderName = 'Kala Ka Kissa AI') {
    const payload = {
      type: 'chat:typing',
      threadId: thread.id,
      senderType: 'ADMIN',
      senderId: 1,
      senderName,
      isTyping: Boolean(isTyping),
    };
    if (thread.buyerUserId) emitToUser(thread.buyerUserId, payload);
    if (thread.sellerAdminId && thread.sellerAdminId !== 1) emitToAdmin(thread.sellerAdminId, payload);
    emitToSuperadmin(payload);
  }

  async function attachMetaFlags(thread, pausedSet) {
    if (!thread) return thread;
    const set = pausedSet || new Set(await getPausedThreadIds());
    const buyerOnline = thread.buyerUserId ? isUserOnline(thread.buyerUserId) : false;
    const sellerAdminId = thread.sellerAdminId || 1;
    const sellerOnline = isAdminOnline(sellerAdminId);
    const vendorOnline = thread.vendorAdminId ? isAdminOnline(thread.vendorAdminId) : false;
    return {
      ...thread,
      buyerOnline,
      buyerLastSeen: buyerOnline || !thread.buyerUserId ? null : getUserLastSeen(thread.buyerUserId),
      sellerOnline,
      sellerLastSeen: sellerOnline ? null : getAdminLastSeen(sellerAdminId),
      vendorOnline,
      vendorLastSeen: vendorOnline || !thread.vendorAdminId ? null : getAdminLastSeen(thread.vendorAdminId),
      aiPaused: set.has(thread.id),
    };
  }

  async function attachListMetaFlags(threads = []) {
    const pausedSet = new Set(await getPausedThreadIds());
    return Promise.all(threads.map((t) => attachMetaFlags(t, pausedSet)));
  }

  const AI_ONLINE_FALLBACK_DELAY_MS = 2000;
  const pendingAiTimers = new Map(); // threadId -> Timeout

  function cancelPendingAiReply(threadId) {
    const id = Number(threadId);
    const existing = pendingAiTimers.get(id);
    if (existing) {
      clearTimeout(existing);
      pendingAiTimers.delete(id);
    }
  }

  function scheduleAiFallbackReply(thread, triggerMessageId) {
    const id = Number(thread.id);
    cancelPendingAiReply(id);

    const sellerId = thread.sellerAdminId || 1;
    const humanOnline = isAdminOnline(sellerId) || isAdminOnline(1);
    // If seller/admin is offline -> reply immediately (0ms).
    // If online (might be busy on another admin page) -> quick 2s fallback.
    const delayMs = humanOnline ? AI_ONLINE_FALLBACK_DELAY_MS : 0;

    const timer = setTimeout(async () => {
      pendingAiTimers.delete(id);
      try {
        const settings = await getAiSettings();
        if (!settings.enabled || !settings.apiKey) return;
        if (await isThreadAiPaused(id)) return;
        const history = await model.getMessages(id);
        const latest = history[history.length - 1];
        // Only reply if a human admin/vendor has NOT replied after this customer message
        if (!latest || latest.senderType !== 'USER') return;
        if (triggerMessageId && latest.id !== triggerMessageId) {
          // A newer customer message arrived; let its own timer handle it
          return;
        }
        if (!canTriggerAiReply({ threadId: id, userId: thread.buyerUserId })) return;

        broadcastTyping(thread, true, 'Kala Ka Kissa AI');
        const result = await generateProductReply({ thread, history });
        if (!result?.reply) return;

        // Double-check a human didn't jump in while Gemini was generating
        const afterHistory = await model.getMessages(id);
        if (afterHistory[afterHistory.length - 1]?.senderType !== 'USER') return;

        const aiMessage = await model.addMessage(
          thread,
          { type: 'ADMIN', id: 1, name: 'Kala Ka Kissa AI' },
          result.reply,
        );
        const updatedThread = {
          ...thread,
          lastMessageText: aiMessage.body.slice(0, 180),
          lastMessageAt: aiMessage.createdAt,
        };
        broadcastMessage(updatedThread, aiMessage);
        await broadcastUnreadForThread(updatedThread);
      } catch (err) {
        console.error('[AI Auto-Reply]', err.message);
      } finally {
        broadcastTyping(thread, false, 'Kala Ka Kissa AI');
      }
    }, delayMs);
    timer.unref?.();
    pendingAiTimers.set(id, timer);
  }

  return {
    // ===== Customer / Buyer endpoints =====
    async userUnread(req, res, next) {
      try {
        const count = await model.countUserUnread(req.account.id);
        return res.json({ count });
      } catch (err) {
        return next(err);
      }
    },

    async userListThreads(req, res, next) {
      try {
        const threads = await attachListMetaFlags(await model.listUserThreads(req.account.id));
        return res.json({ threads });
      } catch (err) {
        return next(err);
      }
    },

    async userStartProductThread(req, res, next) {
      try {
        const thread = await attachMetaFlags(
          await model.getOrCreateProductThread(req.account, {
            productType: req.body?.productType,
            productId: req.body?.productId,
          }),
        );
        const messages = await model.getMessages(thread.id);
        return res.json({ thread, messages });
      } catch (err) {
        return next(err);
      }
    },

    async userGetMessages(req, res, next) {
      try {
        const thread = await model.findThreadForUser(req.params.id, req.account.id);
        if (!thread) return res.status(404).json({ message: 'Chat thread not found' });
        const messages = await model.getMessages(thread.id);
        return res.json({ thread: await attachMetaFlags(thread), messages });
      } catch (err) {
        return next(err);
      }
    },

    async userSendMessage(req, res, next) {
      try {
        const thread = await model.findThreadForUser(req.params.id, req.account.id);
        if (!thread) return res.status(404).json({ message: 'Chat thread not found' });
        const message = await model.addMessage(
          thread,
          { type: 'USER', id: req.account.id, name: req.account.name || req.account.email || 'Buyer' },
          req.body?.body,
        );
        const updatedThread = { ...thread, lastMessageText: message.body.slice(0, 180), lastMessageAt: message.createdAt };
        broadcastMessage(updatedThread, message);
        await broadcastUnreadForThread(updatedThread);
        // Wait 5 seconds: if Admin/Seller does not reply, AI automatically replies to keep buyer engaged
        if (updatedThread.kind === 'PRODUCT') {
          scheduleAiFallbackReply(updatedThread, message.id);
        }
        return res.status(201).json({ message });
      } catch (err) {
        return next(err);
      }
    },

    async userMarkRead(req, res, next) {
      try {
        const thread = await model.findThreadForUser(req.params.id, req.account.id);
        if (!thread) return res.status(404).json({ message: 'Chat thread not found' });
        const { messageIds, readAt } = await model.markRead(thread, 'USER');
        broadcastRead(thread, 'USER', messageIds, readAt);
        await broadcastUnreadForThread(thread);
        return res.json({ messageIds, readAt });
      } catch (err) {
        return next(err);
      }
    },

    // ===== Vendor / Superadmin endpoints =====
    async adminUnread(req, res, next) {
      try {
        const count = await model.countAdminUnread(req.account);
        return res.json({ count });
      } catch (err) {
        return next(err);
      }
    },

    async adminListThreads(req, res, next) {
      try {
        const filterKind = String(req.query.kind || 'all');
        const threads = await attachListMetaFlags(await model.listAdminThreads(req.account, filterKind));
        const unreadCount = await model.countAdminUnread(req.account);
        return res.json({ threads, unreadCount });
      } catch (err) {
        return next(err);
      }
    },

    async adminStartVendorThread(req, res, next) {
      try {
        const thread = await attachMetaFlags(await model.getOrCreateVendorAdminThread(req.account));
        const messages = await model.getMessages(thread.id);
        return res.json({ thread, messages });
      } catch (err) {
        return next(err);
      }
    },

    async adminGetMessages(req, res, next) {
      try {
        const thread = await model.findThreadForAdmin(req.params.id, req.account);
        if (!thread) return res.status(404).json({ message: 'Chat thread not found' });
        const messages = await model.getMessages(thread.id);
        return res.json({ thread: await attachMetaFlags(thread), messages });
      } catch (err) {
        return next(err);
      }
    },

    async adminToggleThreadAi(req, res, next) {
      try {
        const thread = await model.findThreadForAdmin(req.params.id, req.account);
        if (!thread) return res.status(404).json({ message: 'Chat thread not found' });
        const paused = Boolean(req.body?.paused);
        await setThreadAiPaused(thread.id, paused);
        return res.json({ threadId: thread.id, aiPaused: paused });
      } catch (err) {
        return next(err);
      }
    },

    async adminSendMessage(req, res, next) {
      try {
        const thread = await model.findThreadForAdmin(req.params.id, req.account);
        if (!thread) return res.status(404).json({ message: 'Chat thread not found' });
        const senderType = req.account.id === 1 ? 'ADMIN' : 'VENDOR';
        const message = await model.addMessage(
          thread,
          { type: senderType, id: req.account.id, name: req.account.username || (senderType === 'ADMIN' ? 'Superadmin' : 'Vendor') },
          req.body?.body,
        );
        // If admin/vendor replied in time, cancel the pending 5s AI fallback timer for this turn
        cancelPendingAiReply(thread.id);
        const aiPaused = await isThreadAiPaused(thread.id);
        const updatedThread = { ...thread, lastMessageText: message.body.slice(0, 180), lastMessageAt: message.createdAt, aiPaused };
        broadcastMessage(updatedThread, message);
        await broadcastUnreadForThread(updatedThread);
        return res.status(201).json({ message, aiPaused });
      } catch (err) {
        return next(err);
      }
    },

    async adminMarkRead(req, res, next) {
      try {
        const thread = await model.findThreadForAdmin(req.params.id, req.account);
        if (!thread) return res.status(404).json({ message: 'Chat thread not found' });
        const readerType = req.account.id === 1 ? 'ADMIN' : 'VENDOR';
        const { messageIds, readAt } = await model.markRead(thread, readerType);
        broadcastRead(thread, readerType, messageIds, readAt);
        await broadcastUnreadForThread(thread);
        return res.json({ messageIds, readAt });
      } catch (err) {
        return next(err);
      }
    },
  };
}
