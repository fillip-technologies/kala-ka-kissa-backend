// Gateway credentials are encrypted at rest and never returned to public/vendor APIs.
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
function key() {
  const secret = process.env.COMMERCE_SECRET_KEY || process.env.JWT_SECRET;
  if (!secret || secret.length < 32)
    throw new Error('Configure COMMERCE_SECRET_KEY before saving gateway credentials');
  return createHash('sha256')
    .update('commerce:' + secret)
    .digest();
}
export function encryptSecrets(value) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key(), iv);
  const encrypted = Buffer.concat([
    cipher.update(JSON.stringify(value), 'utf8'),
    cipher.final(),
  ]);
  return [
    iv.toString('base64'),
    cipher.getAuthTag().toString('base64'),
    encrypted.toString('base64'),
  ].join('.');
}
export function decryptSecrets(value) {
  const [iv, tag, data] = value.split('.').map((part) => Buffer.from(part, 'base64'));
  const cipher = createDecipheriv('aes-256-gcm', key(), iv);
  cipher.setAuthTag(tag);
  return JSON.parse(Buffer.concat([cipher.update(data), cipher.final()]).toString('utf8'));
}
