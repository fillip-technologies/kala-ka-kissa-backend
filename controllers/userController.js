import userModel from '../models/userModel.js';
import creatorWorkflowModel from '../models/creatorWorkflowModel.js';
import { paging } from '../utils/adminView.js';
import { recordId } from '../utils/catalogValidation.js';

const clean = (value) => (typeof value === 'string' ? value.trim() : '');
export default function userController() {
  const model = userModel();
  return {
    async index(req, res, next) {
      try {
        const status = ['PENDING', 'APPROVED', 'REJECTED'].includes(req.query.status) ? req.query.status : '';
        const {
          page: requestedPage,
          take
        } = paging(req);
        const total = await model.countByStatus(status);
        const page = Math.min(requestedPage, Math.max(1, Math.ceil(total / take)));
        const workflow = creatorWorkflowModel();
        const [rows, phones, kycs] = await Promise.all([
          model.listByStatus(status, page, take),
          workflow.getAllUserPhones ? workflow.getAllUserPhones() : {},
          workflow.listVendorKycs ? workflow.listVendorKycs() : [],
        ]);
        const kycByUserId = {};
        const kycByEmail = {};
        for (const kyc of kycs) {
          if (kyc.linkedUserId) kycByUserId[String(kyc.linkedUserId)] = kyc;
          if (kyc.email) kycByEmail[String(kyc.email).trim().toLowerCase()] = kyc;
        }
        return res.json({
          title: 'Users',
          rows: rows.map((row) => ({
            ...row,
            phone: phones[String(row.id)] || kycByUserId[String(row.id)]?.phone || kycByEmail[String(row.email || '').trim().toLowerCase()]?.phone || '',
            kyc:
              kycByUserId[String(row.id)] ||
              kycByEmail[String(row.email || '').trim().toLowerCase()] ||
              null,
          })),
          page,
          total,
          status: req.query.status || ''
        });
      } catch (error) {
        // One JSON error handler keeps 400/401/403/404/409/500 responses consistent.
        return next(error);
      }
    },
    async status(req, res, next) {
      try {
        const id = recordId(req.params.id);
        if (!['PENDING', 'APPROVED', 'REJECTED'].includes(req.body.status)) return res.status(400).json({
          message: 'Invalid input'
        });
        await model.changeStatus(id, req.body.status);
        const workflow = creatorWorkflowModel();
        if (workflow.syncVendorKycByUserId) {
          await workflow.syncVendorKycByUserId(
            id,
            req.body.status,
            req.account.id,
            req.body.adminNote || '',
          );
        }
        return res.json({
          message: 'User status updated and KYC verification synced'
        });
      } catch (error) {
        // One JSON error handler keeps 400/401/403/404/409/500 responses consistent.
        return next(error);
      }
    },
    async roleRequests(req, res, next) {
      try {
        const rows = await creatorWorkflowModel().listRoleRequests();
        return res.json({ rows });
      } catch (error) {
        return next(error);
      }
    },
    async reviewRoleRequest(req, res, next) {
      try {
        const id = recordId(req.params.id);
        const status = clean(req.body.status);
        const adminNote = clean(req.body.adminNote);
        const request = await creatorWorkflowModel().reviewRoleRequest(
          id,
          status,
          req.account.id,
          adminNote,
        );
        return res.json({
          message:
            status === 'APPROVED'
              ? 'Profile switch approved and account role updated'
              : 'Profile switch request rejected',
          request,
        });
      } catch (error) {
        return next(error);
      }
    },
    async vendorKycs(req, res, next) {
      try {
        const rows = await creatorWorkflowModel().listVendorKycs();
        return res.json({ rows });
      } catch (error) {
        return next(error);
      }
    },
    async reviewVendorKyc(req, res, next) {
      try {
        const id = recordId(req.params.id);
        const status = clean(req.body.status);
        const adminNote = clean(req.body.adminNote);
        const kyc = await creatorWorkflowModel().reviewVendorKyc(
          id,
          status,
          req.account.id,
          adminNote,
        );
        return res.json({
          message:
            status === 'APPROVED'
              ? 'Vendor KYC approved and panel access activated'
              : 'Vendor KYC verification rejected',
          kyc,
        });
      } catch (error) {
        return next(error);
      }
    }
  };
}
