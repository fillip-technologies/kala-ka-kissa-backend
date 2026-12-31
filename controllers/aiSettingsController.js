import { getAiSettingsAdminView, saveAiSettings, testGeminiConnection } from '../utils/aiAutoReply.js';

function ensureSuperadmin(req, res) {
  if (req.account?.id !== 1) {
    res.status(403).json({ message: 'Only Superadmin can manage AI Auto-Reply settings.' });
    return false;
  }
  return true;
}

export default function aiSettingsController() {
  return {
    async show(req, res, next) {
      try {
        if (!ensureSuperadmin(req, res)) return;
        const settings = await getAiSettingsAdminView();
        return res.json({ settings });
      } catch (err) {
        return next(err);
      }
    },

    async save(req, res, next) {
      try {
        if (!ensureSuperadmin(req, res)) return;
        const settings = await saveAiSettings(req.body || {});
        return res.json({ settings, message: 'AI Auto-Reply settings saved.' });
      } catch (err) {
        return next(err);
      }
    },

    async test(req, res, next) {
      try {
        if (!ensureSuperadmin(req, res)) return;
        const result = await testGeminiConnection(req.body || {});
        return res.json(result);
      } catch (err) {
        return res.status(400).json({ message: err.message || 'Gemini connection test failed.' });
      }
    },
  };
}
