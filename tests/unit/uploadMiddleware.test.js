// Unit-test our upload policy callbacks; multer's parser is exercised in HTTP flows.
import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
const configurations = [];
function multer(config) {
  configurations.push(config);
  return { fields: (fields) => ({ fields }), single: (single) => ({ single }) };
}
multer.memoryStorage = () => ({ kind: 'memory' });
multer.diskStorage = (config) => config;
mock.module('multer', { exports: { default: multer } });
mock.module('node:fs', { exports: { default: { mkdirSync: () => {} } } });
const { catalogUpload } = await import('../../middleware/catalogUpload.js');
const { default: productImages } = await import('../../middleware/productUpload.js');
const { siteUpload, imageUpload, coverUpload, sampleUpload } =
  await import('../../middleware/siteUpload.js');
const { publicFormLimit } = await import('../../middleware/publicFormLimit.js');
test('upload policy: bounded fields/files and named image/sample inputs', () => {
  assert.equal(configurations[0].limits.fileSize, 5 * 1024 * 1024);
  assert.equal(configurations[0].limits.files, 9);
  assert.ok(catalogUpload.fields.some((field) => field.name === "portrait"));
  assert.equal(catalogUpload.fields.filter((field) => field.name.startsWith("portfolio_")).length, 5);
  assert.equal(productImages.fields.length, 3);
  assert.equal(siteUpload.fields.length, 2);
  assert.equal(imageUpload.single, 'image');
  assert.equal(coverUpload.single, 'cover');
  assert.equal(sampleUpload.single, 'sample');
  assert.equal(typeof publicFormLimit, 'function');
  assert.equal(configurations[2].limits.fileSize, 8 * 1024 * 1024);
});
test('legacy product upload: UUID name in dedicated folder; only allowlisted MIME accepted', () => {
  const config = configurations[1];
  let destination, filename;
  config.storage.destination({}, {}, (error, value) => {
    assert.equal(error, null);
    destination = value;
  });
  assert.match(destination, /art_products/);
  for (const mimetype of ['image/jpeg', 'image/png', 'image/webp']) {
    config.storage.filename({}, { mimetype }, (error, value) => {
      assert.equal(error, null);
      filename = value;
    });
    assert.match(filename, /^[a-f0-9-]{36}\.(jpg|png|webp)$/);
    let accepted;
    config.fileFilter({}, { mimetype }, (error, value) => {
      assert.equal(error, null);
      accepted = value;
    });
    assert.equal(accepted, true);
  }
  let denied;
  config.fileFilter({}, { mimetype: 'image/svg+xml' }, (error) => {
    denied = error;
  });
  assert.equal(denied.status, 400);
});
