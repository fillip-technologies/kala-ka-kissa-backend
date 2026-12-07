import test from 'node:test';
import assert from 'node:assert/strict';
import { signupRules, loginRules, validate } from '../../middleware/publicAuthValidation.js';
async function check(rules, body) {
  const req = { body };
  for (const rule of rules) await rule.run(req);
  let result = { allowed: false };
  validate(
    req,
    {
      status: (status) => ({
        json: (value) => {
          result = { status, ...value };
        },
      }),
    },
    () => {
      result = { allowed: true };
    },
  );
  return result;
}
const valid = {
  name: 'Buyer',
  email: 'buyer@example.test',
  password: 'Password123!',
  role: 'buyer',
  agree: true,
};
for (const body of [
  { ...valid, role: 'superadmin' },
  { ...valid, name: 'x' },
  { ...valid, email: 'bad' },
  { ...valid, password: 'short' },
  { ...valid, password: 'lettersOnly' },
  { ...valid, password: 'a'.repeat(73) + '1' },
  { ...valid, password: 'न'.repeat(25) + '1' },
  { ...valid, agree: false },
  { ...valid, password: { value: 'injection' } },
  { ...valid, email: ['a', 'b'] },
])
  test(
    'signup middleware rejects invalid/privilege/UTF8 payload ' +
      JSON.stringify(body).slice(0, 150),
    async () => {
      const result = await check(signupRules, body);
      assert.equal(result.status, 422);
      assert.ok(result.errors.length);
    },
  );
test('signup/login middleware accepts valid roles, normalizes email and enforces boundaries', async () => {
  for (const role of ['buyer', 'artist', 'organiser'])
    assert.equal((await check(signupRules, { ...valid, role })).allowed, true);
  const body = { email: 'Buyer@EXAMPLE.TEST', password: 'Password123!' };
  assert.equal((await check(loginRules, body)).allowed, true);
  assert.equal(body.email, 'buyer@example.test');
  for (const password of ['', {}, 'x'.repeat(73), 'न'.repeat(25)])
    assert.equal((await check(loginRules, { ...body, password })).status, 422);
});
