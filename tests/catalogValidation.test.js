import test from 'node:test';
import assert from 'node:assert/strict';
import * as check from '../utils/catalogValidation.js';

test('catalog inputs reject ambiguous types and invalid booleans', () => {
  assert.equal(check.text('  Clay  ', 'Material'), 'Clay');
  assert.equal(check.text(undefined, 'Note', true), '');
  assert.throws(
    () => check.text(['Clay'], 'Material'),
    (error) => error.status === 400,
  );
  assert.throws(
    () => check.boolean('true', 'status'),
    (error) => error.status === 400,
  );
  assert.equal(check.boolean('0', 'status'), false);
});

test('catalog stock and price accept database boundaries and reject overflow', () => {
  assert.equal(check.integer('2147483647', 'Stock'), 2147483647);
  assert.throws(() => check.integer('2147483648', 'Stock'));
  assert.throws(() => check.integer('-1', 'Stock'));
  assert.equal(check.price('999999.99', 'Price'), '999999.99');
  assert.throws(() => check.price('1000000', 'Price'));
  assert.throws(() => check.price('1.234', 'Price'));
});

test('catalog dates and IDs reject invalid calendar values and unsafe numbers', () => {
  assert.equal(check.date('2024-02-29', 'Date'), '2024-02-29');
  assert.throws(() => check.date('2026-02-29', 'Date'));
  assert.throws(() => check.recordId('0'));
  assert.throws(() => check.recordId('1.5'));
  assert.throws(() => check.youtube('not-a-video-id', 'Video'));
});

test('catalog optional JSON keeps its object/list contract', () => {
  assert.deepEqual(check.jsonObject('', 'Metadata'), {});
  assert.deepEqual(check.stringArray('', 'Achievements'), []);
  assert.deepEqual(check.stringArray('["Award"]', 'Achievements'), ['Award']);
  assert.throws(() => check.stringArray('[{"name":"Award"}]', 'Achievements'));
  assert.throws(() => check.jsonObject('[]', 'Metadata'));
  assert.throws(() => check.jsonObject('{broken', 'Metadata'));
});
