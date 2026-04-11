'use strict';

// In-memory map: userId -> { endTime, timeoutId, channelId, durationMin }
const activeSessions = new Map();

function startFocus(userId, channelId, durationMin, postMessage) {
  if (activeSessions.has(userId)) {
    const existing = activeSessions.get(userId);
    const remainingMs = existing.endTime - Date.now();
    const remainingMin = Math.ceil(remainingMs / 60_000);
    return {
      ok: false,
      message: `⏳ You already have an active focus session with *${remainingMin} min* remaining.\nUse \`/focus stop\` to cancel it first.`,
    };
  }

  const durationMs = durationMin * 60_000;
  const endTime    = Date.now() + durationMs;

  const endTimeStr = new Date(endTime).toLocaleTimeString('en-IN', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
  });

  const timeoutId = setTimeout(async () => {
    activeSessions.delete(userId);
    try {
      await postMessage(
        channelId,
        `🎉 <@${userId}> *Focus session complete!*\n` +
        `You focused for *${durationMin} minute${durationMin !== 1 ? 's' : ''}*. Great work! 🔥\n` +
        `Take a 5-min break, then keep going.`
      );
    } catch (err) {
      console.error('[focus] Error posting completion:', err.message);
    }
  }, durationMs);

  activeSessions.set(userId, { endTime, timeoutId, channelId, durationMin });

  return {
    ok: true,
    message:
      `🎯 *Focus session started!*\n` +
      `Duration: *${durationMin} minute${durationMin !== 1 ? 's' : ''}*\n` +
      `Ends at: *${endTimeStr} IST*\n` +
      `_Use \`/focus stop\` to cancel._`,
  };
}

function stopFocus(userId) {
  if (!activeSessions.has(userId)) {
    return { ok: false, message: `❌ No active focus session found. Start one with \`/focus [minutes]\`` };
  }

  const session = activeSessions.get(userId);
  clearTimeout(session.timeoutId);
  activeSessions.delete(userId);

  const elapsedMs  = Date.now() - (session.endTime - session.durationMin * 60_000);
  const elapsedMin = Math.floor(elapsedMs / 60_000);

  return {
    ok: true,
    message: `🛑 *Focus session cancelled.*\nYou focused for *${elapsedMin} min* before stopping.`,
  };
}

function getFocusStatus(userId) {
  if (!activeSessions.has(userId)) return null;
  const session = activeSessions.get(userId);
  const remainingMs  = Math.max(0, session.endTime - Date.now());
  const remainingMin = Math.ceil(remainingMs / 60_000);
  return { remainingMin, durationMin: session.durationMin };
}

module.exports = { startFocus, stopFocus, getFocusStatus };
