import { ADMIN_ENDPOINTS } from '../shared/apiEndpoints.js';
import { adminApiUrl } from '../config/apiConfig.js';
// All admin requests go through one function. JWT stays in an HTTP-only cookie.
export async function api(path, method = "GET", body) {
  const options = { method, credentials: "include" };
  if (body instanceof FormData) {
    options.body = body; // Browser adds the multipart boundary.
  } else if (body !== undefined) {
    options.headers = { "Content-Type": "application/json" };
    options.body = JSON.stringify(body);
  }
  const response = await fetch(adminApiUrl(path), options);
  let data;
  try { data = await response.json(); }
  catch { throw new Error("Backend did not return JSON. Check that the API is running."); }
  if (!response.ok) {
    if (response.status === 401 && path !== ADMIN_ENDPOINTS.LOGIN && path !== ADMIN_ENDPOINTS.ME) {
      window.location.replace("/admin/login");
    }
    const error = new Error(data.message || "Request failed");
    error.status = response.status;
    throw error;
  }
  return data;
}
