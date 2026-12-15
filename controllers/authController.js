import bcrypt from 'bcryptjs';
import userModel from '../models/userModel.js';
import adminModel from '../models/adminModel.js';
import creatorWorkflowModel from '../models/creatorWorkflowModel.js';
import { issue, safeUser, cookieOptions } from '../middleware/auth.js';
import { resolveKycUpload, removeNewImages, validateKycDetails, validatePhone } from '../utils/kycValidation.js';

const clean = (value) => (typeof value === 'string' ? value.trim() : '');
export default function authController() {
  const model = userModel();
  const admins = adminModel();
  const workflow = creatorWorkflowModel();

  async function ensureLinkedVendor(userRow, passwordHash) {
    const existing = await admins.findByEmail(userRow.email);
    if (existing) return existing;
    const username = await admins.nextVendorUsername(userRow.email.split('@')[0], userRow.id);
    return admins.create({
      username,
      email: userRow.email,
      password: passwordHash,
    });
  }

  return {
    async signup(req, res, next) {
      try {
        const { name, email, password, role } = req.body;
        const phone = req.body.phone !== undefined && String(req.body.phone).trim()
          ? validatePhone(req.body.phone, true)
          : '';
        const hashedPassword = await bcrypt.hash(password, 12);

        const user = await model.create({
          name,
          email,
          password: hashedPassword,
          role,
          status: role === 'buyer' ? 'APPROVED' : 'PENDING',
        });
        if (phone) {
          await workflow.setUserPhone(user.id, phone);
        }

        let redirectToAdmin = null;
        if (role === 'artist' || role === 'organiser') {
          const vendorAdmin = await ensureLinkedVendor(user, hashedPassword);
          await workflow.ensurePendingVendorKyc(vendorAdmin.id, {
            username: vendorAdmin.username,
            email: user.email,
            linkedUserId: user.id,
            roleRequested: role,
            fullName: name,
            phone,
          });
          issue(res, 'admin', vendorAdmin);
          redirectToAdmin = '/admin/';
        }

        return res.status(201).json({
          message:
            role === 'buyer'
              ? 'Registration successful. You can log in now.'
              : 'Account created! Complete vendor KYC details in the admin panel to await approval.',
          user: safeUser(user),
          phone,
          ...(redirectToAdmin ? { redirectToAdmin } : {}),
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
              ? 'Your account is awaiting KYC & admin approval.'
              : 'Your account is not approved.';
          return res.status(403).json({
            message,
          });
        }
        issue(res, 'user', user, req.body.remember === true);
        const phone = await workflow.getUserPhone(user.id);
        return res.json({
          message: 'Login successful',
          user: safeUser(user),
          phone,
        });
      } catch (error) {
        // One JSON error handler keeps 400/401/403/404/409/500 responses consistent.
        return next(error);
      }
    },
    async me(req, res, next) {
      try {
        const phone = await workflow.getUserPhone(req.account.id);
        return res.json({
          user: safeUser(req.account),
          phone,
        });
      } catch (error) {
        // One JSON error handler keeps 400/401/403/404/409/500 responses consistent.
        return next(error);
      }
    },
    async savePhone(req, res, next) {
      try {
        const phone = validatePhone(req.body.phone, true);
        await workflow.setUserPhone(req.account.id, phone);
        return res.json({
          message: 'Phone number saved',
          phone,
        });
      } catch (error) {
        return next(error);
      }
    },
    async uploadKycImages(req, res, next) {
      const uploaded = [];
      try {
        const aadharImage = req.files?.aadharImage?.[0]
          ? await resolveKycUpload(req, 'aadharImage', '', 'Aadhar card', uploaded)
          : '';
        const panImage = req.files?.panImage?.[0]
          ? await resolveKycUpload(req, 'panImage', '', 'PAN card', uploaded)
          : '';
        if (!aadharImage && !panImage) {
          return res.status(422).json({ message: 'Select an Aadhar or PAN card image to upload.' });
        }
        return res.status(201).json({
          ...(aadharImage ? { aadharImage } : {}),
          ...(panImage ? { panImage } : {}),
        });
      } catch (error) {
        await removeNewImages(uploaded);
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

    async roleRequest(req, res, next) {
      try {
        const request = await workflow.getUserRoleRequest(req.account.id);
        return res.json({ request });
      } catch (error) {
        return next(error);
      }
    },

    async requestRoleSwitch(req, res, next) {
      try {
        const requestedRole = clean(req.body.requestedRole);
        const note = clean(req.body.note);
        if (!note || note.length < 10) {
          return res.status(422).json({
            message: 'Please share a short bio or reason (at least 10 characters).',
          });
        }
        const kyc = validateKycDetails(
          req.body,
          clean(req.body.aadharImage),
          clean(req.body.panImage),
        );
        const fullUser = await model.findById(req.account.id);
        let linkedAdmin = null;
        if (fullUser?.password) {
          linkedAdmin = await ensureLinkedVendor(req.account, fullUser.password);
          issue(res, 'admin', linkedAdmin);
        }
        const request = await workflow.submitRoleRequest(req.account, requestedRole, note, {
          ...kyc,
          ...(linkedAdmin
            ? { linkedAdminId: linkedAdmin.id, adminUsername: linkedAdmin.username }
            : {}),
        });
        return res.status(201).json({
          message: 'KYC & profile switch submitted. Awaiting Superadmin verification.',
          request,
        });
      } catch (error) {
        return next(error);
      }
    },
  };
}
