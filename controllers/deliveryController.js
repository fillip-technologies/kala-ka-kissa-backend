import deliveryModel from '../models/deliveryModel.js';
export default function deliveryController() {
  const model = deliveryModel();
  return {
    async checkPincode(req, res, next) {
      try {
        return res.json(await model.check(req.params.pincode));
      } catch (error) {
        return next(error);
      }
    },
  };
}
