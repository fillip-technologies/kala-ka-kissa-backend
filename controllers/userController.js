import userModel from '../models/userModel.js';
import { paging } from '../utils/adminView.js';
import { recordId } from '../utils/catalogValidation.js';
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
        const rows = await model.listByStatus(status, page, take);
        return res.json({
          title: 'Users',
          rows,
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
        return res.json({
          message: 'User status updated'
        });
      } catch (error) {
        // One JSON error handler keeps 400/401/403/404/409/500 responses consistent.
        return next(error);
      }
    }
  };
}
