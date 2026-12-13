'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { readJson, writeJsonAtomic } = require('../src/storage');

test('atomic JSON storage writes complete data without temporary residue', (t) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'slackbot-storage-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const filePath = path.join(directory, 'state.json');

  writeJsonAtomic(filePath, { amount: 42 });

  assert.deepEqual(readJson(filePath), { amount: 42 });
  assert.deepEqual(fs.readdirSync(directory), ['state.json']);
  assert.equal(fs.statSync(filePath).mode & 0o777, 0o600);
});

test('corrupt JSON fails closed instead of being silently overwritten', (t) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'slackbot-storage-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const filePath = path.join(directory, 'state.json');
  fs.writeFileSync(filePath, '{broken');

  assert.throws(() => readJson(filePath), /Unable to read state.json safely/);
  assert.equal(fs.readFileSync(filePath, 'utf8'), '{broken');
});
