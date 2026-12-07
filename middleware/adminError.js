// Every admin API error returns JSON. React displays it on the same page.
export function adminError(error, req, res, next) {
  if (res.headersSent) return next(error);
  let status = error.status || 500;
  let message = "Unable to complete the request. Please try again.";
  if (error.code === "P2002") { status = 409; message = "Duplicate record already exists."; }
  else if (error.code === "P2003") { status = 409; message = "This record has related records. Unpublish it instead of deleting it."; }
  else if (error.code === "P2025") { status = 404; message = "Record not found."; }
  else if (error.code === "LIMIT_FILE_SIZE") { status = 413; message = "Image exceeds the permitted size."; }
  else if (error.code?.startsWith("LIMIT_")) { status = 400; message = "Invalid upload."; }
  else if (status >= 400 && status < 500) { message = error.message; }
  if (status === 500) console.error(error.code || error.message);
  return res.status(status).json({ success: false, message });
}
