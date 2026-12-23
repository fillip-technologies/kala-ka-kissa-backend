import test from 'node:test';
import assert from 'node:assert/strict';
import { createXlsx } from '../../utils/xlsx.js';

test('xlsx: values are stored as escaped text, never formulas, without characters XML forbids', () => {
  const file = createXlsx('Name: with/bad*chars and a very long tail', [{ label: 'Note', width: 20 }], [['=1+1'], ['A & B <c>\u0001'], [null]]);
  assert.equal(file.subarray(0, 4).toString('latin1'), 'PK\x03\x04');
  const text = file.toString('utf8');
  assert.match(text, /t="inlineStr"><is><t xml:space="preserve">=1\+1</);
  assert.ok(!text.includes('<f>'));
  assert.match(text, /A &amp; B &lt;c&gt;<\/t>/);
  const [, sheet] = text.match(/<sheet name="([^"]*)"/);
  assert.ok(sheet.length <= 31 && !/[:/*]/.test(sheet));
});
