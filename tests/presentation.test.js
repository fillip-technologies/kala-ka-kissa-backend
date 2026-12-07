import test from 'node:test';
import assert from 'node:assert/strict';
import { cropData, galleryViews } from '../utils/presentation.js';
import fs from 'node:fs';
import { createHash } from 'node:crypto';
test('original crop/zoom metadata is retained and extreme zoom is bounded', () => {
  assert.deepEqual(cropData({ position: '20% 40%', origin: '60% 80%', zoom: 2.5 }), {
    position: '20% 40%',
    origin: '60% 80%',
    zoom: 2.5,
  });
  assert.equal(cropData({ zoom: 999 }).zoom, 6);
});
test('gallery preserves original room preview and rejects unsafe image URLs', () => {
  const views = galleryViews(
    {
      image_one: '/uploads/a.jpg',
      additional_information: {
        presentation: {
          views: [
            { label: 'Room', type: 'room' },
            { label: 'Detail', src: 'javascript:alert(1)', zoom: 2 },
          ],
        },
      },
    },
    true,
  );
  assert.equal(views[0].type, 'room');
  assert.equal(views[1].src, '/uploads/a.jpg');
  assert.equal(views[1].zoom, 2);
});
test('all imported original images match their saved source audit hashes', () => {
  const audit = JSON.parse(
    fs.readFileSync(
      new URL('../database/defaults/original-image-audit.json', import.meta.url),
      'utf8',
    ),
  );
  assert.equal(audit.assets.length, 13);
  assert.ok(audit.routes.includes('/paintings/:slug'));
  for (const image of audit.assets) {
    const bytes = fs.readFileSync(
      new URL('../public/original/' + image.name, import.meta.url),
    );
    assert.equal(createHash('sha256').update(bytes).digest('hex'), image.sha256);
  }
});
