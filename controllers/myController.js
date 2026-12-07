import myModel from '../models/myModel.js';
import { text, integer } from '../utils/siteValidation.js';
export default function myController() {
  const model = myModel();
  return {

    async gstCalculation(req, res, next){
      try {
        // calculation gst of amount
        const {productAmount, gstPercentage} = req.body;
        const amount = Number(productAmount);
        const percent = Number(gstPercentage);
        if (!Number.isFinite(amount) || amount < 0 || !Number.isFinite(percent) || percent < 0 || percent > 100) return res.status(422).json({ message: 'Invalid amount or GST percentage' });
        const gstAmount = Math.round(amount * percent) / 100;
        return res.json({ gstAmount });
      } catch (error) {
        return next(error);
      }
    },
   
    async index(req, res, next) {
      try {
        // 1. Read and validate the URL values.
        const search = text(req.query.q || '', 'search', 0, 191);
        const page = integer(req.query.page || 1, 'page', 1, 100000);
        // 2. Read MySQL through this page's model.
        const [data, total] = await Promise.all([model.listUsers(search, page), model.countUsers(search)]);
        // 3. Return safe display fields to MyPage.jsx.
        return res.status(200).json({
          success: true,
          count: data.length,
          total,
          page,
          data
        });
      } catch (error) {
        // One JSON error handler keeps 400/401/403/404/409/500 responses consistent.
        return next(error);
      }
    }
  };
}
