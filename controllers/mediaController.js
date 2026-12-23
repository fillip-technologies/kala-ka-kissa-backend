import mediaModel from '../models/mediaModel.js';
import { saveImage } from '../utils/images.js';
import { invalid } from '../utils/siteValidation.js';
export default function mediaController() {
  const model = mediaModel();
  return {
    async index(req, res, next) {
      try {
        return res.json({
          images: await model.listImages()
        });
      } catch (error) {
        // One JSON error handler keeps 400/401/403/404/409/500 responses consistent.
        return next(error);
      }
    },
    async destroy(req, res, next) {
      try {
        await model.deleteImage(req.params.name);
        return res.json({
          message: 'Image deleted'
        });
      } catch (error) {
        return next(error);
      }
    },
    async store(req, res, next) {
      try {
        if (!req.file) invalid('Choose an image');
        const url = await saveImage(req.file);
        return res.status(201).json({
          url,
          message: 'Image uploaded. Copy its URL into a page image field.'
        });
      } catch (error) {
        // One JSON error handler keeps 400/401/403/404/409/500 responses consistent.
        return next(error);
      }
    }
  };
}
