'use strict';

// Day index: 1=Mon, 2=Tue, 3=Wed, 4=Thu, 5=Fri
const TIMETABLE = {
  1: [
    { name: 'Gen AI Lec',       room: 'C202', start: '09:00', end: '10:30' },
    { name: 'DVA Lec',          room: 'C202', start: '10:30', end: '12:00' },
    { name: 'Finance',          room: '',     start: '12:00', end: '13:00', isFinance: true },
    { name: 'Lunch',            room: '',     start: '13:00', end: '14:00', isLunch: true },
    { name: 'Gen AI Lab',       room: 'A403', start: '14:00', end: '15:30' },
    { name: 'System Design Lab',room: 'A403', start: '15:30', end: '17:00' },
  ],
  2: [
    { name: 'DM Lab',           room: 'C103', start: '09:00', end: '10:30' },
    { name: 'DVA Lab',          room: 'C103', start: '10:30', end: '12:00' },
    { name: 'Finance',          room: '',     start: '12:00', end: '13:00', isFinance: true },
    { name: 'Lunch',            room: '',     start: '13:00', end: '14:00', isLunch: true },
    { name: 'DM Lec',           room: 'C301', start: '14:00', end: '15:30' },
    { name: 'System Design Lec',room: 'C301', start: '15:30', end: '17:00' },
  ],
  3: [
    { name: 'Gen AI Lec',       room: 'C202', start: '09:00', end: '10:30' },
    { name: 'DVA Lec',          room: 'C202', start: '10:30', end: '12:00' },
    { name: 'Lunch',            room: '',     start: '12:00', end: '13:30', isLunch: true },
    { name: 'Gen AI Lab',       room: 'A403', start: '13:30', end: '15:00' },
    { name: 'System Design Lab',room: 'A403', start: '15:00', end: '16:30' },
  ],
  4: [
    { name: 'DM Lab',           room: 'C103', start: '09:00', end: '10:30' },
    { name: 'DVA Lab',          room: 'C103', start: '10:30', end: '12:00' },
    { name: 'DM Lec',           room: 'C103', start: '12:00', end: '13:30' },
    { name: 'Lunch',            room: '',     start: '13:30', end: '14:30', isLunch: true },
    { name: 'Finance',          room: '',     start: '15:30', end: '16:30', isFinance: true },
    { name: 'System Design Lec',room: 'C201', start: '16:30', end: '18:00' },
  ],
  5: [
    { name: 'Contests',         room: '',     start: '09:00', end: '10:30' },
    { name: 'Lunch',            room: '',     start: '13:30', end: '14:30', isLunch: true },
    { name: 'Finance',          room: '',     start: '15:30', end: '16:30', isFinance: true },
  ],
};

const DAY_NAMES = ['', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];

function getTodaySchedule() {
  // Get current IST day of week
  const now = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Kolkata' }));
  const day = now.getDay(); // 0=Sun, 1=Mon...
  return TIMETABLE[day] || null;
}

function getScheduleForDay(dayNum) {
  return TIMETABLE[dayNum] || null;
}

function formatScheduleBlock(classes) {
  if (!classes || classes.length === 0) return '_No classes today_';

  return classes.map(c => {
    let icon = '📚';
    if (c.isLunch)   icon = '🍱';
    if (c.isFinance) icon = '💰';
    if (c.name.toLowerCase().includes('lab'))  icon = '🔬';
    if (c.name.toLowerCase().includes('contest')) icon = '🏆';
    if (c.name.toLowerCase().includes('gen ai')) icon = '🤖';
    if (c.name.toLowerCase().includes('system design')) icon = '⚙️';
    if (c.isLunch) icon = '🍱';   // re-assert lunch wins

    const room = c.room ? ` — Room *${c.room}*` : '';
    return `${icon} *${c.start}–${c.end}*  ${c.name}${room}`;
  }).join('\n');
}

function formatMorningDigest(classes, gmailItems) {
  const now = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Kolkata' }));
  const dayNum = now.getDay();
  const dayName = DAY_NAMES[dayNum] || 'Today';

  const dateStr = now.toLocaleDateString('en-IN', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
  });

  let msg = `*🌅 Good morning! Here's your daily digest*\n`;
  msg += `📅 ${dateStr}\n`;
  msg += `${'─'.repeat(40)}\n\n`;

  msg += `*📖 Today's Schedule (${dayName})*\n`;
  msg += formatScheduleBlock(classes) + '\n\n';

  if (gmailItems && gmailItems.length > 0) {
    msg += `${'─'.repeat(40)}\n`;
    msg += `*📧 Important Emails (${gmailItems.length})*\n`;
    for (const item of gmailItems) {
      msg += `• *${item.subject}*\n  From: ${item.from} · ${item.time}\n`;
    }
  } else {
    msg += `${'─'.repeat(40)}\n`;
    msg += `*📧 Gmail* — No important emails found ✅\n`;
  }

  return msg;
}

// Returns array of { cronExpr, entry } for IST reminder times
function getReminderCrons() {
  const jobs = [];

  for (const [dayStr, classes] of Object.entries(TIMETABLE)) {
    const day = Number(dayStr);
    for (const cls of classes) {
      const [h, m] = cls.start.split(':').map(Number);
      // Subtract 10 minutes
      let rh = h, rm = m - 10;
      if (rm < 0) { rm += 60; rh -= 1; }
      if (rh < 0) continue; // edge case: class at midnight

      // node-cron cron expression in IST (via timezone option)
      const cronExpr = `${rm} ${rh} * * ${day}`;
      jobs.push({ cronExpr, entry: cls, day });
    }
  }

  return jobs;
}

module.exports = { TIMETABLE, DAY_NAMES, getTodaySchedule, getScheduleForDay, formatScheduleBlock, formatMorningDigest, getReminderCrons };
