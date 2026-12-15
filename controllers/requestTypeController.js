import requestTypeModel from '../models/requestTypeModel.js';
import { requestTypeInput } from '../utils/requestValidation.js';
import { recordId } from '../utils/siteValidation.js';
import { requestKinds } from '../config/requestFields.js';
export default function requestTypeController() {
  const model = requestTypeModel();
  return {
    async publicIndex(req, res, next) {
      try {
        return res.json({ data: await model.list(true) });
      } catch (error) {
        next(error);
      }
    },
    async index(req, res, next) {
      try {
        return res.json({ rows: await model.list(), kinds: requestKinds });
      } catch (error) {
        next(error);
      }
    },
    async store(req, res, next) {
      try {
        return res
          .status(201)
          .json({
            message: 'Request type created',
            row: await model.create(requestTypeInput(req.body)),
          });
      } catch (error) {
        next(error);
      }
    },
    async update(req, res, next) {
      try {
        return res.json({
          message: 'Request type updated',
          row: await model.update(recordId(req.params.id), requestTypeInput(req.body)),
        });
      } catch (error) {
        next(error);
      }
    },
  };
}
