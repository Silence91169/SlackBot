'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  normalizeLabel,
  parseBoundedAmount,
  parseDurationMinutes,
  validateNutritionResult,
} = require('../src/validation');

test('amount parsing rejects partial, infinite, negative, and oversized values', () => {
  assert.equal(parseBoundedAmount('10abc'), null);
  assert.equal(parseBoundedAmount('Infinity'), null);
  assert.equal(parseBoundedAmount('-1'), null);
  assert.equal(parseBoundedAmount('1000001'), null);
  assert.equal(parseBoundedAmount('150.25'), 150.25);
});

test('duration parsing requires a complete bounded integer', () => {
  assert.equal(parseDurationMinutes('30abc'), null);
  assert.equal(parseDurationMinutes('0'), null);
  assert.equal(parseDurationMinutes('481'), null);
  assert.equal(parseDurationMinutes('90'), 90);
});

test('labels remove controls and enforce their storage bound', () => {
  assert.equal(normalizeLabel('  bus\n\tticket  '), 'bus ticket');
  assert.equal(normalizeLabel('abcdef', { maxLength: 3 }), 'abc');
});

test('nutrition validation accepts bounded numbers and cleans summaries', () => {
  assert.deepEqual(
    validateNutritionResult({
      calories: 500,
      protein: 30.24,
      carbs: 70,
      fat: 12,
      summary: 'rice\n bowl',
    }),
    { calories: 500, protein: 30.2, carbs: 70, fat: 12, summary: 'rice bowl' }
  );
});

test('nutrition validation rejects non-finite and implausible provider output', () => {
  assert.throws(() => validateNutritionResult({
    calories: Infinity,
    protein: 30,
    carbs: 70,
    fat: 12,
  }), /invalid response/);
  assert.throws(() => validateNutritionResult({
    calories: 500,
    protein: -1,
    carbs: 70,
    fat: 12,
  }), /invalid response/);
});
