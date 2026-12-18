import bcrypt from 'bcryptjs';
import userModel from '../models/userModel.js';
import adminModel from '../models/adminModel.js';
import creatorWorkflowModel from '../models/creatorWorkflowModel.js';
import { issue, safeUser, cookieOptions } from '../middleware/auth.js';
import { resolveKycUpload, removeNewImages, validateKycDetails, validatePhone } from '../utils/kycValidation.js';
import { userKycTag } from '../utils/kycFiles.js';

const clean = (value) => (typeof value === 'string' ? value.trim() : '');
const adminEmailTaken = () =>
  Object.assign(
    new Error('This email already belongs to an admin panel account. Log in to the admin panel instead.'),
    { status: 409 },
  );
export default function authController() {
  const model = userModel();
  const admins = adminModel();
  const workflow = creatorWorkflowModel();

  // Returns the vendor admin account linked to this user. An existing admin account
  // is reused only when it was created for this same user. A matching email alone
  // proves nothing (emails are not verified), so it must never hand out that
  // account's login cookie, and never the superadmin's.
  async function ensureLinkedVendor(userRow, passwordHash, seed = {}) {
    const existing = await admins.findByEmail(userRow.email);
    if (existing) {
      if (existing.id !== 1) {
        const kyc = await workflow.getVendorKyc(existing.id);
        if (kyc && Number(kyc.linkedUserId) === Number(userRow.id)) return existing;
      }
      throw adminEmailTaken();
    }
    const username = await admins.nextVendorUsername(userRow.email.split('@')[0], userRow.id);
    const created = await admins.create({
      username,
      email: userRow.email,
      password: passwordHash,
    });
    // Record the link immediately so a later retry by this user is recognised.
    await workflow.ensurePendingVendorKyc(created.id, {
      username: created.username,
      email: userRow.email,
      linkedUserId: userRow.id,
      ...seed,
    });
    return created;
  }

  return {
    async signup(req, res, next) {
      try {
        const { name, email, password, role } = req.body;
        const phone = req.body.phone !== undefined && String(req.body.phone).trim()
          ? validatePhone(req.body.phone, true)
          : '';
        const vendorRole = role === 'artist' || role === 'organiser';
        // An admin account with this email may only be joined by someone who knows
        // its password. The superadmin account can never be joined this way.
        let existingAdmin = null;
        if (vendorRole) {
          existingAdmin = await admins.findByEmail(email);
          if (
            existingAdmin &&
            (existingAdmin.id === 1 || !(await bcrypt.compare(password, existingAdmin.password)))
          )
            throw adminEmailTaken();
        }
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
        if (vendorRole) {
          const seed = { roleRequested: role, fullName: name, phone };
          const vendorAdmin = existingAdmin || (await ensureLinkedVendor(user, hashedPassword, seed));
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
        const owner = userKycTag(req.account.id);
        const aadharImage = req.files?.aadharImage?.[0]
          ? await resolveKycUpload(req, 'aadharImage', '', 'Aadhar card', uploaded, owner)
          : '';
        const panImage = req.files?.panImage?.[0]
          ? await resolveKycUpload(req, 'panImage', '', 'PAN card', uploaded, owner)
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
        if (req.account.role !== 'buyer') {
          return res.status(409).json({ message: 'Only Art lover accounts can request a profile switch' });
        }
        if (!['artist', 'organiser'].includes(requestedRole)) {
          return res.status(422).json({ message: 'Choose Artist or Organiser' });
        }
        // Documents must be ones this user uploaded (or already on their request).
        const previous = (await workflow.getUserRoleRequest(req.account.id))?.kyc || {};
        const owner = userKycTag(req.account.id);
        const kyc = validateKycDetails(
          req.body,
          await resolveKycUpload(req, 'aadharImage', previous.aadharImage, 'Aadhar card', [], owner),
          await resolveKycUpload(req, 'panImage', previous.panImage, 'PAN card', [], owner),
        );
        const fullUser = await model.findById(req.account.id);
        let linkedAdmin = null;
        if (fullUser?.password) {
          linkedAdmin = await ensureLinkedVendor(req.account, fullUser.password, {
            roleRequested: requestedRole,
          });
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
