<h1 align="center">⚡ SlackBot — Personal Productivity OS</h1>

<p align="center">
  <em>One Slack channel to rule your day — classes, diet, budget, and focus, all automated.</em>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Node.js-20-339933?style=flat-square&logo=nodedotjs&logoColor=white" />
  <img src="https://img.shields.io/badge/Slack-Bolt%20SDK-4A154B?style=flat-square&logo=slack&logoColor=white" />
  <img src="https://img.shields.io/badge/Groq-Llama%203.3%2070B-F55036?style=flat-square&logo=meta&logoColor=white" />
  <img src="https://img.shields.io/badge/Oracle%20Cloud-Free%20Tier-F80000?style=flat-square&logo=oracle&logoColor=white" />
  <img src="https://img.shields.io/badge/pm2-Process%20Manager-2B037A?style=flat-square&logo=pm2&logoColor=white" />
  <img src="https://img.shields.io/badge/Timezone-IST%20%2F%20Asia%2FKolkata-blue?style=flat-square" />
</p>

---

A self-hosted Slack bot that runs as a personal productivity layer — automating daily class schedules, AI-powered diet tracking, budget management, trip planning, and deep work sessions. Deployed on Oracle Cloud Free Tier and running 24/7 at zero cost.

---

## Features

| | Feature | Description |
|---|---|---|
| 📅 | **Morning Digest** | Daily 7:30 AM briefing with today's class schedule + important Gmail scan |
| 🔔 | **Class Reminders** | Auto-generated reminders 10 min before every lecture, lab, and lunch |
| 🥗 | **AI Diet Tracker** | Log meals in plain English — Groq estimates calories, protein, carbs, fat instantly |
| 💪 | **Gym Reminder** | 6 PM nudge with real-time protein progress vs 120g target |
| 📊 | **Diet Report** | Nightly 9 PM AI analysis — gym impact, tomorrow's compensation, meal breakdown |
| 💰 | **Budget Tracker** | Monthly ₹7,000 budget with per-category limits, overrides, and spend alerts |
| 🗺️ | **Trip Tracker** | Per-trip budget with expense logging, money-received tracking, and net spend |
| 🎯 | **Focus Timer** | `/focus 90` starts a timed deep work session with a Slack ping on completion |
| ✈️ | **Trip Planner** | 1st of every month: a curated backpacker destination from Delhi under ₹2,000 |
| 📧 | **Gmail Scanner** | OAuth2-authenticated inbox scan for exams, deadlines, interviews, and internships |

---

## Tech Stack

| Layer | Technology |
|---|---|
| Runtime | Node.js 20 |
| Bot Framework | [@slack/bolt](https://slack.dev/bolt-js/) — Socket Mode (no public URL needed) |
| AI / LLM | [Groq API](https://console.groq.com) — Llama 3.3 70B Versatile (free tier) |
| Scheduler | [node-cron](https://github.com/node-cron/node-cron) — all jobs in `Asia/Kolkata` timezone |
| Email | Gmail API via [googleapis](https://github.com/googleapis/google-api-nodejs-client) — OAuth2 |
| Storage | JSON file store (`diet-log.json`, `budget.json`, `trip.json`) |
| Hosting | Oracle Cloud Free Tier — Ubuntu 22.04, AMD E2.1.Micro (always free) |
| Process Manager | pm2 with auto-restart and log rotation |

---

## Architecture

![alt text](image.png)

## Architecture

```mermaid
graph TB
    U[Slack User] -->|messages / commands| S[Slack Socket Mode]
    S --> B[Bolt App Router index.js]

    subgraph Oracle Cloud Free Tier
        subgraph Node.js 20 + pm2
            B --> CR[node-cron 26 reminders]
            B --> DT[diet.js]
            B --> BU[budget.js]
            B --> TR[trip.js]
            B --> GM[gmail.js]
            B --> FO[focus.js]
        end
    end

    DT -->|nutrition analysis| GR[Groq API Llama 3.3 70B]
    GM -->|OAuth2| GL[Gmail API]
    DT & BU & TR -->|read/write| JS[(JSON store)]
    CR -->|scheduled posts| S
```




```
Slack Workspace
      │
      │  Socket Mode (WebSocket)
      ▼
  Bolt App (index.js)
  ├── /focus, /budget, /trip  ← slash command handlers
  ├── app.message             ← DM diet logging
  └── app.event               ← @mention fallback

  node-cron (IST)
  ├── 7:30 AM  → Morning digest (schedule + Gmail scan)
  ├── -10 min  → Class reminders (26 jobs, Mon–Fri)
  ├── 6:00 PM  → Gym reminder + protein progress
  ├── 9:00 PM  → Diet report (Groq analysis)
  └── 1st/mo   → Trip suggestion

  Groq API (Llama 3.3 70B)
  ├── Meal nutrition estimation
  └── Nightly diet analysis
```

---

## Project Structure

```
SlackBot/
├── index.js                 # App entry — Bolt setup, command handlers, message listener
├── src/
│   ├── schedule.js          # Timetable data, cron expression generator, message formatting
│   ├── reminders.js         # All node-cron jobs (digest, reminders, gym, diet report, trip)
│   ├── diet.js              # Groq nutrition estimation, meal logging, daily report
│   ├── budget.js            # Monthly budget with category overrides and spend tracking
│   ├── trip.js              # Per-trip budget, expense/received logging, summary
│   ├── focus.js             # In-memory focus session timer with completion ping
│   └── gmail.js             # Gmail OAuth2 client, keyword-filtered inbox scan
├── data/
│   ├── diet-log.json        # Auto-created, resets at midnight IST
│   ├── budget.json          # Auto-created, resets 1st of each month
│   └── trip.json            # Created on /trip start, persists until /trip end
├── ecosystem.config.js      # pm2 config (auto-restart, log paths, memory limit)
├── Dockerfile               # Oracle Cloud ARM64 build
└── .env.example
```

---

## Setup

### 1. Clone and install

```bash
git clone https://github.com/yourusername/SlackBot.git
cd SlackBot
npm install
```

### 2. Configure environment

```bash
cp .env.example .env
# Fill in values — see table below
```

### 3. Run

```bash
# Development
npm run dev

# Production (pm2)
pm2 start ecosystem.config.js --env production
pm2 save && pm2 startup
```

---

## Environment Variables

| Variable | Required | Description |
|---|---|---|
| `SLACK_BOT_TOKEN` | ✅ | Bot User OAuth Token (`xoxb-...`) from OAuth & Permissions |
| `SLACK_APP_TOKEN` | ✅ | App-Level Token (`xapp-...`) from Socket Mode settings |
| `SLACK_CHANNEL_ID` | ✅ | Target channel ID (e.g. `C0XXXXXXXXX`) — right-click channel → Copy link |
| `GROQ_API_KEY` | ✅ | Free at [console.groq.com](https://console.groq.com) — no credit card needed |
| `GMAIL_CLIENT_ID` | ⬜ | Google Cloud Console → OAuth 2.0 Client ID |
| `GMAIL_CLIENT_SECRET` | ⬜ | Same credential as above |
| `GMAIL_REFRESH_TOKEN` | ⬜ | One-time OAuth flow — see Gmail setup below |

> Gmail variables are optional. If unset, the morning digest skips the email scan gracefully.

### Slack App Scopes

Under **OAuth & Permissions → Bot Token Scopes**, add:

```
chat:write    app_mentions:read    commands
im:read       im:write             im:history
reactions:write
```

### Slash Commands

Register these under **Slash Commands** in your Slack app settings:

| Command | Usage hint |
|---|---|
| `/focus` | `[minutes]` or `stop` |
| `/budget` | `add [amt] [desc]` · `set [cat] [amt]` · `status` |
| `/trip` | `start [total] [name]` · `spend` · `received` · `status` · `end` |

---

## Gmail OAuth2 (One-Time Setup)

1. Enable **Gmail API** in [Google Cloud Console](https://console.cloud.google.com)
2. Create an **OAuth 2.0 Desktop App** credential
3. Run the auth script once locally to get a refresh token:

```js
// scripts/gmail-auth.js
const { google } = require('googleapis');
const readline   = require('readline');

const oauth2Client = new google.auth.OAuth2(
  'YOUR_CLIENT_ID', 'YOUR_CLIENT_SECRET', 'urn:ietf:wg:oauth:2.0:oob'
);

const url = oauth2Client.generateAuthUrl({
  access_type: 'offline',
  scope: ['https://www.googleapis.com/auth/gmail.readonly'],
});

console.log('Visit:\n', url);
const rl = readline.createInterface({ input: process.stdin });
rl.question('\nPaste code: ', async (code) => {
  const { tokens } = await oauth2Client.getToken(code);
  console.log('Refresh token:', tokens.refresh_token);
  rl.close();
});
```

4. Paste the printed refresh token into `.env` as `GMAIL_REFRESH_TOKEN`

---

## Usage

### Diet tracking

DM the bot directly, or prefix with `ate` in any channel:

```
2 roti, 1 bowl dal, 1 bowl sabzi
ate 150g chicken rice salad
3 idli, 1 bowl sambar, filter coffee
```

The bot replies instantly with a full macro breakdown and running daily total. Vague inputs like `"I ate"` trigger a format hint rather than an API call.

### Focus timer

```
/focus 90       → 90-minute session, Slack ping when done
/focus 25       → Pomodoro block
/focus stop     → Cancel and see elapsed time
```

### Budget tracker

```
/budget add 150 maggi lunch          → logs ₹150 under food
/budget add 300 metro transport
/budget set trip 4000                → override Trip allocation to ₹4000 for this month
/budget set savings 3000
/budget status                       → full breakdown with progress bars
```

Default monthly allocations (all overridable except Claude Pro):

| Category | Default | Fixed? |
|---|---|---|
| Claude Pro | ₹1,700 | ✅ |
| Trip | ₹2,000 | — |
| Personal | ₹800 | — |
| Savings | ₹2,500 | — |
| **Total** | **₹7,000** | |

### Trip budget

```
/trip start 6000 Lansdowne           → new trip, ₹6000 budget
/trip spend 550 bus ticket
/trip spend 300 food
/trip received 150 Rahul             → Rahul paid you back
/trip status                         → remaining = 6000 - 850 + 150 = ₹5300
/trip end                            → final summary
```

---

## Oracle Cloud Deployment

```bash
# On the VM (Ubuntu 22.04)
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt-get install -y nodejs
sudo npm install -g pm2

git clone https://github.com/yourusername/SlackBot.git ~/SlackBot
cd ~/SlackBot && npm ci --omit=dev

cp .env.example .env && nano .env   # fill in secrets

mkdir -p logs data
pm2 start ecosystem.config.js --env production
pm2 save
pm2 startup   # run the printed sudo command to enable on boot
```

```bash
# Useful commands
pm2 logs slack-bot          # live logs
pm2 logs slack-bot --lines 50
pm2 restart slack-bot
```

---

## Built by

This project is my personal **productivity operating system** — built to solve real daily friction: forgetting class times, losing track of what I ate, overspending on trips, and context-switching during study sessions. Everything runs autonomously on a free Oracle Cloud VM and costs ₹0 to host.

> If you're building something similar or want to talk about the architecture, reach out.
