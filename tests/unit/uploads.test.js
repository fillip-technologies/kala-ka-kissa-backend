import test, { mock, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
const io = {
  mkdir: mock.fn(async () => {}),
  writeFile: mock.fn(async () => {}),
  unlink: mock.fn(async () => {}),
};
mock.module('node:fs/promises', { exports: { default: io } });
const { saveImage } = await import('../../utils/images.js');
const { imageInput, removeNewImages } = await import('../../utils/formImages.js');
const { savePrivateSample, removePrivateSample, privateSamplePath } =
  await import('../../utils/privateSamples.js');
beforeEach(() => {
  for (const fn of Object.values(io)) fn.mock.resetCalls();
});
const files = {
  jpg: Buffer.from([255, 216, 255, 0]),
  png: Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
  webp: Buffer.from('RIFF0000WEBP'),
};
for (const [ext, buffer] of Object.entries(files))
  test(
    'uploads: ' +
      ext +
      ' actual signature decides generated name, extension/filename cannot override',
    async () => {
      const url = await saveImage({ buffer, originalname: '../../attack.exe' });
      assert.match(url, new RegExp('^/uploads/[a-f0-9-]{36}\\.' + ext + '$'));
      assert.equal(io.writeFile.mock.calls[0].arguments[2].flag, 'wx');
    },
  );
test('uploads: SVG/script/text disguised as JPG rejected without write', async () => {
  for (const source of ['<svg onload="evil()"/>', 'MZ executable', 'hello'])
    await assert.rejects(
      saveImage({ buffer: Buffer.from(source), originalname: 'image.jpg' }),
      { status: 400 },
    );
  assert.equal(io.writeFile.mock.callCount(), 0);
});
test('uploads: staged image selected only from named field; retained and optional image branches', async () => {
  const uploaded = [];
  const saved = await imageInput(
    { files: { cover: [{ buffer: files.png }] } },
    'cover',
    null,
    'Cover',
    uploaded,
  );
  assert.equal(uploaded[0], saved);
  assert.equal(
    await imageInput({}, 'cover', { cover: '/old.jpg' }, 'Cover', uploaded),
    '/old.jpg',
  );
  assert.equal(await imageInput({}, 'cover', null, 'Cover', uploaded, false), null);
  await assert.rejects(imageInput({}, 'cover', null, 'Cover', uploaded, true, 422), {
    status: 422,
  });
  await removeNewImages(uploaded);
  assert.equal(io.unlink.mock.callCount(), 1);
});
for (const [ext, buffer] of Object.entries({
  ...files,
  pdf: Buffer.from('%PDF-1.7'),
  wav: Buffer.from('RIFF0000WAVE'),
  mp3: Buffer.from('ID3test'),
}))
  test('private sample: ' + ext + ' writes only UUID file in private folder', async () => {
    const name = await savePrivateSample({ buffer });
    assert.match(name, new RegExp('^[a-f0-9-]{36}\\.' + ext + '$'));
    assert.match(String(io.writeFile.mock.calls[0].arguments[0]), /private-uploads/);
    await removePrivateSample(name);
    assert.equal(io.unlink.mock.callCount(), 1);
  });
test('private samples: malicious signatures rejected, path traversal normalized, cleanup failure ignored', async () => {
  await assert.rejects(savePrivateSample({ buffer: Buffer.from('malicious') }), {
    status: 422,
  });
  assert.ok(!privateSamplePath('../../secret').includes('..'));
  await removePrivateSample('');
  io.unlink.mock.mockImplementationOnce(async () => {
    throw new Error('Already removed');
  });
  await removePrivateSample('fixture.jpg');
  io.writeFile.mock.mockImplementationOnce(async () => {
    throw new Error('Disk full');
  });
  await assert.rejects(saveImage({ buffer: files.png }), /Disk full/);
});

test('image cleanup tolerates an already missing newly uploaded file', async () => {
  io.unlink.mock.mockImplementationOnce(async () => {
    throw new Error('ENOENT');
  });
  await removeNewImages(['/uploads/fixture.png']);
  assert.equal(io.unlink.mock.callCount(), 1);
});
