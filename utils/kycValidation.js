import { imageExtension } from './images.js';
import { isKycPath, ownsKycPath, saveKycImage, removeKycImages } from './kycFiles.js';

const fail = (message) => Object.assign(new Error(message), { status: 422 });
const clean = (value) => (typeof value === 'string' ? value.trim() : '');

export function normalizePhone(value) {
  return clean(value).replace(/[\s()-]/g, '');
}

export function validatePhone(value, required = true) {
  const normalized = normalizePhone(value);
  if (!normalized) {
    if (required) throw fail('Phone number is required');
    return '';
  }
  if (!/^\+?\d{10,15}$/.test(normalized)) {
    throw fail('Enter a valid 10 to 15 digit phone number');
  }
  return normalized;
}

export function validateAadhar(value) {
  const digits = clean(value).replace(/\s+/g, '');
  if (!/^\d{12}$/.test(digits)) {
    throw fail('Enter a valid 12-digit Aadhar number');
  }
  return digits;
}

export function validatePan(value) {
  const pan = clean(value).toUpperCase();
  if (!/^[A-Z]{5}\d{4}[A-Z]$/.test(pan)) {
    throw fail('Enter a valid 10-character PAN number (e.g. ABCDE1234F)');
  }
  return pan;
}

export function validateGst(value) {
  const gst = clean(value).toUpperCase();
  if (!gst) return '';
  if (!/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(gst)) {
    throw fail('Enter a valid 15-character GSTIN or leave blank');
  }
  return gst;
}

// Older KYC records still point at public /uploads files (move them with
// database/migrate-kyc-private.js). They are only accepted when already stored.
export function isUploadPath(value) {
  return typeof value === 'string' && /^\/uploads\/[\w-]+\.(png|jpg|webp)$/i.test(value.trim());
}

export function isKycImageRef(value) {
  return isKycPath(value) || isUploadPath(value);
}

// Check an uploaded KYC file before anything is written (used before an account exists).
export function requireKycFile(req, fieldName, label) {
  const file = req.files?.[fieldName]?.[0];
  if (!file) throw fail(`Upload a valid ${label} image (PNG, JPG, or WebP)`);
  try {
    imageExtension(file.buffer);
  } catch {
    throw fail(`Upload a valid ${label} image (PNG, JPG, or WebP)`);
  }
  return file;
}

// A new file is saved privately under ownerTag. A submitted path is accepted only
// when this account uploaded it, or when it is the document already on its record.
export async function resolveKycUpload(req, fieldName, existingUrl, label, uploaded, ownerTag) {
  const file = req.files?.[fieldName]?.[0];
  if (file) {
    const saved = await saveKycImage(file, ownerTag);
    uploaded.push(saved);
    return saved;
  }
  const existing = clean(existingUrl || '');
  const submitted = clean(req.body?.[fieldName] || '');
  if (submitted) {
    if (submitted === existing && isKycImageRef(existing)) return existing;
    if (ownsKycPath(submitted, ownerTag)) return submitted;
    throw fail(`Upload a valid ${label} image (PNG, JPG, or WebP)`);
  }
  if (isKycImageRef(existing)) return existing;
  throw fail(`Upload a valid ${label} image (PNG, JPG, or WebP)`);
}

export function validateKycFields(body) {
  const fullName = clean(body.fullName);
  if (fullName.length < 2 || fullName.length > 100) {
    throw fail('Full name is required (2–100 characters)');
  }
  const companyName = clean(body.companyName);
  if (companyName.length < 2 || companyName.length > 191) {
    throw fail('Company or shop name is required (2–191 characters)');
  }
  const address = clean(body.address);
  if (address.length < 5 || address.length > 1000) {
    throw fail('Complete address is required (5–1000 characters)');
  }
  return {
    fullName,
    aadharNumber: validateAadhar(body.aadharNumber),
    panNumber: validatePan(body.panNumber),
    companyName,
    gstNumber: validateGst(body.gstNumber || ''),
    phone: validatePhone(body.phone, true),
    address,
  };
}

export function validateKycDetails(body, aadharImage, panImage) {
  const fields = validateKycFields(body);
  if (!isKycImageRef(aadharImage)) {
    throw fail('Upload your Aadhar card image');
  }
  if (!isKycImageRef(panImage)) {
    throw fail('Upload your PAN card image');
  }
  return { ...fields, aadharImage, panImage };
}

export { removeKycImages as removeNewImages };
