'use strict';

require('dotenv').config();

const { App } = require('@slack/bolt');
const { registerCrons }  = require('./src/reminders');
const { logMeal, isVagueInput, DIET_FORMAT_HINT } = require('./src/diet');
const { addExpense, getBudgetStatus, setOverride } = require('./src/budget');
const { startFocus, stopFocus }       = require('./src/focus');
const { startTrip, logSpend, logReceived, getTripStatus, endTrip } = require('./src/trip');
const { createOwnerOnlyMiddleware } = require('./src/authorization');
const { normalizeLabel, parseDurationMinutes } = require('./src/validation');

// ── Validate required env vars ────────────────────────────────────────────────
const REQUIRED_ENV = [
  'SLACK_BOT_TOKEN',
  'SLACK_APP_TOKEN',
  'SLACK_CHANNEL_ID',
  'SLACK_ALLOWED_USER_ID',
];
for (const key of REQUIRED_ENV) {
  if (!process.env[key]) {
    console.error(`[startup] Missing required environment variable: ${key}`);
    process.exit(1);
  }
}

// ── Bolt app ──────────────────────────────────────────────────────────────────
const app = new App({
  token:       process.env.SLACK_BOT_TOKEN,
  appToken:    process.env.SLACK_APP_TOKEN,
  socketMode:  true,
  logLevel:    'warn',
});

const CHANNEL_ID = process.env.SLACK_CHANNEL_ID;
app.use(createOwnerOnlyMiddleware(process.env.SLACK_ALLOWED_USER_ID));

// Helper: post to the main channel
async function post(text) {
  return app.client.chat.postMessage({ channel: CHANNEL_ID, text });
}

// ── /focus ────────────────────────────────────────────────────────────────────
app.command('/focus', async ({ command, ack, respond }) => {
  await ack();
  const arg = (command.text || '').trim().toLowerCase();

  if (arg === 'stop' || arg === 'cancel') {
    const result = stopFocus(command.user_id);
    return respond({ text: result.message, response_type: 'ephemeral' });
  }

  const minutes = parseDurationMinutes(arg);
  if (minutes === null) {
    return respond({
      text: '❌ Usage: `/focus [minutes]` (1–480) or `/focus stop`\nExample: `/focus 90`',
      response_type: 'ephemeral',
    });
  }

  const result = startFocus(command.user_id, command.channel_id, minutes, async (channel, text) => {
    await app.client.chat.postMessage({ channel, text });
  });

  return respond({ text: result.message, response_type: 'ephemeral' });
});

// ── /budget ───────────────────────────────────────────────────────────────────
app.command('/budget', async ({ command, ack, respond }) => {
  await ack();
  const parts = (command.text || '').trim().split(/\s+/);
  const sub   = (parts[0] || '').toLowerCase();

  if (sub === 'status' || sub === '') {
    const status = getBudgetStatus();
    return respond({ text: status, response_type: 'ephemeral' });
  }

  if (sub === 'set') {
    const category = parts[1];
    const amount   = parts[2];
    if (!category || !amount) {
      return respond({
        text: '❌ Usage: `/budget set [category] [amount]`\nExamples:\n• `/budget set trip 4000`\n• `/budget set personal 1200`\n• `/budget set savings 3000`',
        response_type: 'ephemeral',
      });
    }
    const result = setOverride(category, amount);
    return respond({ text: result.message, response_type: 'ephemeral' });
  }

  if (sub === 'add') {
    const amount      = parts[1];
    const description = parts.slice(2).join(' ') || 'misc';
    if (!amount) {
      return respond({
        text: '❌ Usage: `/budget add [amount] [description]`\nExample: `/budget add 150 maggi lunch`',
        response_type: 'ephemeral',
      });
    }
    const result = addExpense(amount, description);
    return respond({ text: result.message, response_type: 'ephemeral' });
  }

  return respond({
    text: '❌ Unknown subcommand. Try:\n• `/budget add 500 food`\n• `/budget set trip 4000`\n• `/budget status`',
    response_type: 'ephemeral',
  });
});

// ── /trip ─────────────────────────────────────────────────────────────────────
app.command('/trip', async ({ command, ack, respond }) => {
  await ack();
  const parts = (command.text || '').trim().split(/\s+/);
  const sub   = (parts[0] || '').toLowerCase();

  if (sub === 'start') {
    const total = parts[1];
    const name  = parts.slice(2).join(' ');
    if (!total) {
      return respond({
        text: '❌ Usage: `/trip start [total] [name]`\nExample: `/trip start 6000 Lansdowne`',
        response_type: 'ephemeral',
      });
    }
    const result = startTrip(total, name);
    return respond({ text: result.message, response_type: 'in_channel' });
  }

  if (sub === 'spend') {
    const amount = parts[1];
    const desc   = parts.slice(2).join(' ') || 'expense';
    if (!amount) {
      return respond({
        text: '❌ Usage: `/trip spend [amount] [description]`\nExample: `/trip spend 300 food`',
        response_type: 'ephemeral',
      });
    }
    const result = logSpend(amount, desc);
    return respond({ text: result.message, response_type: 'in_channel' });
  }

  if (sub === 'received') {
    const amount = parts[1];
    const from   = parts.slice(2).join(' ') || 'unknown';
    if (!amount) {
      return respond({
        text: '❌ Usage: `/trip received [amount] [from]`\nExample: `/trip received 150 Rahul`',
        response_type: 'ephemeral',
      });
    }
    const result = logReceived(amount, from);
    return respond({ text: result.message, response_type: 'in_channel' });
  }

  if (sub === 'status' || sub === '') {
    return respond({ text: getTripStatus(), response_type: 'ephemeral' });
  }

  if (sub === 'end') {
    const result = endTrip();
    return respond({ text: result.message, response_type: 'in_channel' });
  }

  return respond({
    text:
      '❌ Unknown subcommand. Available:\n' +
      '• `/trip start [total] [name]`\n' +
      '• `/trip spend [amount] [desc]`\n' +
      '• `/trip received [amount] [from]`\n' +
      '• `/trip status`\n' +
      '• `/trip end`',
    response_type: 'ephemeral',
  });
});

// ── Diet tracking via DM ──────────────────────────────────────────────────────
// Messages sent directly to the bot (DM) that aren't slash commands → diet log
app.message(async ({ message, say, client }) => {
  // Ignore bot messages, thread replies (optional), subtypes
  if (message.subtype || message.bot_id) return;

  // Diet logging is deliberately DM-only to minimize channel scopes and avoid
  // treating other members' messages as personal health data.
  if (message.channel_type !== 'im') return;

  const foodText = normalizeLabel(message.text, { maxLength: 500 });

  if (!foodText || isVagueInput(foodText)) {
    return say(DIET_FORMAT_HINT);
  }

  if (!process.env.GROQ_API_KEY) {
    return say('❌ GROQ_API_KEY not configured. Cannot estimate nutrition.');
  }

  // Show typing indicator
  try {
    await client.reactions.add({ channel: message.channel, timestamp: message.ts, name: 'hourglass_flowing_sand' });
  } catch {}

  try {
    const { reply } = await logMeal(foodText);
    await say(reply);
  } catch (err) {
    console.error('[diet] Error:', err.message);
    await say('❌ Could not estimate that meal. Please try a more specific description.');
  } finally {
    try {
      await client.reactions.remove({ channel: message.channel, timestamp: message.ts, name: 'hourglass_flowing_sand' });
    } catch {}
  }
});

// ── App mention fallback ──────────────────────────────────────────────────────
app.event('app_mention', async ({ event, say }) => {
  const text = (event.text || '').toLowerCase();

  if (text.includes('help')) {
    return say(
      `*📋 Available commands:*\n` +
      `• \`/focus [minutes]\` — start a focus timer\n` +
      `• \`/focus stop\` — cancel focus timer\n` +
      `• \`/budget add [amount] [desc]\` — log a monthly expense\n` +
      `• \`/budget status\` — monthly spend summary\n` +
      `• \`/trip start [total] [name]\` — start a trip budget\n` +
      `• \`/trip spend [amount] [desc]\` — log trip expense\n` +
      `• \`/trip received [amount] [from]\` — log money received\n` +
      `• \`/trip status\` / \`/trip end\` — trip summary\n` +
      `• DM me what you ate to log diet (e.g. _2 roti, 1 bowl dal_)`
    );
  }

  await say(`_I'm listening. DM me food to track diet, or use \`/focus\` and \`/budget\` commands. Say \`@bot help\` for all commands._`);
});

// ── Error handler ─────────────────────────────────────────────────────────────
app.error(async (error) => {
  console.error('[bolt] Unhandled error:', error.message);
});

// ── Start ─────────────────────────────────────────────────────────────────────
async function start() {
  await app.start();
  console.log('[bot] Connected to Slack via Socket Mode ⚡');

  registerCrons(app, CHANNEL_ID);
  console.log('[bot] Cron jobs registered');

  // Announce startup in channel (optional, comment out if noisy)
  try {
    await post(`🤖 *Bot online* — schedule reminders, diet tracking, budget, and focus timer ready.`);
  } catch {}
}

start().catch((error) => {
  console.error('[startup] Bot failed to start:', error.message);
  process.exitCode = 1;
});
