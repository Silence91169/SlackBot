'use strict';

const cron = require('node-cron');
const { getTodaySchedule, formatMorningDigest, getReminderCrons, DAY_NAMES } = require('./schedule');
const { scanGmail }    = require('./gmail');
const { getDietReport, resetMidnight, getTodayTotals, PROTEIN_TARGET } = require('./diet');
const { checkMonthlyReset } = require('./budget');

const TZ = 'Asia/Kolkata';

// Trip destinations rotating list
const TRIP_SUGGESTIONS = [
  {
    destination: 'Mcleod Ganj, Himachal Pradesh',
    cost: '₹1,500–1,800',
    breakdown: 'Bus Delhi→McLeod ₹550 · Hostel 2 nights ₹500 · Food ₹400',
    bestTime: 'March–June, Sep–Nov',
    transport: 'HRTC overnight bus from ISBT Kashmiri Gate (~9 hrs)',
    highlight: 'Tibetan culture, Bhagsu waterfall, café hopping, Triund trek',
  },
  {
    destination: 'Chopta & Tungnath (Offseason)',
    cost: '₹1,600–1,900',
    breakdown: 'Bus Delhi→Haridwar ₹300 · Shared jeep ₹400 · Tent/homestay ₹400 · Food ₹400',
    bestTime: 'Nov–Mar (snow), May–Jun (meadows)',
    transport: 'Bus to Haridwar, then shared jeep to Chopta',
    highlight: 'Highest Shiva temple, snow trek, complete solitude',
  },
  {
    destination: 'Spiti Valley (Budget Loop)',
    cost: '₹1,800–2,000',
    breakdown: 'Bus Delhi→Reckong Peo ₹700 · Shared rides ₹400 · Homestays ₹500 · Food ₹400',
    bestTime: 'June–September',
    transport: 'HRTC bus to Shimla then Reckong Peo, hitchhike into Spiti',
    highlight: 'Key monastery, Chandratal lake, stargazing, raw Himalayan villages',
  },
  {
    destination: 'Bir Billing, Himachal Pradesh',
    cost: '₹1,400–1,700',
    breakdown: 'Bus Delhi→Bir ₹500 · Hostel ₹400 · Food ₹400 · Paragliding ₹0 (spectate)',
    bestTime: 'March–May, Sep–Nov',
    transport: 'Direct HRTC bus from ISBT Delhi, ~10 hrs',
    highlight: 'World-class paragliding site, Tibetan colony, peaceful hills',
  },
  {
    destination: 'Lansdowne, Uttarakhand',
    cost: '₹1,000–1,400',
    breakdown: 'Bus Delhi→Kotdwar ₹200 · Shared taxi ₹150 · Budget stay ₹400 · Food ₹300',
    bestTime: 'Year-round, winter fog is magical',
    transport: 'Bus to Kotdwar from Anand Vihar ISBT, shared taxi to Lansdowne',
    highlight: 'Quiet hill station, forest walks, no tourist crowds',
  },
  {
    destination: 'Dalhousie & Khajjiar, HP',
    cost: '₹1,600–1,900',
    breakdown: 'Bus Delhi→Pathankot ₹400 · Local taxi ₹300 · Hostel ₹500 · Food ₹400',
    bestTime: 'April–June, Oct–Dec',
    transport: 'Bus to Pathankot, shared taxi to Dalhousie',
    highlight: 'Mini Switzerland (Khajjiar), colonial buildings, pine forests',
  },
  {
    destination: 'Sarahan & Sangla Valley, HP',
    cost: '₹1,700–2,000',
    breakdown: 'Bus Delhi→Rampur ₹500 · Shared jeep ₹300 · Homestay ₹500 · Food ₹400',
    bestTime: 'May–October',
    transport: 'HRTC bus to Shimla then Rampur, shared jeep forward',
    highlight: 'Bhimakali temple, apple orchards, offbeat river valley',
  },
  {
    destination: 'Chakrata, Uttarakhand',
    cost: '₹900–1,300',
    breakdown: 'Bus Delhi→Dehradun ₹300 · Bus to Chakrata ₹150 · Stay ₹350 · Food ₹300',
    bestTime: 'March–June, Oct–Nov',
    transport: 'Bus to Dehradun, then local bus to Chakrata (~3 hrs)',
    highlight: 'Tiger Falls (Asia\'s tallest), dense deodar forest, zero tourists',
  },
  {
    destination: 'Mandawa, Rajasthan',
    cost: '₹1,000–1,400',
    breakdown: 'Bus Delhi→Jhunjhunu ₹250 · Local taxi ₹200 · Heritage stay ₹500 · Food ₹300',
    bestTime: 'October–March',
    transport: 'RSRTC bus from Bikaner House, Delhi (~5 hrs)',
    highlight: 'Open-air art gallery, painted havelis, desert heritage',
  },
  {
    destination: 'Agra Day Trip+',
    cost: '₹800–1,200',
    breakdown: 'Train Delhi→Agra ₹200 · Taj Mahal entry ₹250 · Food ₹300 · Return ₹200',
    bestTime: 'October–March (avoid summer)',
    transport: 'Gatimaan Express or Shatabdi from Hazrat Nizamuddin',
    highlight: 'Taj Mahal at sunrise, Agra Fort, pethas, weekend getaway',
  },
];

let tripIndex = 0;

function getNextTripSuggestion() {
  const suggestion = TRIP_SUGGESTIONS[tripIndex % TRIP_SUGGESTIONS.length];
  tripIndex++;
  return suggestion;
}

function formatTripMessage(t) {
  return (
    `*🗺️ Monthly Trip Suggestion*\n` +
    `${'─'.repeat(38)}\n` +
    `*📍 ${t.destination}*\n\n` +
    `💰 *Estimated Cost:* ${t.cost}\n` +
    `📋 *Breakdown:* ${t.breakdown}\n\n` +
    `🚌 *How to get there:* ${t.transport}\n` +
    `📅 *Best time:* ${t.bestTime}\n\n` +
    `✨ *Why go:* ${t.highlight}\n\n` +
    `_Budget: ₹2,000 backpacker. Already visited: MP, Kasol, Rishikesh, Tungnath, Nainital_`
  );
}

function registerCrons(app, channelId) {
  // ── Morning digest ── 7:30 AM IST, Mon–Fri
  cron.schedule('30 7 * * 1-5', async () => {
    try {
      const classes = getTodaySchedule();
      const emails  = await scanGmail();
      const msg     = formatMorningDigest(classes, emails);
      await app.client.chat.postMessage({ channel: channelId, text: msg });
    } catch (err) {
      console.error('[cron] Morning digest error:', err.message);
    }
  }, { timezone: TZ });

  // ── Class reminders ── 10 min before each entry
  const reminderJobs = getReminderCrons();
  for (const { cronExpr, entry, day } of reminderJobs) {
    cron.schedule(cronExpr, async () => {
      try {
        let icon = '📚';
        if (entry.isLunch)   icon = '🍱';
        if (entry.isFinance) icon = '💰';
        if (entry.name.toLowerCase().includes('lab')) icon = '🔬';
        if (entry.name.toLowerCase().includes('contest')) icon = '🏆';

        const room = entry.room ? ` in *${entry.room}*` : '';
        const msg  = `${icon} *Reminder:* ${entry.name} starts in 10 minutes${room} _(${entry.start}–${entry.end})_`;
        await app.client.chat.postMessage({ channel: channelId, text: msg });
      } catch (err) {
        console.error('[cron] Reminder error:', err.message);
      }
    }, { timezone: TZ });
  }

  // ── Gym reminder ── 6:00 PM IST daily
  cron.schedule('0 18 * * *', async () => {
    try {
      const totals = getTodayTotals();
      const gap    = PROTEIN_TARGET - totals.protein;
      let motivation;
      if (totals.protein >= PROTEIN_TARGET) {
        motivation = `You've hit your protein target! 🏆 Smash the workout.`;
      } else if (gap <= 20) {
        motivation = `Almost there — just ${gap}g protein left. Grab a shake pre-gym 🥤`;
      } else if (gap <= 50) {
        motivation = `${gap}g protein still needed — eat something before or after gym.`;
      } else {
        motivation = `Only ${totals.protein}g of ${PROTEIN_TARGET}g protein. Sort your meals today 🍗`;
      }

      const msg =
        `💪 *Time to hit the gym!*\n` +
        `Protein today: *${totals.protein}g* / ${PROTEIN_TARGET}g\n` +
        motivation;

      await app.client.chat.postMessage({ channel: channelId, text: msg });
    } catch (err) {
      console.error('[cron] Gym reminder error:', err.message);
    }
  }, { timezone: TZ });

  // ── Diet report ── 9:00 PM IST daily
  cron.schedule('0 21 * * *', async () => {
    try {
      const report = await getDietReport();
      await app.client.chat.postMessage({ channel: channelId, text: report });
    } catch (err) {
      console.error('[cron] Diet report error:', err.message);
    }
  }, { timezone: TZ });

  // ── Midnight reset ── diet log housekeeping
  cron.schedule('1 0 * * *', () => {
    resetMidnight();
    checkMonthlyReset();
  }, { timezone: TZ });

  // ── Monthly trip reminder ── 1st of month, 10:00 AM IST
  cron.schedule('0 10 1 * *', async () => {
    try {
      const suggestion = getNextTripSuggestion();
      const msg        = formatTripMessage(suggestion);
      await app.client.chat.postMessage({ channel: channelId, text: msg });
    } catch (err) {
      console.error('[cron] Trip reminder error:', err.message);
    }
  }, { timezone: TZ });

  console.log(`[cron] Registered ${reminderJobs.length} class reminders + 5 scheduled jobs`);
}

module.exports = { registerCrons };
