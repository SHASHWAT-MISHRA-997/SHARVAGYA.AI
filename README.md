# SHARVAGYA.AI

**Verified global risk intelligence.** SHARVAGYA.AI monitors official sources in real time, turns them into events, risk scores and alerts, and includes an AI assistant that cites its sources and never invents links.

Its core rule: **trust is decided by the real website domain, never by a name.** Any site can call itself "UN News" or "Reuters". Only `news.un.org` and `reuters.com` are treated as those sources. Look-alike and phishing domains (`reuters-news.co`, `cisa-gov.com`, `bbc.co.uk.evil.net`, punycode homographs, `https://real.site@evil.com` tricks) are detected and blocked before they reach the user.

## Product tour

| | |
|---|---|
| ![Sign in](docs/figures/01-login.png) | ![Create account](docs/figures/02-register.png) |
| **Sign in:** Google or email | **Create account** |
| ![Dashboard](docs/figures/04-dashboard-home.png) | ![Events](docs/figures/05-events.png) |
| **Dashboard** | **Events and live map** |
| ![Alerts](docs/figures/06-alerts.png) | ![Analytics](docs/figures/07-analytics.png) |
| **Alerts** | **Analytics** |
| ![Manage](docs/figures/08-manage.png) | ![Reset password](docs/figures/03-forgot-password.png) |
| **Manage, languages and live sync** | **Password reset** |
| ![AI assistant](docs/figures/10-assistant.png) | ![About](docs/figures/09-about.png) |
| **AI assistant** checking a look-alike link | **About** |

Live at **https://sharvagyaai.cloud**.

## What it does

- **Verified sources only.** The background crawler reads official feeds (UN News, CISA, GDACS, USGS) concurrently. Every feed and every article link must sit on a verified official domain. Items older than 30 days are dropped, so stale news is never shown as current.
- **Anti-phishing.** A domain-trust engine (`backend/app/core/domain_trust.py`) classifies each link as *official*, *trusted media*, *reference*, *unverified* or *suspicious*. Suspicious links are never shown as sources, and the browser refuses any link that isn't plain `https`.
- **Honest AI assistant.** The assistant ranks official sources first, drops look-alike sites, labels unverified sources, and is instructed never to write or guess a URL itself.
- **Alerts, analytics, risk scores and watchlists** for each organisation workspace.

## Architecture

```mermaid
flowchart LR
    U[Browser / installed app] --> N[Nginx :8080<br/>rate limits · security headers]
    N --> F[Next.js 15 frontend]
    N --> B[FastAPI backend]
    B --> P[(PostgreSQL)]
    B --> R[(Redis<br/>shared rate limits · queue)]
    B --> O[Ollama or cloud AI]
    R --> W[Celery worker]
    R --> S[Celery beat<br/>scheduled crawling]
```

Only Nginx is published to the host. PostgreSQL, Redis, Ollama and the backend are reachable only inside the Docker network.

## Tech stack

- **Frontend:** Next.js 15, React 19, TypeScript, Framer Motion, Recharts, Leaflet
- **Backend:** FastAPI, SQLAlchemy (async), Pydantic, Celery
- **Data:** PostgreSQL 16, Redis 7
- **Infra:** Docker Compose, Nginx
- **Sign-in:** email and password (bcrypt), Google Sign-In

## Run it locally

You need Docker Desktop and Git.

```bash
git clone https://github.com/SHASHWAT-MISHRA-997/SHARVAGYA.AI.git
cd SHARVAGYA.AI
cp .env.example .env        # then replace every CHANGE_ME value
docker compose up -d --build
```

| URL | What |
|---|---|
| http://localhost:8080 | The app |
| http://localhost:8025 | Mailpit test inbox (password-reset emails while developing) |

Generate strong secrets for `.env`:

```bash
python -c "import secrets; print(secrets.token_urlsafe(64))"   # JWT_SECRET_KEY
python -c "import secrets; print(secrets.token_urlsafe(24))"   # POSTGRES_PASSWORD
```

### Google Sign-In

1. In Google Cloud Console, open **APIs & Services → Credentials** and select your OAuth 2.0 Web client.
2. Add every origin you use under **Authorised JavaScript origins**, for example `http://localhost:8080` and your production `https://` domain.
3. Put the client ID in `.env` as both `GOOGLE_CLIENT_ID` (the backend verifies tokens with it) and `NEXT_PUBLIC_GOOGLE_CLIENT_ID` (compiled into the frontend at build time). Then rebuild: `docker compose up -d --build frontend`.

A client ID is public by design. Never put an OAuth client **secret** in any `NEXT_PUBLIC_*` variable.

### AI assistant engines

The assistant tries engines in this order (`AI_CHAT_PROVIDER_ORDER=groq,ollama,local`):

1. **Groq (optional, fast):** used only when `GROQ_API_KEY` is set. Create a free key at console.groq.com → API Keys, paste it into `.env` as `GROQ_API_KEY=...`, then run `docker compose up -d --force-recreate backend`. When enabled, questions and the relevant verified records are sent to Groq; passwords and login tokens never are.
2. **Ollama, offline:** `llama3.2:3b` runs on your own machine and stays loaded in memory. Install it once with `docker compose exec ollama ollama pull llama3.2:3b`.
3. **Verified records only:** if no model answers in time, the assistant replies using only the matching verified records and their source links. It never guesses.

Questions like "is this link real?" and "what is my name?" are answered instantly by the built-in domain checker and memory, without any model.

## Security

- Shared rate limits through Redis on every API route, with stricter limits on sign-in and password reset, plus per-IP request and connection limits in Nginx.
- Password checks take the same time whether or not the account exists, and run off the event loop.
- Password-reset links are emailed only, never returned by the API. Each link works **once**: it is tied to the current password and expires after 30 minutes. Reset tokens can't be used as login sessions.
- Google tokens are verified for audience, issuer and a genuinely verified email.
- Strict Content-Security-Policy, `X-Frame-Options: DENY`, `nosniff`, `no-store` on API responses, and no server version banners.
- `.env` files are excluded from git **and** from Docker images.
- Dependencies are audited: `npm audit` and `pip-audit` both report 0 known vulnerabilities at the time of this release.

Run the source-verification tests:

```bash
docker compose exec backend sh -c "pip install -q pytest && python -m pytest tests -q"
```

## API quick reference

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/v1/health` | Health check |
| POST | `/api/v1/auth/register` | Create account and workspace |
| POST | `/api/v1/auth/login` | Email sign-in |
| POST | `/api/v1/auth/google` | Google sign-in |
| POST | `/api/v1/auth/forgot-password` | Email a single-use reset link |
| POST | `/api/v1/auth/reset-password` | Set a new password |
| GET | `/api/v1/dashboard` | Dashboard summary |
| GET | `/api/v1/events` | Events |
| GET | `/api/v1/alerts` | Alerts |
| POST | `/api/v1/chat` | AI assistant |

## Install as an app / Microsoft Store

SHARVAGYA.AI is an installable PWA (manifest, service worker and offline page included).
In Edge or Chrome, use **Install app** from the address bar. The Microsoft Store package,
listing text, tile images and screenshots are in [`store/`](store/README.md).

## Troubleshooting

```bash
docker compose ps                     # service status
docker compose logs --tail=200 backend
docker compose up -d --build frontend # rebuild after changing NEXT_PUBLIC_* values
```

- **"Google sign-in is not configured"**: `NEXT_PUBLIC_GOOGLE_CLIENT_ID` was empty when the frontend was built. Set it, then rebuild the frontend.
- **Google popup says "origin not allowed"**: add the exact origin (scheme, host and port) to Authorised JavaScript origins.

## Maintainer

Made by [SHASHWAT MISHRA](https://www.linkedin.com/in/sm980/).
