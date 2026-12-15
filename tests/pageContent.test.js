import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { websitePages } from '../config/pageRegistry.js';
import { defaultSections, mergeSections, pageDefinition } from '../utils/pageDefinitions.js';
import mediaModel from '../models/mediaModel.js';

test('every page in the sidebar resolves to existing content sections', () => {
  assert.equal(websitePages.length, 15); // incl. Collaborate
  for (const page of websitePages) {
    const definition = pageDefinition(page.key);
    assert.ok(definition.sectionKeys.length, page.key);
    for (const key of definition.sectionKeys)
      assert.ok(
        defaultSections.some((section) => section.key === key),
        key,
      );
  }
  assert.throws(
    () => pageDefinition('../../server.js'),
    (error) => error.status === 404,
  );
});
test('database sections override defaults while new page sections remain available', () => {
  const sections = mergeSections([
    { key: 'about-content', label: 'About', content: { edited: true } },
    { key: 'internal-original-catalog', content: { private: true } },
  ]);
  assert.equal(
    sections.find((section) => section.key === 'about-content').content.edited,
    true,
  );
  assert.ok(sections.find((section) => section.key === 'enquire-content'));
  assert.equal(
    sections.some((section) => section.key.startsWith('internal-')),
    false,
  );
});
test('all local default image paths point to actual project files', () => {
  function check(value) {
    if (typeof value === 'string' && /^\/admin-assets\/(defaults|original)\//.test(value))
      assert.ok(
        fs.existsSync(
          new URL('../public/' + value.replace('/admin-assets/', ''), import.meta.url),
        ),
        value,
      );
    else if (value && typeof value === 'object') Object.values(value).forEach(check);
  }
  defaultSections.forEach((section) => check(section.content));
});
test('media library includes public project images and excludes private sample paths', async () => {
  const images = await mediaModel().listImages();
  assert.ok(images.some((image) => image.name === 'about-home-bg.jpg'));
  assert.ok(images.some((image) => image.name === 'founder-image.jpeg'));
  for (const image of images) {
    assert.match(image.url, /^\/(admin-assets\/(defaults|original)|uploads)\//);
    assert.ok(!image.url.includes('private-uploads'));
  }
});
