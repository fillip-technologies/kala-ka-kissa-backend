// KYC documents (Aadhar/PAN) are private. Only the uploading account, the vendor
// account linked to that user, or the superadmin can view a file.
import { PUBLIC_ENDPOINTS } from '../shared/apiEndpoints.js';
import { Router } from 'express';
import { authenticate, wrap } from '../middleware/auth.js';
import creatorWorkflowModel from '../models/creatorWorkflowModel.js';
import { kycOwner, kycFilePath } from '../utils/kycFiles.js';

const router = Router();
const workflow = creatorWorkflowModel();
const notFound = (res) => res.status(404).json({ message: 'Not found' });

async function canView(req, owner) {
  const admin = await authenticate(req, 'admin');
  if (admin?.id === 1) return true;
  if (owner.kind === 'admin') return admin?.id === owner.id;
  const user = await authenticate(req, 'user');
  if (user?.id === owner.id) return true;
  // A vendor account created from a user's profile switch may view that user's documents.
  if (!admin) return false;
  const kyc = await workflow.getVendorKyc(admin.id);
  return Number(kyc?.linkedUserId) === owner.id;
}

router.get(
  PUBLIC_ENDPOINTS.KYC_FILE,
  wrap(async (req, res, next) => {
    const owner = kycOwner(req.params.name);
    if (!owner || !(await canView(req, owner))) return notFound(res);
    res.set('Cache-Control', 'private, no-store');
    res.sendFile(kycFilePath(req.params.name), { dotfiles: 'deny' }, (error) => {
      if (!error) return;
      if (!res.headersSent) return notFound(res);
      next(error);
    });
  }),
);
export default router;
