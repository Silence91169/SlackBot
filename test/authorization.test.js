'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  createOwnerOnlyMiddleware,
  extractSlackUserId,
} = require('../src/authorization');

test('extractSlackUserId supports commands, actions, and events', () => {
  assert.equal(extractSlackUserId({ user_id: 'U1' }), 'U1');
  assert.equal(extractSlackUserId({ user: { id: 'U2' } }), 'U2');
  assert.equal(extractSlackUserId({ event: { user: 'U3' } }), 'U3');
});

test('owner-only middleware allows the configured owner', async () => {
  let continued = false;
  const middleware = createOwnerOnlyMiddleware('U-OWNER');

  await middleware({
    body: { user_id: 'U-OWNER' },
    next: async () => { continued = true; },
  });

  assert.equal(continued, true);
});

test('owner-only middleware allows userless Slack lifecycle payloads', async () => {
  let continued = false;
  const middleware = createOwnerOnlyMiddleware('U-OWNER');

  await middleware({ body: { type: 'hello' }, next: async () => { continued = true; } });

  assert.equal(continued, true);
});

test('owner-only middleware acknowledges and rejects another user', async () => {
  const calls = [];
  const middleware = createOwnerOnlyMiddleware('U-OWNER', { warn: () => {} });

  await middleware({
    body: { user_id: 'U-OTHER' },
    ack: async () => calls.push('ack'),
    respond: async (message) => calls.push(message),
    next: async () => calls.push('next'),
  });

  assert.equal(calls[0], 'ack');
  assert.equal(calls[1].response_type, 'ephemeral');
  assert.equal(calls.includes('next'), false);
});

test('owner-only middleware fails closed when no owner is configured', () => {
  assert.throws(() => createOwnerOnlyMiddleware(''), /SLACK_ALLOWED_USER_ID/);
});
