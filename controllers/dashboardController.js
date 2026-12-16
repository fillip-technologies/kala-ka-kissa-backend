import dashboardModel from '../models/dashboardModel.js';
import { dashboardQuery } from '../utils/dashboard.js';
export default function dashboardController() {
  const model = dashboardModel();
  return {
    async index(req, res, next) {
      try {
        const options = dashboardQuery(req.query);
        const [counts, overview] = await Promise.all([
          model.countsForAccount(req.account.id), model.overview(req.account, options),
        ]);
        return res.json({ ...counts, ...overview });
      } catch (error) {
        // One JSON error handler keeps 400/401/403/404/409/500 responses consistent.
        return next(error);
      }
    }
  };
}
