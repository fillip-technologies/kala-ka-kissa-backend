// Public signup/login field validation; controllers handle successful requests.
import { body, validationResult } from 'express-validator';
export const signupRules = [body('name').isString().trim().isLength({
  min: 2,
  max: 100
}), body('email').isEmail().isLength({
  max: 191
}).normalizeEmail({
  gmail_remove_dots: false,
  gmail_remove_subaddress: false
}), body('password').isString().isLength({
  min: 8,
  max: 72
}).matches(/\d/).custom(value => Buffer.byteLength(value) <= 72), body('role').isIn(['buyer', 'artist', 'organiser']), body('agree').equals('true')];

// Login needs a valid email and password.
export const loginRules = [body('email').isEmail().normalizeEmail({
  gmail_remove_dots: false,
  gmail_remove_subaddress: false
}), body('password').isString().isLength({
  min: 1,
  max: 72
}).custom(value => Buffer.byteLength(value) <= 72)];

// Return validation errors or let Express run the next middleware.
export function validate(req, res, next) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    const errorList = errors.array();
    return res.status(422).json({
      message: 'Invalid ' + errorList[0].path,
      errors: errorList.map(({
        path,
        msg
      }) => ({
        path,
        msg
      }))
    });
  }
  next();
}
