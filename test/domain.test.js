'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const cron = require('node-cron');

const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'slackbot-domain-'));
process.env.DATA_DIR = directory;

const { addExpense, setOverride } = require('../src/budget');
const { isVagueInput } = require('../src/diet');
const { getReminderCrons } = require('../src/schedule');
const { startTrip, logSpend } = require('../src/trip');

test.after(() => fs.rmSync(directory, { recursive: true, force: true }));

test('budget rejects malformed amounts and persists valid sanitized expenses', () => {
  assert.equal(setOverride('trip', '10abc').ok, false);
  assert.equal(addExpense('Infinity', 'food').ok, false);
  assert.equal(addExpense('50.25', 'metro\n ticket').ok, true);

  const stored = JSON.parse(fs.readFileSync(path.join(directory, 'budget.json'), 'utf8'));
  assert.equal(stored.expenses[0].amount, 50.25);
  assert.equal(stored.expenses[0].description, 'metro ticket');
});

test('trip rejects malformed amounts and sanitizes persisted labels', () => {
  assert.equal(startTrip('6000oops', 'Test').ok, false);
  assert.equal(startTrip('6000', '  Test\nTrip  ').ok, true);
  assert.equal(logSpend('Infinity', 'bus').ok, false);
  assert.equal(logSpend('300', 'bus\n ticket').ok, true);

  const stored = JSON.parse(fs.readFileSync(path.join(directory, 'trip.json'), 'utf8'));
  assert.equal(stored.name, 'Test Trip');
  assert.equal(stored.expenses[0].description, 'bus ticket');
});

test('diet gating and schedule generation stay deterministic', () => {
  assert.equal(isVagueInput('I ate'), true);
  assert.equal(isVagueInput('2 roti and dal'), false);
  assert.equal(getReminderCrons().length, 26);
  assert.equal(getReminderCrons().every(({ cronExpr }) => cron.validate(cronExpr)), true);
});
