'use strict';

const MAX_AMOUNT = 1_000_000;

function parseBoundedAmount(value, max = MAX_AMOUNT) {
  const text = String(value ?? '').trim();
  if (!/^\d{1,7}(?:\.\d{1,2})?$/.test(text)) return null;

  const amount = Number(text);
  if (!Number.isFinite(amount) || amount <= 0 || amount > max) return null;
  return amount;
}

function parseDurationMinutes(value, min = 1, max = 480) {
  const text = String(value ?? '').trim();
  if (!/^\d{1,3}$/.test(text)) return null;

  const minutes = Number(text);
  return Number.isInteger(minutes) && minutes >= min && minutes <= max
    ? minutes
    : null;
}

function normalizeLabel(value, { fallback = '', maxLength = 160 } = {}) {
  const normalized = String(value ?? '')
    .replace(/[\u0000-\u001f\u007f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return (normalized || fallback).slice(0, maxLength);
}

function validateNutritionResult(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('Nutrition provider returned an invalid response');
  }

  const limits = { calories: 10_000, protein: 1_000, carbs: 2_000, fat: 1_000 };
  const result = {};
  for (const [field, max] of Object.entries(limits)) {
    const number = Number(value[field]);
    if (!Number.isFinite(number) || number < 0 || number > max) {
      throw new Error('Nutrition provider returned an invalid response');
    }
    result[field] = Math.round(number * 10) / 10;
  }

  result.summary = normalizeLabel(value.summary, { fallback: 'Meal', maxLength: 160 });
  return result;
}

module.exports = {
  MAX_AMOUNT,
  normalizeLabel,
  parseBoundedAmount,
  parseDurationMinutes,
  validateNutritionResult,
};
