import { Router } from 'express';
import { protect } from '../middleware/auth.js';
import chatController from '../controllers/chatController.js';

const router = Router();
const chat = chatController();

router.get('/chat/unread', protect('user'), chat.userUnread);
router.get('/chat/threads', protect('user'), chat.userListThreads);
router.post('/chat/threads', protect('user'), chat.userStartProductThread);
router.get('/chat/threads/:id/messages', protect('user'), chat.userGetMessages);
router.post('/chat/threads/:id/messages', protect('user'), chat.userSendMessage);
router.post('/chat/threads/:id/read', protect('user'), chat.userMarkRead);

export default router;
