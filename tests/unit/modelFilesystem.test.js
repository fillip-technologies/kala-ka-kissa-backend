import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
const io = { readdir: async () => [], stat: async () => ({ size: 100 }) };
mock.module('node:fs/promises', { exports: { default: io } });
const db = {};
mock.module(new URL('../../config/db.js', import.meta.url), { exports: { db } });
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
test('mediaModel: delete refuses paths, built-in files and images still in use', async () => {
  io.unlink = mock.fn(async () => {});
  db.$queryRaw = async () => [{ tableName: 'NewsArticle', columnName: 'cover' }, { tableName: 'NewsArticle', columnName: 'body' }];
  db.$queryRawUnsafe = mock.fn(async () => [{ found: 1 }]);
  for (const name of ['../server.jpg', 'a/b.jpg', '..\\x.png', 'notes.txt', '.jpg'])
    await assert.rejects(mediaModel().deleteImage(name), { status: 422 });
  await assert.rejects(mediaModel().deleteImage('used.jpg'), { status: 409, message: /Art news/ });
  assert.equal(io.unlink.mock.callCount(), 0);
  assert.deepEqual(db.$queryRawUnsafe.mock.calls[0].arguments.slice(1), ['used.jpg', 'used.jpg']);
  db.$queryRawUnsafe = async () => [];
  await mediaModel().deleteImage('free.jpg');
  assert.match(io.unlink.mock.calls[0].arguments[0], /uploads[\\/]free\.jpg$/);
  db.$queryRawUnsafe = async () => { throw new Error('Database down'); };
  await assert.rejects(mediaModel().deleteImage('free.jpg'), /Database down/);
  assert.equal(io.unlink.mock.callCount(), 1);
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
