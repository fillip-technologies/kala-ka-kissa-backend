import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
const io = { readdir: async () => [], stat: async () => ({ size: 100 }) };
mock.module('node:fs/promises', { exports: { default: io } });
const { default: mediaModel } = await import('../../models/mediaModel.js');
test('mediaModel: absent image directory is empty, permission/disk errors are forwarded', async () => {
  io.readdir = async () => {
    throw Object.assign(new Error('Missing'), { code: 'ENOENT' });
  };
  assert.deepEqual(await mediaModel().listImages(), []);
  const denied = Object.assign(new Error('Permission denied'), { code: 'EACCES' });
  io.readdir = async () => {
    throw denied;
  };
  await assert.rejects(mediaModel().listImages(), (error) => error === denied);
});
test('mediaModel: nested public images are encoded; non-image and symlink entries excluded', async () => {
  const entry = (name, type) => ({
    name,
    isDirectory: () => type === 'dir',
    isFile: () => type === 'file',
  });
  io.readdir = async (folder) =>
    folder.endsWith('nested')
      ? [entry('work 1.jpg', 'file')]
      : folder.includes('original')
        ? [entry('nested', 'dir'), entry('script.js', 'file'), entry('secret.jpg', 'symlink')]
        : [];
  const result = await mediaModel().listImages();
  assert.equal(result.length, 1);
  assert.match(result[0].url, /work%201.jpg$/);
  assert.equal(result[0].bytes, 100);
});
