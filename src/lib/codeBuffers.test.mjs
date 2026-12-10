import test from 'node:test';
import assert from 'node:assert/strict';
import { freshCodeBuffers, starterCode } from './uiMaps.js';

test('freshCodeBuffers gives every language a starter', () => {
  const buffers = freshCodeBuffers();
  assert.deepEqual(Object.keys(buffers).sort(), Object.keys(starterCode).sort());
  for (const key of Object.keys(starterCode)) assert.equal(buffers[key], starterCode[key]);
});

test('every call returns its own copy, so one problem cannot leak into the next', () => {
  const first = freshCodeBuffers();
  first.cpp = 'int main() {}';
  assert.equal(freshCodeBuffers().cpp, starterCode.cpp);
  assert.ok(!starterCode.cpp.includes('int main() {}'));
});
