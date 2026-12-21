// Store images temporarily in memory. Save only after validation in the controller.
import multer from "multer";
const upload = multer({ 
  storage: multer.memoryStorage(), 
  limits: { 
    fileSize: 5 * 1024 * 1024, 
    files: 9, 
    fields: 40, 
    fieldSize: 60000 
  }});

// Only these named image inputs are accepted.
export const catalogUpload = upload.fields([
{ name: "image_one", maxCount: 1 }, 
{ name: "image_two", maxCount: 1 }, 
{ name: "image_three", maxCount: 1 }, 
{ name: "image_four", maxCount: 1 }, 
{ name: "portrait", maxCount: 1 }, 
{ name: "cover", maxCount: 1 },
{ name: "portfolio_1", maxCount: 1 },
{ name: "portfolio_2", maxCount: 1 },
{ name: "portfolio_3", maxCount: 1 },
{ name: "portfolio_4", maxCount: 1 },
{ name: "portfolio_5", maxCount: 1 }
]);