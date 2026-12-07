// Actual response mappers: verify public shapes and private-detail visibility.
import test from 'node:test';
import assert from 'node:assert/strict';
import { paging, sections } from '../../utils/adminView.js';
import {
  artistData,
  paintingData,
  craftData,
  storyData,
} from '../../utils/catalogPresentation.js';

test('paging clamps extreme/invalid values and uses a fixed page size', () => {
  for (const [input, expected] of [
    [undefined, 1],
    ['bad', 1],
    ['-9', 1],
    ['0', 1],
    ['2', 2],
    ['999999999', 100000],
  ]) {
    assert.deepEqual(paging({ query: { page: input } }), {
      page: expected,
      skip: (expected - 1) * 10,
      take: 10,
    });
  }
  assert.equal(sections.banners.model, 'banner');
  assert.equal(sections.crafts.model, 'craft');
});

test('artist mapper hides unapproved details and removes unsafe social/portfolio links', () => {
  assert.equal(artistData(null), null);
  const row = {
    id: 2,
    artist_name: 'Fixture Artist',
    district_name: 'Delhi',
    state_name: 'Delhi',
    work_type: 'craft',
    bio: 'Private bio',
    artist_quotes: 'Private quote',
    socials: { valid: 'https://artist.example', unsafe: 'javascript:alert(1)', number: 5 },
  };
  const hidden = artistData(row);
  assert.equal(hidden.bio, '');
  assert.equal(hidden.quote, '');
  assert.deepEqual(hidden.socials, {});
  assert.equal(hidden.portrait, '/admin-assets/defaults/painting.jpg');
  const visible = artistData({
    ...row,
    details_status: true,
    cover: '/cover.jpg',
    portfolio: [
      { src: '/work.jpg' },
      { src: 'https://artist.example/work.jpg' },
      { src: '//bad.test/image' },
      null,
    ],
  });
  assert.equal(visible.bio, 'Private bio');
  assert.equal(visible.portfolio.length, 2);
  assert.deepEqual(visible.socials, { valid: 'https://artist.example' });
  assert.equal(
    artistData({
      ...row,
      details_status: true,
      bio: '',
      artist_sub_quotes: 'Fallback',
      portrait: '/portrait.jpg',
    }).bio,
    'Fallback',
  );
});

test('painting mapper preserves product identity, prices and display fallbacks', () => {
  const row = {
    id: 1,
    product_name: 'Painting',
    art_category: { category_name: 'Art' },
    year: '2026',
    price: '4000.00',
    image_one: '/one.jpg',
    about: 'About',
    framming: 'framed',
  };
  const result = paintingData(row);
  assert.equal(result.id, 'p-1');
  assert.equal(result.price, 4000);
  assert.equal(result.year, 2026);
  assert.equal(result.artist.name, 'Independent artist');
  assert.equal(result.framed, true);
  assert.equal(result.story, 'About');
  assert.equal(
    paintingData({
      ...row,
      year: 'unknown',
      framming: 'no',
      additional_information: { story: 'Story', presentation: { ratio: '1 / 1' } },
    }).story,
    'Story',
  );
});

test('craft mapper handles artist-less maker, category keys and optional care lists', () => {
  const row = {
    id: 3,
    product_name: 'Craft',
    category: { category_name: 'Clay Pots' },
    made_by: 'Maker',
    made_in: 'India',
    price: '25.50',
  };
  const result = craftData(row);
  assert.equal(result.id, 'c-3');
  assert.equal(result.category, 'clay-pots');
  assert.equal(result.price, 25.5);
  assert.equal(result.maker.name, 'Maker');
  assert.deepEqual(result.care, []);
  const custom = craftData({
    ...row,
    artist: { id: 8 },
    additional_information: { categoryKey: 'custom', care: ['Dry clean'] },
  });
  assert.equal(custom.maker.id, '8');
  assert.equal(custom.category, 'custom');
  assert.deepEqual(custom.care, ['Dry clean']);
});

test('story mapper builds paragraphs/gallery or retains the supplied rich body', () => {
  const row = { id: 4, story: 'First\n\nSecond', story_title: 'Story', image_two: '/two.jpg' };
  const result = storyData(row);
  assert.equal(result.number, '04');
  assert.equal(result.body.length, 3);
  assert.equal(result.body[2].type, 'gallery');
  assert.equal(result.body[2].images[0].src, '/two.jpg');
  const body = [{ type: 'p', text: 'Saved' }];
  assert.deepEqual(storyData({ ...row, image_two: null, body }).body, body);
});

const { publicRow } = await import('../../utils/publicSiteData.js');
test('public content mapper strips admin fields and groups podcast guest details', () => {
  const row = {
    id: 9,
    title: 'Public',
    active: true,
    sortOrder: 1,
    createdAt: new Date(),
    guestName: 'Guest',
    guestDiscipline: 'Music',
  };
  const result = publicRow('podcasts', row);
  assert.equal(result.id, '9');
  assert.deepEqual(result.guest, { name: 'Guest', discipline: 'Music' });
  for (const key of ['active', 'sortOrder', 'createdAt', 'guestName', 'guestDiscipline'])
    assert.ok(!Object.hasOwn(result, key));
  assert.equal(row.active, true, 'mapper must not mutate database input');
  assert.equal(publicRow('events', row).endDate, null);
  assert.equal(publicRow('events', { ...row, endDate: '2026-12-05' }).endDate, '2026-12-05');
  assert.equal(publicRow('news', row).title, 'Public');
});
