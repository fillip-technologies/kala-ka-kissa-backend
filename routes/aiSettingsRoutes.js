import { Router } from 'express';
import aiSettingsController from '../controllers/aiSettingsController.js';

const router = Router();
const ai = aiSettingsController();

router.get('/ai-settings', ai.show);
router.post('/ai-settings', ai.save);
router.post('/ai-settings/test', ai.test);

export default router;
