'use strict';

const { google } = require('googleapis');

const KEYWORDS = ['exam', 'deadline', 'assignment', 'meet', 'interview', 'result', 'internship', 'urgent'];

function createOAuth2Client() {
  const client = new google.auth.OAuth2(
    process.env.GMAIL_CLIENT_ID,
    process.env.GMAIL_CLIENT_SECRET
  );
  client.setCredentials({ refresh_token: process.env.GMAIL_REFRESH_TOKEN });
  return client;
}

function formatRelativeTime(dateMs) {
  const diff = Date.now() - dateMs;
  const hours = Math.floor(diff / 3_600_000);
  if (hours < 1) return 'just now';
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

async function scanGmail() {
  if (
    !process.env.GMAIL_CLIENT_ID ||
    !process.env.GMAIL_CLIENT_SECRET ||
    !process.env.GMAIL_REFRESH_TOKEN
  ) {
    console.log('[gmail] Credentials not set, skipping scan.');
    return [];
  }

  try {
    const auth = createOAuth2Client();
    const gmail = google.gmail({ version: 'v1', auth });

    const query = KEYWORDS.map(k => k).join(' OR ');
    const res = await gmail.users.messages.list({
      userId: 'me',
      q: `(${query}) is:unread newer_than:1d`,
      maxResults: 10,
    });

    const messages = res.data.messages || [];
    if (messages.length === 0) return [];

    const results = [];
    for (const msg of messages) {
      const detail = await gmail.users.messages.get({
        userId: 'me',
        id: msg.id,
        format: 'metadata',
        metadataHeaders: ['Subject', 'From', 'Date'],
      });

      const headers = detail.data.payload.headers;
      const get = (name) => (headers.find(h => h.name === name) || {}).value || '';

      const subject = get('Subject');
      const from    = get('From').replace(/<.*>/, '').trim();
      const dateMs  = parseInt(detail.data.internalDate, 10);

      // Only include if subject/snippet actually contains keyword
      const snippet = (detail.data.snippet || '').toLowerCase();
      const subjectLower = subject.toLowerCase();
      const matched = KEYWORDS.some(k => subjectLower.includes(k) || snippet.includes(k));
      if (!matched) continue;

      results.push({ subject, from, time: formatRelativeTime(dateMs), dateMs });
    }

    // Sort newest first
    results.sort((a, b) => b.dateMs - a.dateMs);
    return results;
  } catch (err) {
    console.error('[gmail] Error scanning:', err.message);
    return [];
  }
}

module.exports = { scanGmail };
