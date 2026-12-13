# SlackBot — personal productivity assistant

[![CI](https://github.com/Silence91169/SlackBot/actions/workflows/ci.yml/badge.svg)](https://github.com/Silence91169/SlackBot/actions/workflows/ci.yml)
[![Node.js 24](https://img.shields.io/badge/Node.js-24-339933?logo=nodedotjs&logoColor=white)](https://nodejs.org/)

A self-hosted Slack Socket Mode bot for one owner's schedule reminders, focus sessions, budget and trip logs, optional Gmail metadata digest, and optional Groq-assisted diet estimates.

The repository contains deployment runbooks, but no public endpoint is expected in Socket Mode and the current Oracle VM state has not been independently verified.

## Architecture

```mermaid
flowchart LR
    Owner[Configured Slack owner] -->|commands and DMs| Bolt[Slack Bolt / Socket Mode]
    Other[Other workspace users] -. blocked .-> Bolt
    Bolt --> Schedule[node-cron reminders]
    Bolt --> State[(Atomic local JSON state)]
    Bolt -->|optional meal text| Groq[Groq API]
    Bolt -->|optional read-only metadata| Gmail[Gmail API]
    Schedule --> Channel[Configured private channel]
```

The app-level Socket Mode connection removes the need for a public HTTP listener. A global Bolt middleware extracts the actor from commands, actions, messages, and events and only continues when it matches `SLACK_ALLOWED_USER_ID`.

## What it does

- Posts a weekday morning schedule and 26 generated class reminders in `Asia/Kolkata`.
- Runs owner-only `/focus`, `/budget`, and `/trip` workflows.
- Accepts diet entries only through an owner DM, then validates bounded numeric output from Groq before storing it.
- Optionally scans unread Gmail metadata for configured keywords using the read-only Gmail scope.
- Stores budget, trip, and diet state as atomic, permission-restricted JSON files.

The bundled trip suggestions and costs are static examples, not live travel prices or recommendations.

## Security and privacy boundaries

- Every Slack user interaction is owner-restricted; lifecycle payloads without a user continue normally.
- Amounts and timer durations require complete, finite, bounded numeric input. Values such as `10abc`, `Infinity`, negatives, and oversized amounts are rejected.
- Labels and descriptions have control characters removed and are length-bounded before persistence.
- LLM nutrition output must contain finite, plausible macro values; provider error details are not returned to Slack.
- Diet messages go to Groq when enabled. Gmail metadata goes to the configured Slack channel, but Gmail content is not sent to Groq.
- Gmail uses `gmail.readonly`; the local authorization helper uses a loopback callback instead of Google's retired OOB flow.
- State writes use a same-directory temporary file and atomic rename. Corrupt JSON fails closed instead of being silently reset.
- The Docker image runs as the unprivileged `node` user, with a writable owned data volume.

Use a private Slack channel for `SLACK_CHANNEL_ID`, protect `.env`, and never paste tokens into issues or logs.

## Setup

Prerequisites:

- Node.js 22 or newer (CI and the container use Node 24)
- A Slack app with Socket Mode enabled
- Optional Groq and Google Cloud credentials

```bash
git clone https://github.com/Silence91169/SlackBot.git
cd SlackBot
npm ci
cp .env.example .env
npm start
```

Required environment variables:

| Variable | Purpose |
| --- | --- |
| `SLACK_BOT_TOKEN` | Bot token beginning with `xoxb-` |
| `SLACK_APP_TOKEN` | Socket Mode app token beginning with `xapp-` |
| `SLACK_CHANNEL_ID` | Private channel for reminders and digest output |
| `SLACK_ALLOWED_USER_ID` | The only Slack member allowed to invoke the bot |

Optional variables:

| Variable | Purpose |
| --- | --- |
| `GROQ_API_KEY` | Enables diet estimation and nightly analysis |
| `GROQ_MODEL` | Overrides the default configured model |
| `GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET`, `GMAIL_REFRESH_TOKEN` | Enable read-only Gmail metadata scans; all three are required together |
| `DATA_DIR` | Overrides the default `./data` state directory |

### Slack configuration

Create an app-level token with `connections:write`. Use only the bot scopes required by the enabled features:

```text
app_mentions:read
chat:write
commands
im:history
reactions:write
```

Subscribe the bot to `app_mention` and `message.im`, register the three slash commands (`/focus`, `/budget`, `/trip`), install the app, and copy your member ID into `SLACK_ALLOWED_USER_ID`.

### Optional Gmail authorization

Create a Google OAuth Desktop client, place its ID and secret in `.env`, then run:

```bash
npm run gmail:auth
```

Open the printed URL. The helper binds a temporary loopback callback, requests only `https://www.googleapis.com/auth/gmail.readonly`, verifies OAuth state, and prints the refresh token locally. Store that value in `GMAIL_REFRESH_TOKEN`; do not commit it.

## Commands

```text
/focus 90
/focus stop

/budget add 150 lunch
/budget set trip 4000
/budget status

/trip start 6000 Lansdowne
/trip spend 550 bus ticket
/trip received 150 Rahul
/trip status
/trip end
```

DM a specific meal description such as `2 roti, 1 bowl dal, 1 bowl sabzi` to use diet estimation. Channel messages are deliberately ignored.

## Verification

Run the same gates as CI:

```bash
npm ci
npm test
npm run check
npm audit --audit-level=low
docker build --tag slackbot:test .
```

The Node test suite covers owner authorization, Slack actor extraction, strict amount and duration parsing, nutrition bounds, label sanitation, atomic/corrupt-state behavior, budget/trip persistence, diet gating, and all 26 cron expressions.

Docker is not available in the current local audit environment; the container build is therefore verified by GitHub Actions rather than represented as a local result.

## Deployment

For Docker:

```bash
docker build -t slackbot .
docker run -d --restart unless-stopped \
  --env-file .env \
  --mount type=volume,src=slackbot-data,dst=/app/data \
  --name slackbot slackbot
```

For pm2, install production dependencies, create `logs/` and `data/`, then start `ecosystem.config.js` with `--env production`. That file currently assumes `/home/ubuntu/SlackBot`; adjust the absolute paths for another host.

## Known limits

- JSON storage and in-memory focus timers assume a single bot process.
- There is no active Slack/Groq/Gmail integration test because real credentials were not supplied.
- Gmail subjects and sender names can be sensitive; keep the destination channel private or leave Gmail variables unset.
- Static schedule, budget, nutrition targets, and trip examples are personal defaults, not general advice.
- No license file is currently declared; reuse requires the author's permission.

## Attribution

The Git history attributes the implementation to Shitanshu/Om at the same project email. Original commit history is preserved.
