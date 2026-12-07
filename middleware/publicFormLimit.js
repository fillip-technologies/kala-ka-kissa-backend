import rateLimit from 'express-rate-limit';
export const publicFormLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: {
    message: 'Too many submissions. Please try again later.'
  }
});
