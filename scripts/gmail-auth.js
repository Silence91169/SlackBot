'use strict';

require('dotenv').config();

const crypto = require('crypto');
const http = require('http');
const { URL } = require('url');
const { google } = require('googleapis');

const { GMAIL_CLIENT_ID, GMAIL_CLIENT_SECRET } = process.env;
if (!GMAIL_CLIENT_ID || !GMAIL_CLIENT_SECRET) {
  console.error('Set GMAIL_CLIENT_ID and GMAIL_CLIENT_SECRET in .env first.');
  process.exit(1);
}

const state = crypto.randomBytes(32).toString('hex');
let oauthClient;
let authorizationTimeout;

const server = http.createServer(async (request, response) => {
  const requestUrl = new URL(request.url, 'http://127.0.0.1');
  if (requestUrl.pathname !== '/oauth2callback') {
    response.writeHead(404).end('Not found');
    return;
  }

  if (requestUrl.searchParams.get('state') !== state) {
    response.writeHead(400).end('Invalid OAuth state');
    return;
  }

  const code = requestUrl.searchParams.get('code');
  if (!code) {
    response.writeHead(400).end('Authorization code missing');
    return;
  }

  try {
    const { tokens } = await oauthClient.getToken(code);
    response.writeHead(200, { 'Content-Type': 'text/plain' });
    response.end('Authorization complete. Return to the terminal.');

    if (!tokens.refresh_token) {
      console.error('No refresh token returned. Revoke prior access and retry with consent.');
      process.exitCode = 1;
    } else {
      console.log('\nStore this value only in GMAIL_REFRESH_TOKEN inside .env:');
      console.log(tokens.refresh_token);
    }
  } catch (error) {
    response.writeHead(500).end('Authorization failed');
    console.error('OAuth token exchange failed:', error.message);
    process.exitCode = 1;
  } finally {
    clearTimeout(authorizationTimeout);
    server.close();
  }
});

server.listen(0, '127.0.0.1', () => {
  const address = server.address();
  const redirectUri = `http://127.0.0.1:${address.port}/oauth2callback`;
  oauthClient = new google.auth.OAuth2(
    GMAIL_CLIENT_ID,
    GMAIL_CLIENT_SECRET,
    redirectUri
  );

  const authorizationUrl = oauthClient.generateAuthUrl({
    access_type: 'offline',
    prompt: 'consent',
    scope: ['https://www.googleapis.com/auth/gmail.readonly'],
    state,
  });

  console.log('Open this URL in a browser and approve read-only Gmail access:\n');
  console.log(authorizationUrl);

  authorizationTimeout = setTimeout(() => {
    console.error('OAuth setup timed out after five minutes.');
    server.close();
    process.exitCode = 1;
  }, 5 * 60 * 1000);
});
