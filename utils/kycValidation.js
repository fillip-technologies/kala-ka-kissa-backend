import { saveImage } from './images.js';
import { removeNewImages } from './formImages.js';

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

export function isUploadPath(value) {
  return typeof value === 'string' && /^\/uploads\/[\w-]+\.(png|jpg|webp)$/i.test(value.trim());
}

export async function resolveKycUpload(req, fieldName, fallbackUrl, label, uploaded) {
  const file = req.files?.[fieldName]?.[0];
  if (file) {
    const saved = await saveImage(file);
    uploaded.push(saved);
    return saved;
  }
  const urlVal = clean(req.body?.[fieldName] || fallbackUrl || '');
  if (!isUploadPath(urlVal)) {
    throw fail(`Upload a valid ${label} image (PNG, JPG, or WebP)`);
  }
  return urlVal;
}

export function validateKycDetails(body, aadharImage, panImage) {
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
  if (!isUploadPath(aadharImage)) {
    throw fail('Upload your Aadhar card image');
  }
  if (!isUploadPath(panImage)) {
    throw fail('Upload your PAN card image');
  }
  return {
    fullName,
    aadharNumber: validateAadhar(body.aadharNumber),
    panNumber: validatePan(body.panNumber),
    companyName,
    gstNumber: validateGst(body.gstNumber || ''),
    phone: validatePhone(body.phone, true),
    address,
    aadharImage,
    panImage,
  };
}

export { removeNewImages };
