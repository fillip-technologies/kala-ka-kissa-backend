import bcrypt from 'bcryptjs';
import userModel from '../models/userModel.js';
import { issue, safeUser, cookieOptions } from '../middleware/auth.js';
export default function authController() {
  const model = userModel();

  return {
    async signup(req, res, next) {
      try {
        const { name, email, password, role } = req.body;
        const hashedPassword = await bcrypt.hash(password, 12);

        const user = await model.create({
          name,
          email,
          password: hashedPassword,
          role,
          status: role === 'buyer' ? 'APPROVED' : 'PENDING',
        });

        return res.status(201).json({
          message:
            role === 'buyer'
              ? 'Registration successful. You can log in now.'
              : 'Registration successful. Await admin approval.',
          user: safeUser(user),
        });
      } catch (error) {
        // One JSON error handler keeps 400/401/403/404/409/500 responses consistent.
        return next(error);
      }
    },

    async login(req, res, next) {
      try {
        const user = await model.findByEmail(req.body.email);
        if (!user || !(await bcrypt.compare(req.body.password, user.password)))
          return res.status(401).json({
            message: 'Invalid email or password',
          });
        if (user.status !== 'APPROVED') {
          const message =
            user.status === 'PENDING'
              ? 'Your account is awaiting admin approval.'
              : 'Your account is not approved.';
          return res.status(403).json({
            message,
          });
        }
        issue(res, 'user', user, req.body.remember === true);
        return res.json({
          message: 'Login successful',
          user: safeUser(user),
        });
      } catch (error) {
        // One JSON error handler keeps 400/401/403/404/409/500 responses consistent.
        return next(error);
      }
    },
    async me(req, res, next) {
      try {
        return res.json({
          user: safeUser(req.account),
        });
      } catch (error) {
        // One JSON error handler keeps 400/401/403/404/409/500 responses consistent.
        return next(error);
      }
    },
    async logout(req, res, next) {
      try {
        res.clearCookie('kkk_user', cookieOptions);
        return res.json({
          message: 'Logged out',
        });
      } catch (error) {
        // One JSON error handler keeps 400/401/403/404/409/500 responses consistent.
        return next(error);
      }
    },
  };
}
