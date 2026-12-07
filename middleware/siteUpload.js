// Upload limits only; signature validation/storage happen after form validation.
import multer from 'multer';
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 8 * 1024 * 1024,
    files: 2,
    fields: 50,
    fieldSize: 30000
  }
});
export const siteUpload = upload.fields([{
  name: 'cover',
  maxCount: 1
}, {
  name: 'thumbnail',
  maxCount: 1
}]);
export const imageUpload = upload.single('image');
export const coverUpload = upload.single('cover');
export const sampleUpload = upload.single('sample');
