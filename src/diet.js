'use strict';

const fs   = require('fs');
const path = require('path');
const Groq = require('groq-sdk');

const LOG_FILE = path.join(__dirname, '..', 'data', 'diet-log.json');
const PROTEIN_TARGET = 120; // grams

function readLog() {
  try {
    if (!fs.existsSync(LOG_FILE)) return { date: '', meals: [] };
    return JSON.parse(fs.readFileSync(LOG_FILE, 'utf8'));
  } catch {
    return { date: '', meals: [] };
  }
}

function writeLog(data) {
  fs.mkdirSync(path.dirname(LOG_FILE), { recursive: true });
  fs.writeFileSync(LOG_FILE, JSON.stringify(data, null, 2));
}

function todayIST() {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }); // YYYY-MM-DD
}

function getOrCreateTodayLog() {
  const log = readLog();
  const today = todayIST();
  if (log.date !== today) return { date: today, meals: [] };
  return log;
}

function calcTotals(meals) {
  return meals.reduce(
    (acc, m) => ({
      calories: acc.calories + (m.calories || 0),
      protein:  acc.protein  + (m.protein  || 0),
      carbs:    acc.carbs    + (m.carbs    || 0),
      fat:      acc.fat      + (m.fat      || 0),
    }),
    { calories: 0, protein: 0, carbs: 0, fat: 0 }
  );
}

async function estimateNutrition(foodText) {
  const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });

  const prompt = `You are a nutrition expert. Estimate the nutritional content of the following meal described in plain English or Hindi/regional food names. Be accurate for typical Indian portions.

Meal: "${foodText}"

Reply ONLY with a valid JSON object (no markdown, no explanation):
{
  "calories": <number>,
  "protein": <number in grams>,
  "carbs": <number in grams>,
  "fat": <number in grams>,
  "summary": "<one-line human-readable summary e.g. '2 rotis + dal + sabzi'>"
}`;

  const response = await groq.chat.completions.create({
    model: 'llama-3.3-70b-versatile',
    messages: [{ role: 'user', content: prompt }],
    temperature: 0.2,
    max_tokens: 200,
  });

  const raw = response.choices[0].message.content.trim();
  // Strip markdown code fences if present
  const clean = raw.replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
  return JSON.parse(clean);
}

async function logMeal(foodText) {
  const nutrition = await estimateNutrition(foodText);

  const log = getOrCreateTodayLog();
  const meal = {
    time: new Date().toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit' }),
    input: foodText,
    ...nutrition,
  };
  log.meals.push(meal);
  writeLog(log);

  const totals = calcTotals(log.meals);
  const mealNum = log.meals.length;

  const proteinBar = buildBar(totals.protein, PROTEIN_TARGET, 15);
  const proteinPct = Math.min(100, Math.round((totals.protein / PROTEIN_TARGET) * 100));

  return {
    meal,
    totals,
    mealNum,
    reply:
      `*🍽️ Meal #${mealNum} logged — ${meal.summary || nutrition.summary}*\n` +
      `\`Calories:\` ${nutrition.calories} kcal · \`Protein:\` ${nutrition.protein}g · \`Carbs:\` ${nutrition.carbs}g · \`Fat:\` ${nutrition.fat}g\n\n` +
      `*📊 Daily Running Total*\n` +
      `• Calories: *${totals.calories}* kcal\n` +
      `• Protein:  *${totals.protein}g* / ${PROTEIN_TARGET}g  ${proteinBar} ${proteinPct}%\n` +
      `• Carbs:    *${totals.carbs}g*\n` +
      `• Fat:      *${totals.fat}g*`,
  };
}

async function getDietReport() {
  const log = getOrCreateTodayLog();
  if (log.meals.length === 0) {
    return `*🥗 Diet Report — ${todayIST()}*\n_No meals logged today._`;
  }

  const totals = calcTotals(log.meals);
  const proteinGap = PROTEIN_TARGET - totals.protein;
  const proteinBar = buildBar(totals.protein, PROTEIN_TARGET, 20);

  // Ask Groq for analysis
  let analysis = '';
  try {
    const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });
    const mealsDesc = log.meals.map((m, i) => `Meal ${i + 1} (${m.time}): ${m.input}`).join('\n');
    const prompt = `Analyze today's diet log for a gym-going college student targeting 120g protein/day:

${mealsDesc}

Totals: ${totals.calories} kcal, ${totals.protein}g protein, ${totals.carbs}g carbs, ${totals.fat}g fat

Give a concise analysis (max 4 bullet points) covering:
1. What to eat tomorrow to compensate
2. Gym performance impact for tomorrow
3. One specific improvement tip

Keep it practical and direct. Plain text, no markdown headers.`;

    const resp = await groq.chat.completions.create({
      model: 'llama-3.3-70b-versatile',
      messages: [{ role: 'user', content: prompt }],
      temperature: 0.5,
      max_tokens: 300,
    });
    analysis = resp.choices[0].message.content.trim();
  } catch (err) {
    console.error('[diet] Groq analysis error:', err.message);
    analysis = '_Analysis unavailable_';
  }

  const mealBreakdown = log.meals.map((m, i) =>
    `  ${i + 1}. *${m.time}* — ${m.summary || m.input}: ${m.calories} kcal, ${m.protein}g P`
  ).join('\n');

  const proteinStatus = totals.protein >= PROTEIN_TARGET
    ? `✅ Target hit! (+${totals.protein - PROTEIN_TARGET}g)`
    : `⚠️ ${proteinGap}g short of target`;

  return (
    `*🥗 Daily Diet Report — ${todayIST()}*\n` +
    `${'─'.repeat(38)}\n` +
    `*Totals*\n` +
    `• 🔥 Calories: *${totals.calories}* kcal\n` +
    `• 💪 Protein:  *${totals.protein}g* / ${PROTEIN_TARGET}g  ${proteinBar}\n` +
    `   ${proteinStatus}\n` +
    `• 🍞 Carbs:    *${totals.carbs}g*\n` +
    `• 🥑 Fat:      *${totals.fat}g*\n\n` +
    `*Meal Breakdown*\n${mealBreakdown}\n\n` +
    `${'─'.repeat(38)}\n` +
    `*Analysis & Tips*\n${analysis}`
  );
}

function buildBar(value, max, width = 15) {
  const filled = Math.round(Math.min(value / max, 1) * width);
  return `[${'█'.repeat(filled)}${'░'.repeat(width - filled)}]`;
}

function resetMidnight() {
  const log = readLog();
  const today = todayIST();
  if (log.date !== today) {
    writeLog({ date: today, meals: [] });
  }
}

function getTodayTotals() {
  const log = getOrCreateTodayLog();
  return calcTotals(log.meals);
}

const DIET_FORMAT_HINT =
  `Please use this format:\n` +
  `*[quantity] [food item], [quantity] [food item]*\n\n` +
  `Examples:\n` +
  `• 2 roti, 1 bowl dal, 1 bowl sabzi\n` +
  `• 1 plate rice, 150g chicken curry\n` +
  `• 3 idli, 1 bowl sambar\n\n` +
  `What did you eat?`;

// Returns true if the input is too vague to estimate nutrition from
function isVagueInput(text) {
  const trimmed = text.trim();
  const words   = trimmed.split(/\s+/).filter(Boolean);

  // Fewer than 3 words is always too vague
  if (words.length < 3) return true;

  // 3+ words but still a generic/empty statement
  const vaguePatterns = [
    /^i\s+ate\s+(something|food|stuff|a\s+lot|less|more)?$/i,
    /^i\s+had\s+(something|food|stuff|lunch|dinner|breakfast)?$/i,
    /^had\s+(something|food|stuff|lunch|dinner|breakfast)$/i,
    /^ate\s+(something|food|stuff|a\s+lot)$/i,
    /^just\s+(ate|had|eaten)\s*(something|food)?$/i,
  ];

  return vaguePatterns.some(p => p.test(trimmed));
}

module.exports = { logMeal, getDietReport, resetMidnight, getTodayTotals, PROTEIN_TARGET, isVagueInput, DIET_FORMAT_HINT };
