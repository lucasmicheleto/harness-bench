import test from 'node:test';
import assert from 'node:assert/strict';
import { isVowel, isEven, mustTurn, audit } from '../src/wason.js';

test('basic isVowel and isEven', () => {
  assert.equal(isVowel('A'), true);
  assert.equal(isVowel('b'), false);
  assert.equal(isEven(4), true);
  assert.equal(isEven(7), false);
});

test('card with a vowel must be turned over', () => {
  assert.equal(mustTurn({ id: 'A', visible: { type: 'letter', value: 'A' } }), true);
});

test('audit ignores card that does not need to be turned over', () => {
  assert.deepEqual(audit([{ id: 'D', visible: { type: 'letter', value: 'D' } }]), []);
});

test('audit with one card', () => {
  assert.deepEqual(audit([{ id: 'A', visible: { type: 'letter', value: 'A' } }]), ['A']);
});
