import { APP_CONFIG } from '../../shared/apiEndpoints.js';
import { ADMIN_ENDPOINTS } from '../../shared/apiEndpoints.js';
import { useState } from "react";
import { api } from "../api.js";
import { Message } from "../components/Common.jsx";

export default function Login({ onLogin }) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(event) {
    event.preventDefault();
    setError(""); setBusy(true);
    const fields = new FormData(event.currentTarget);
    try {
      const result = await api(ADMIN_ENDPOINTS.LOGIN, "POST", { username: fields.get("username"), password: fields.get("password") });
      onLogin(result.account);
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }
  return <div className="admin-login"><div className="card card-outline card-primary shadow-sm"><div className="card-header text-center"><h1 className="h4 mb-0">Kala Ka Kissa</h1><p className="text-secondary mb-0 mt-2">Admin & vendor login</p></div><div className="card-body">
    <Message error={error} />
    <form onSubmit={submit}><label className="form-label" htmlFor="username">Username</label><input id="username" name="username" className="form-control mb-3" autoComplete="username" required />
    <label className="form-label" htmlFor="password">Password</label><input id="password" name="password" className="form-control mb-3" type="password" autoComplete="current-password" required />
    <button className="btn btn-primary w-100" disabled={busy}>{busy ? "Signing in..." : "Sign in"}</button></form><a href={APP_CONFIG.websiteOrigin} className="d-block mt-3 text-center">Back to website</a>
  </div></div></div>;
}
