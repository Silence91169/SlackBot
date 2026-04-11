'use strict';

const fs   = require('fs');
const path = require('path');

const TRIP_FILE = path.join(__dirname, '..', 'data', 'trip.json');

function readTrip() {
  try {
    if (!fs.existsSync(TRIP_FILE)) return null;
    return JSON.parse(fs.readFileSync(TRIP_FILE, 'utf8'));
  } catch {
    return null;
  }
}

function writeTrip(data) {
  fs.mkdirSync(path.dirname(TRIP_FILE), { recursive: true });
  fs.writeFileSync(TRIP_FILE, JSON.stringify(data, null, 2));
}

function startTrip(totalStr, name) {
  const total = parseFloat(totalStr);
  if (isNaN(total) || total <= 0) {
    return { ok: false, message: '❌ Invalid amount. Usage: `/trip start 6000 Lansdowne`' };
  }

  const existing = readTrip();
  if (existing && existing.active) {
    return {
      ok: false,
      message: `❌ Trip to *${existing.name}* is already active. Use \`/trip end\` to close it first.`,
    };
  }

  const trip = {
    active:    true,
    name:      (name || 'Trip').trim(),
    total,
    expenses:  [],
    received:  [],
    startedAt: new Date().toISOString(),
  };
  writeTrip(trip);

  return {
    ok: true,
    message:
      `🗺️ *Trip started: ${trip.name}*\n` +
      `💰 Budget: *₹${total}*\n\n` +
      `• \`/trip spend [amount] [desc]\` — log an expense\n` +
      `• \`/trip received [amount] [from]\` — log money received\n` +
      `• \`/trip status\` — check balance\n` +
      `• \`/trip end\` — finish and see summary`,
  };
}

function logSpend(amountStr, description) {
  const trip = readTrip();
  if (!trip || !trip.active) {
    return { ok: false, message: '❌ No active trip. Start one with `/trip start [total] [name]`' };
  }

  const amount = parseFloat(amountStr);
  if (isNaN(amount) || amount <= 0) {
    return { ok: false, message: '❌ Invalid amount. Usage: `/trip spend 300 food`' };
  }

  trip.expenses.push({ amount, description: description.trim(), time: nowIST() });
  writeTrip(trip);

  const { spent, receivedTotal, remaining } = calcTotals(trip);
  const bar = buildBar(spent, trip.total);

  return {
    ok: true,
    message:
      `✅ *₹${amount}* spent — ${description.trim()}\n` +
      `${bar}\n` +
      `Spent: ₹${spent}  ·  Received: ₹${receivedTotal}  ·  *Remaining: ₹${remaining}*`,
  };
}

function logReceived(amountStr, from) {
  const trip = readTrip();
  if (!trip || !trip.active) {
    return { ok: false, message: '❌ No active trip. Start one with `/trip start [total] [name]`' };
  }

  const amount = parseFloat(amountStr);
  if (isNaN(amount) || amount <= 0) {
    return { ok: false, message: '❌ Invalid amount. Usage: `/trip received 150 Rahul`' };
  }

  const sender = (from || 'unknown').trim();
  trip.received.push({ amount, from: sender, time: nowIST() });
  writeTrip(trip);

  const { spent, receivedTotal, remaining } = calcTotals(trip);

  return {
    ok: true,
    message:
      `💸 *₹${amount}* received from *${sender}*\n` +
      `Spent: ₹${spent}  ·  Received: ₹${receivedTotal}  ·  *Remaining: ₹${remaining}*`,
  };
}

function getTripStatus() {
  const trip = readTrip();
  if (!trip) {
    return '❌ No trip data found. Start one with `/trip start [total] [name]`';
  }
  return formatStatus(trip, false);
}

function endTrip() {
  const trip = readTrip();
  if (!trip || !trip.active) {
    return { ok: false, message: '❌ No active trip to end.' };
  }

  trip.active   = false;
  trip.endedAt  = new Date().toISOString();
  writeTrip(trip);

  return { ok: true, message: formatStatus(trip, true) };
}

// ── Formatting ────────────────────────────────────────────────────────────────

function formatStatus(trip, isFinal) {
  const { spent, receivedTotal, netSpend, remaining } = calcTotals(trip);
  const pct    = Math.min(100, Math.round((spent / trip.total) * 100));
  const bar    = buildBar(spent, trip.total);
  const status = trip.active ? '_(active)_' : '_(ended)_';

  const header = isFinal
    ? `*🏁 Trip Complete: ${trip.name}*`
    : `*🗺️ ${trip.name}* ${status}`;

  const expenseLines = trip.expenses.length
    ? trip.expenses.map((e, i) => `  ${i + 1}. ${e.time}  ₹${e.amount}  ${e.description}`).join('\n')
    : '  _No expenses yet_';

  const receivedLines = trip.received.length
    ? trip.received.map((r, i) => `  ${i + 1}. ${r.time}  ₹${r.amount}  from ${r.from}`).join('\n')
    : '  _None_';

  return (
    `${header}\n` +
    `${'─'.repeat(38)}\n` +
    `💰 Budget:     *₹${trip.total}*\n` +
    `🛒 Spent:      *₹${spent}*\n` +
    `💸 Received:   *₹${receivedTotal}*\n` +
    `🧾 Net spend:  *₹${netSpend}*\n` +
    `✅ Remaining:  *₹${remaining}*\n` +
    `${bar} ${pct}%\n\n` +
    `*Expenses (${trip.expenses.length})*\n${expenseLines}\n\n` +
    `*Money Received (${trip.received.length})*\n${receivedLines}`
  );
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function calcTotals(trip) {
  const spent         = trip.expenses.reduce((s, e) => s + e.amount, 0);
  const receivedTotal = trip.received.reduce((s, r) => s + r.amount, 0);
  return {
    spent,
    receivedTotal,
    netSpend:  spent - receivedTotal,
    remaining: trip.total - spent + receivedTotal,
  };
}

function buildBar(value, max, width = 20) {
  const filled = Math.round(Math.min(value / max, 1) * width);
  const ratio  = filled / width;
  const block  = ratio > 0.85 ? '🟥' : ratio > 0.6 ? '🟨' : '🟩';
  return `[${block.repeat(filled)}${'░'.repeat(Math.max(0, width - filled))}]`;
}

function nowIST() {
  return new Date().toLocaleString('en-IN', {
    timeZone:  'Asia/Kolkata',
    day:       '2-digit',
    month:     'short',
    hour:      '2-digit',
    minute:    '2-digit',
  });
}

module.exports = { startTrip, logSpend, logReceived, getTripStatus, endTrip };
