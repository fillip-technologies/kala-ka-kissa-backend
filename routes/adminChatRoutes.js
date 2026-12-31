import { Router } from 'express';
import chatController from '../controllers/chatController.js';

const router = Router();
const chat = chatController();

router.get('/chat/unread', chat.adminUnread);
router.get('/chat/threads', chat.adminListThreads);
router.post('/chat/vendor-thread', chat.adminStartVendorThread);
router.get('/chat/threads/:id/messages', chat.adminGetMessages);
router.post('/chat/threads/:id/messages', chat.adminSendMessage);
router.post('/chat/threads/:id/read', chat.adminMarkRead);
router.post('/chat/threads/:id/ai-toggle', chat.adminToggleThreadAi);

export default router;
