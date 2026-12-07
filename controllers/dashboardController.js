import dashboardModel from '../models/dashboardModel.js';
export default function dashboardController() {
  const model = dashboardModel();
  return {
    async index(req, res, next) {
      try {
        return res.json(await model.countsForAccount(req.account.id));
      } catch (error) {
        // One JSON error handler keeps 400/401/403/404/409/500 responses consistent.
        return next(error);
      }
    }
  };
}
