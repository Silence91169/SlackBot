'use strict';

const fs   = require('fs');
const path = require('path');

const BUDGET_FILE = path.join(__dirname, '..', 'data', 'budget.json');

const MONTHLY_BUDGET  = 7000; // ₹ total
const CLAUDE_PRO_COST = 1700; // fixed, cannot be overridden

// Overridable category defaults
const OVERRIDABLE_DEFAULTS = {
  trip:     { label: 'Trip',     amount: 2000 },
  personal: { label: 'Personal', amount:  800 },
  savings:  { label: 'Savings',  amount: 2500 },
};

// Expense-tracking sub-categories (for /budget add)
const EXPENSE_CATEGORY_LIMITS = {
  food:      1200,
  transport:  500,
  shopping:   400,
  misc:       400,
};

// ── Storage ───────────────────────────────────────────────────────────────────

function currentMonth() {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }).slice(0, 7); // YYYY-MM
}

function readBudget() {
  try {
    if (!fs.existsSync(BUDGET_FILE)) return null;
    return JSON.parse(fs.readFileSync(BUDGET_FILE, 'utf8'));
  } catch {
    return null;
  }
}

function writeBudget(data) {
  fs.mkdirSync(path.dirname(BUDGET_FILE), { recursive: true });
  fs.writeFileSync(BUDGET_FILE, JSON.stringify(data, null, 2));
}

function getOrCreateMonthlyBudget() {
  const data  = readBudget();
  const month = currentMonth();
  if (!data || data.month !== month) {
    const fresh = { month, expenses: [], overrides: {} };
    writeBudget(fresh);
    return fresh;
  }
  // Migrate: ensure overrides key exists on old data
  if (!data.overrides) {
    data.overrides = {};
    writeBudget(data);
  }
  return data;
}

// ── Helpers ───────────────────────────────────────────────────────────────────

// Returns effective allocation amounts for all 4 categories
function getEffectiveAllocations(overrides) {
  const result = { 'Claude Pro': CLAUDE_PRO_COST };
  for (const [key, def] of Object.entries(OVERRIDABLE_DEFAULTS)) {
    result[key] = key in overrides ? overrides[key] : def.amount;
  }
  return result;
}

function normalizeCategoryForSet(raw) {
  const lower = raw.toLowerCase().trim();
  if (['trip', 'travel', 'vacation'].includes(lower))                     return 'trip';
  if (['personal', 'misc personal'].includes(lower))                      return 'personal';
  if (['savings', 'saving', 'save'].includes(lower))                      return 'savings';
  if (['claude', 'claude pro', 'claude-pro', 'anthropic'].includes(lower)) return 'claude-pro';
  return null;
}

function normalizeExpenseCategory(raw) {
  const lower = raw.toLowerCase().trim();
  if (['food', 'eat', 'lunch', 'dinner', 'breakfast', 'snack'].some(k => lower.includes(k))) return 'food';
  if (['transport', 'bus', 'metro', 'cab', 'auto', 'travel'].some(k => lower.includes(k)))   return 'transport';
  if (['shop', 'buy', 'cloth', 'amazon', 'flipkart'].some(k => lower.includes(k)))            return 'shopping';
  return 'misc';
}

function formatMonthLabel(yyyyMM) {
  const [year, mon] = yyyyMM.split('-').map(Number);
  return new Date(year, mon - 1, 1).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
}

// ── Commands ──────────────────────────────────────────────────────────────────

function setOverride(categoryRaw, amountStr) {
  const cat = normalizeCategoryForSet(categoryRaw);

  if (!cat) {
    return {
      ok: false,
      message:
        `❌ Unknown category \`${categoryRaw}\`.\n` +
        `Overridable categories: \`trip\`, \`personal\`, \`savings\`\n` +
        `_Claude Pro (₹${CLAUDE_PRO_COST}) is fixed and cannot be changed._`,
    };
  }

  if (cat === 'claude-pro') {
    return {
      ok: false,
      message: `❌ *Claude Pro* is fixed at ₹${CLAUDE_PRO_COST} and cannot be overridden.`,
    };
  }

  const amount = parseFloat(amountStr);
  if (isNaN(amount) || amount <= 0) {
    return { ok: false, message: '❌ Invalid amount. Example: `/budget set trip 4000`' };
  }

  const data = getOrCreateMonthlyBudget();
  const prev = data.overrides[cat] ?? OVERRIDABLE_DEFAULTS[cat].amount;
  data.overrides[cat] = amount;
  writeBudget(data);

  const label      = OVERRIDABLE_DEFAULTS[cat].label;
  const monthLabel = formatMonthLabel(data.month);
  const diff       = amount - prev;
  const diffStr    = diff === 0 ? '' : diff > 0 ? ` _(+₹${diff} from ₹${prev})_` : ` _(-₹${Math.abs(diff)} from ₹${prev})_`;

  return {
    ok: true,
    message: `✅ *${label}* budget updated to *₹${amount}* for ${monthLabel}${diffStr}`,
  };
}

function addExpense(amountStr, description) {
  const amount = parseFloat(amountStr);
  if (isNaN(amount) || amount <= 0) {
    return { ok: false, message: '❌ Invalid amount. Usage: `/budget add 500 food`' };
  }

  const data     = getOrCreateMonthlyBudget();
  const category = normalizeExpenseCategory(description);
  const expense  = {
    amount,
    description: description.trim(),
    category,
    date: new Date().toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata' }),
    time: new Date().toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit' }),
  };
  data.expenses.push(expense);
  writeBudget(data);

  // Check per-category limit
  const catTotal = data.expenses
    .filter(e => e.category === category)
    .reduce((s, e) => s + e.amount, 0);
  const limit = EXPENSE_CATEGORY_LIMITS[category] || 0;

  let alert = '';
  if (limit && catTotal > limit) {
    alert = `\n⚠️ *${cap(category)} limit exceeded!* ₹${catTotal} spent of ₹${limit} limit.`;
  } else if (limit && catTotal > limit * 0.85) {
    alert = `\n⚠️ *${cap(category)} at ${Math.round((catTotal / limit) * 100)}%* (₹${catTotal} / ₹${limit})`;
  }

  const totalSpent = data.expenses.reduce((s, e) => s + e.amount, 0);
  const totalLeft  = MONTHLY_BUDGET - CLAUDE_PRO_COST - totalSpent;

  return {
    ok: true,
    message:
      `✅ *Added ₹${amount}* — ${description.trim()} _(${category})_\n` +
      `💳 Spendable remaining: *₹${totalLeft}* / ₹${MONTHLY_BUDGET - CLAUDE_PRO_COST}` +
      alert,
  };
}

function getBudgetStatus() {
  const data       = getOrCreateMonthlyBudget();
  const overrides  = data.overrides || {};
  const expenses   = data.expenses;
  const monthLabel = formatMonthLabel(data.month);

  const alloc = getEffectiveAllocations(overrides);

  // Total allocated (may differ from 7000 if overrides push it over/under)
  const totalAllocated = Object.values(alloc).reduce((s, v) => s + v, 0);

  // Variable expenses total
  const variableSpent = expenses.reduce((s, e) => s + e.amount, 0);

  // Overall spent = fixed Claude Pro + all logged expenses
  const totalSpent = CLAUDE_PRO_COST + variableSpent;
  const totalLeft  = MONTHLY_BUDGET - totalSpent;

  // Allocation lines
  const allocLines = [
    `  • ${'Claude Pro'.padEnd(10)} ₹${CLAUDE_PRO_COST}  _(fixed)_`,
    ...Object.entries(OVERRIDABLE_DEFAULTS).map(([key, def]) => {
      const effective  = overrides[key] ?? def.amount;
      const isOverride = key in overrides;
      const tag        = isOverride ? `  ✏️ _overridden from ₹${def.amount}_` : '';
      return `  • ${def.label.padEnd(10)} ₹${effective}${tag}`;
    }),
  ];

  if (totalAllocated !== MONTHLY_BUDGET) {
    allocLines.push(`  ⚠️ _Allocations total ₹${totalAllocated} (budget is ₹${MONTHLY_BUDGET})_`);
  }

  // Expense category breakdown
  const byCategory = {};
  for (const e of expenses) {
    byCategory[e.category] = (byCategory[e.category] || 0) + e.amount;
  }

  const expenseLines = Object.entries(EXPENSE_CATEGORY_LIMITS).map(([cat, limit]) => {
    const spent = byCategory[cat] || 0;
    const bar   = buildBar(spent, limit, 12);
    const pct   = Math.round((spent / limit) * 100);
    const flag  = spent > limit ? ' ⚠️' : '';
    return `  • ${cap(cat).padEnd(10)} ₹${spent.toString().padStart(4)} / ₹${limit}  ${bar} ${pct}%${flag}`;
  }).join('\n');

  const recentLines = expenses.slice(-5).reverse().map(e =>
    `  ${e.date} ${e.time} · ₹${e.amount} · ${e.description} _(${e.category})_`
  ).join('\n');

  const overallBar = buildBar(totalSpent, MONTHLY_BUDGET, 20);

  return (
    `*💰 Budget Status — ${monthLabel}*\n` +
    `${'─'.repeat(38)}\n` +
    `*Overall:* ₹${totalSpent} spent / ₹${MONTHLY_BUDGET}\n` +
    `${overallBar} ${Math.round((totalSpent / MONTHLY_BUDGET) * 100)}%\n` +
    `Remaining: *₹${totalLeft}*\n\n` +
    `*Allocations*\n${allocLines.join('\n')}\n\n` +
    `*Logged Expenses (₹${variableSpent} / ₹${MONTHLY_BUDGET - CLAUDE_PRO_COST})*\n${expenseLines}\n\n` +
    (recentLines ? `*Last 5 Expenses*\n${recentLines}` : '_No expenses logged yet_')
  );
}

function buildBar(value, max, width = 15) {
  const filled = Math.round(Math.min(value / max, 1) * width);
  const color  = filled / width > 0.85 ? '🟥' : filled / width > 0.6 ? '🟨' : '🟩';
  return `[${color.repeat(filled)}${'░'.repeat(Math.max(0, width - filled))}]`;
}

function cap(s) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function checkMonthlyReset() {
  getOrCreateMonthlyBudget();
}

module.exports = { addExpense, getBudgetStatus, setOverride, checkMonthlyReset };
