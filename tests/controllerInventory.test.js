import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { controllerGroups } from './test-plan.js';

test('every current controller has an assigned module test file and named behavioral tests', async () => {
  const current = (await fs.readdir(new URL('../controllers/', import.meta.url)))
    .filter((name) => name.endsWith('Controller.js'))
    .map((name) => name.slice(0, -3))
    .sort();
  const mapped = Object.values(controllerGroups).flat().sort();
  assert.deepEqual(
    mapped,
    current,
    'New controller? Add it to test-plan.js and write its behavioral tests.',
  );
  for (const [group, names] of Object.entries(controllerGroups)) {
    const source = await fs.readFile(
      new URL('./unit/' + group + '.test.js', import.meta.url),
      'utf8',
    );
    for (const name of names) {
      // Shared catalog/content test cases name controllers from their explicit model list.
      const stem = name.replace('Controller', '');
      assert.ok(
        source.includes(name + ':') || source.includes("'" + stem + "'"),
        'No named behavior test found for ' + name,
      );
    }
  }
});
