import { APP_CONFIG } from '../shared/apiEndpoints.js';
import jwt from "jsonwebtoken";
import { adminIdentity } from "../utils/ownership.js";
import adminModel from '../models/adminModel.js';
import userModel from '../models/userModel.js';
const admin = adminModel();
const user = userModel();

// =====================================================
// 1. Common Error Handling Function
// =====================================================

// Controller mein error aane par Express error handler
// ko error pass karta hai.

export function wrap(controller) {
  return async function (req, res, next) {
    try {
      return await controller(req, res, next);
    } catch (error) {
      next(error);
    }
  };
}

// =====================================================
// 2. Cookie Settings
// =====================================================
export const cookieOptions = {
  httpOnly: true,
  sameSite: "lax",
  secure: process.env.COOKIE_SECURE === "true",
  path: "/"
};
// =====================================================
// 3. Generate Login Token
// =====================================================

// Login successful hone par JWT token generate karta hai
// aur browser ki cookie mein save karta hai.

export function issue(res, kind, row, remember = false) {
  // Default login duration: 8 hours
  let duration = 8 * 60 * 60;
  // User ne Remember Me select kiya hai
  // to login duration 7 days rahega.
  if (kind === "user" && remember === true) {
    duration = 7 * 24 * 60 * 60;
  }

  // Token mein account ki basic information rakhein.
  const tokenData = {
    sub: String(row.id),
    kind: kind,
    version: row.version || 0
  };

  // Generate JWT token.
  const token = jwt.sign(tokenData, process.env.JWT_SECRET, {
    expiresIn: duration,
    algorithm: "HS256"
  });
  // Default cookie settings.
  const options = {
    ...cookieOptions
  };
  // Remember Me select hone par persistent cookie banayein.
  if (remember === true) {
    options.maxAge = duration * 1000;
  }
  // Cookie name: kkk_admin or kkk_user
  const cookieName = "kkk_" + kind;
  // Save token in browser cookie.
  res.cookie(cookieName, token, options);
}
// =====================================================
// 4. Authentication Failed Response
// =====================================================
// Login nahi hone par admin ko login page par bhejein.
// API request hone par JSON response return karein.

function authenticationFailed(req, res) {
  return res.status(401).json({
    message: "Authentication required"
  });
}

// =====================================================
// 5. Protect Routes
// =====================================================

// Check karta hai ki user ya admin logged in hai ya nahi.

export function protect(kind) {
  return wrap(async function (req, res, next) {
    // Step 1: Get token from browser cookie.
    const cookieName = "kkk_" + kind;
    const token = req.cookies?.[cookieName];
    // Token nahi mila.
    if (!token) {
      return authenticationFailed(req, res, kind);
    }

    // Step 2: Verify JWT token.
    let claims;
    try {
      claims = jwt.verify(token, process.env.JWT_SECRET, {
        algorithms: ["HS256"]
      });
        } catch {
      return authenticationFailed(req, res, kind);
    }

    // Step 3: Check account type.
    if (claims.kind !== kind) {
      return authenticationFailed(req, res, kind);
    }

    // Step 4: Get account ID from token.
    const accountId = Number(claims.sub);
    let account;

    // Step 5: Find account from database.
    if (kind === "admin") {
      account = await admin.findById(accountId);
    } else if (kind === "user") {
      account = await user.findById(accountId);
    }

    // Step 6: Check account exists or not.
    if (!account) {
      return authenticationFailed(req, res, kind);
    }

    // Step 7: Check user account status.
    if (kind === "user") {
      if (account.status !== "APPROVED") {
        return authenticationFailed(req, res, kind);
      }

      // Check whether login token is still valid.
      if (account.version !== claims.version) {
        return authenticationFailed(req, res, kind);
      }
    }

    // Step 8: Store logged-in account information.
    if (kind === "admin") {
      req.account = adminIdentity(account);
    } else {
      req.account = account;
    }
    // Step 9: Continue to controller.
    next();
  });
}

// =====================================================
// 6. Return Safe User Information
// =====================================================
// Password aur sensitive information return nahi karega.

export function safeUser(account) {
  return {
    id: account.id,
    name: account.name,
    email: account.email,
    role: account.role,
    status: account.status
  };
}

// =====================================================
// 7. Origin Security Middleware
// =====================================================

// Untrusted websites se aane wali POST, PUT,
// PATCH aur DELETE requests ko block karta hai.

export function originGuard(req, res, next) {
  // Allow read-only requests.
  const allowedMethods = ["GET", "HEAD", "OPTIONS"];
  if (allowedMethods.includes(req.method)) {
    return next();
  }

  // Default trusted website URLs.
  let allowedOrigins = [process.env.APP_ORIGIN || APP_CONFIG.websiteOrigin, process.env.ADMIN_ORIGIN || APP_CONFIG.adminOrigin];

  // Add additional trusted websites from .env.
  if (process.env.ALLOWED_ORIGINS) {
    const additionalOrigins = process.env.ALLOWED_ORIGINS.split(",");
    allowedOrigins = allowedOrigins.concat(additionalOrigins);
  }

  // Remove extra spaces and trailing slashes.
  allowedOrigins = allowedOrigins.map(function (origin) {
    return origin.trim().replace(/\/+$/, "");
  }).filter(Boolean);

  // Get request information.
  let origin = req.get("origin");
  const referer = req.get("referer");
  const fetchSite = req.get("sec-fetch-site");

  // Block cross-site requests.
  if (fetchSite === "cross-site") {
    return res.status(403).json({
      message: "Cross-site request blocked"
    });
  }
  // If origin is missing, check the referer.
  if (!origin || origin === "null") {
    try {
      if (referer) {
        origin = new URL(referer).origin;
      } else {
        origin = null;
      }
        } catch {
      origin = null;
    }
  }

  // Allow requests from trusted websites.
  if (origin && allowedOrigins.includes(origin)) {
    return next();
  }
  // Block unauthorized requests.
  return res.status(403).json({
    message: "Origin not allowed"
  });
}
