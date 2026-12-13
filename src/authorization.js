'use strict';

function extractSlackUserId(body = {}) {
  return body.user_id || body.user?.id || body.event?.user || null;
}

function createOwnerOnlyMiddleware(allowedUserId, logger = console) {
  if (!allowedUserId) {
    throw new Error('SLACK_ALLOWED_USER_ID is required');
  }

  return async ({ body = {}, ack, respond, next }) => {
    const userId = extractSlackUserId(body);
    if (!userId || userId === allowedUserId) {
      return next();
    }

    logger.warn('[auth] Blocked Slack interaction from a non-owner');
    if (typeof ack === 'function') await ack();
    if (typeof respond === 'function') {
      await respond({
        text: 'This personal bot is restricted to its configured owner.',
        response_type: 'ephemeral',
      });
    }
    return undefined;
  };
}

module.exports = { createOwnerOnlyMiddleware, extractSlackUserId };
