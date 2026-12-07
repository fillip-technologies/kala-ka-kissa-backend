import bcrypt from 'bcryptjs';
import adminModel from '../models/adminModel.js';
import { issue, cookieOptions } from '../middleware/auth.js';
import { adminIdentity } from '../utils/ownership.js';
export default function adminAuthController() {
  const model = adminModel();
  return {
    async login(req, res, next) {
      try {
        const username = String(req.body.username || '').trim();
        const password = String(req.body.password || '');
        if (!username || !password || Buffer.byteLength(password) > 72) return res.status(401).json({
          message: 'Invalid username or password'
        });
        const account = await model.findByUsername(username);
        if (!account || !(await bcrypt.compare(password, account.password))) return res.status(401).json({
          message: 'Invalid username or password'
        });
        issue(res, 'admin', account);
        return res.json({
          account: adminIdentity(account),
          message: 'Login successful'
        });
      } catch (error) {
        // One JSON error handler keeps 400/401/403/404/409/500 responses consistent.
        return next(error);
      }
    },
    async me(req, res, next) {
      try {
        return res.json({
          account: req.account
        });
      } catch (error) {
        // One JSON error handler keeps 400/401/403/404/409/500 responses consistent.
        return next(error);
      }
    },
    async logout(req, res, next) {
      try {
        res.clearCookie('kkk_admin', cookieOptions);
        return res.json({
          message: 'Logged out'
        });
      } catch (error) {
        // One JSON error handler keeps 400/401/403/404/409/500 responses consistent.
        return next(error);
      }
    }
  };
}
