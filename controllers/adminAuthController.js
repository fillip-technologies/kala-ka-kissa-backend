import bcrypt from 'bcryptjs';
import adminModel from '../models/adminModel.js';
import creatorWorkflowModel from '../models/creatorWorkflowModel.js';
import { issue, cookieOptions } from '../middleware/auth.js';
import { adminIdentity } from '../utils/ownership.js';
import {
  resolveKycUpload,
  removeNewImages,
  requireKycFile,
  validateKycDetails,
  validateKycFields,
} from '../utils/kycValidation.js';
import { adminKycTag } from '../utils/kycFiles.js';

export default function adminAuthController() {
  const model = adminModel();
  const workflow = creatorWorkflowModel();

  async function enrichAccount(row) {
    const base = row.role ? row : adminIdentity(row);
    if (base.id === 1) return { ...base, kycStatus: 'APPROVED', kyc: null };
    const kyc = await workflow.getVendorKyc(base.id);
    return {
      ...base,
      kycStatus: kyc ? kyc.status : 'APPROVED',
      kyc: kyc || null,
    };
  }

  return {
    async login(req, res, next) {
      try {
        const username = String(req.body.username || '').trim();
        const password = String(req.body.password || '');
        if (!username || !password || Buffer.byteLength(password) > 72) return res.status(401).json({
          message: 'Invalid username or password'
        });
        const account = model.findByUsernameOrEmail
          ? await model.findByUsernameOrEmail(username)
          : await model.findByUsername(username);
        if (!account || !(await bcrypt.compare(password, account.password))) return res.status(401).json({
          message: 'Invalid username or password'
        });
        issue(res, 'admin', account);
        const enriched = await enrichAccount(account);
        return res.json({
          account: enriched,
          message: 'Login successful'
        });
      } catch (error) {
        // One JSON error handler keeps 400/401/403/404/409/500 responses consistent.
        return next(error);
      }
    },
    async register(req, res, next) {
      const uploaded = [];
      try {
        const username = String(req.body.username || '').trim();
        const email = String(req.body.email || '').trim().toLowerCase();
        const password = String(req.body.password || '');
        if (!/^[a-zA-Z0-9._-]{3,40}$/.test(username)) {
          return res.status(422).json({ message: 'Username must be 3–40 letters, numbers, dots, _ or -' });
        }
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 191) {
          return res.status(422).json({ message: 'Enter a valid email address' });
        }
        if (password.length < 8 || Buffer.byteLength(password) > 72 || !/\d/.test(password)) {
          return res.status(422).json({ message: 'Password must be 8–72 characters and include a number' });
        }

        // Check everything before the account exists. New documents must be real
        // uploaded files; paths to existing files are not accepted at registration.
        requireKycFile(req, 'aadharImage', 'Aadhar card');
        requireKycFile(req, 'panImage', 'PAN card');
        validateKycFields(req.body);

        const [existingUsername, existingEmail] = await Promise.all([
          model.findByUsername(username),
          model.findByEmail(email),
        ]);
        if (existingUsername) {
          return res.status(409).json({ message: 'Username is already taken' });
        }
        if (existingEmail) {
          return res.status(409).json({ message: 'Email is already registered' });
        }

        const hashedPassword = await bcrypt.hash(password, 12);
        const created = await model.create({ username, email, password: hashedPassword });
        try {
          const owner = adminKycTag(created.id);
          const aadharImage = await resolveKycUpload(req, 'aadharImage', '', 'Aadhar card', uploaded, owner);
          const panImage = await resolveKycUpload(req, 'panImage', '', 'PAN card', uploaded, owner);
          await workflow.submitVendorKyc(created.id, {
            username: created.username,
            email: created.email,
            roleRequested: 'vendor',
            ...validateKycDetails(req.body, aadharImage, panImage),
          });
        } catch (error) {
          // Never leave a vendor account without its KYC record.
          await model.remove(created.id).catch(() => {});
          throw error;
        }

        issue(res, 'admin', created);
        const enriched = await enrichAccount(created);
        return res.status(201).json({
          account: enriched,
          message: 'Vendor registration submitted for Superadmin verification.',
        });
      } catch (error) {
        await removeNewImages(uploaded);
        return next(error);
      }
    },
    async me(req, res, next) {
      try {
        return res.json({
          account: await enrichAccount(req.account),
        });
      } catch (error) {
        // One JSON error handler keeps 400/401/403/404/409/500 responses consistent.
        return next(error);
      }
    },
    async getKyc(req, res, next) {
      try {
        const kyc = await workflow.getVendorKyc(req.account.id);
        return res.json({ kyc });
      } catch (error) {
        return next(error);
      }
    },
    async submitKyc(req, res, next) {
      const uploaded = [];
      try {
        if (req.account.id === 1) {
          return res.status(400).json({ message: 'Superadmin does not need vendor KYC.' });
        }
        const existing = await workflow.getVendorKyc(req.account.id);
        const owner = adminKycTag(req.account.id);
        const aadharImage = await resolveKycUpload(
          req,
          'aadharImage',
          existing?.aadharImage || '',
          'Aadhar card',
          uploaded,
          owner,
        );
        const panImage = await resolveKycUpload(
          req,
          'panImage',
          existing?.panImage || '',
          'PAN card',
          uploaded,
          owner,
        );
        const kyc = validateKycDetails(req.body, aadharImage, panImage);
        const saved = await workflow.submitVendorKyc(req.account.id, {
          username: req.account.username,
          email: req.account.email,
          ...kyc,
        });
        return res.json({
          kyc: saved,
          account: await enrichAccount(req.account),
          message: 'KYC verification details submitted. Awaiting Superadmin approval.',
        });
      } catch (error) {
        await removeNewImages(uploaded);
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
