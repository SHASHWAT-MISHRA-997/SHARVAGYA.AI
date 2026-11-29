# SHARVAGYA.AI — Production Deployment

SHARVAGYA.AI runs as one Docker Compose stack on a single Linux server. Production uses the
same `docker-compose.yml` as local development plus a small override,
`docker-compose.prod.yml`, that adds HTTPS and removes development-only wiring.

```
Internet ──443/80──▶ Caddy (HTTPS, auto certificates)
                       │
                       ▼
                     nginx (rate limits, security headers, CSP)
                    ╱                ╲
             frontend (Next.js)    backend (FastAPI) ──▶ PostgreSQL 16
                                      │   ╲──────────▶ Redis 7
                                      │
                         Celery worker + beat (official feed sync every 2 min)
                                      │
                         Groq API (optional)  ·  Ollama llama3.2:3b (offline)
```

Only Caddy is reachable from the internet. Every other service listens on the private Docker
network.

## What production changes

| | Local (`docker-compose.yml`) | Production (`+ docker-compose.prod.yml`) |
|---|---|---|
| Entry point | nginx on `http://localhost:8080` | Caddy on ports 80/443 with Let's Encrypt; nginx not published |
| Backend / Celery / frontend | Built locally; backend code mounted from `./backend` | Published images `shashwatmishra062/sharvagya-backend` and `sharvagya-frontend` at `SHARVAGYA_VERSION`; nothing is built on the server |
| `APP_ENV` | `development` | `production` (API docs off, startup safety checks on) |
| Client IP for rate limits | Direct connection | Real visitor IP from Caddy (`nginx/production/real-ip.conf`) |
| Mailpit (test inbox) | `127.0.0.1:8025` | Internal only; use a real SMTP provider |
| Restarts | Some services | All services `unless-stopped` |

## 1. Server requirements

- A Linux server (Ubuntu 22.04/24.04 or similar) with a public IP address.
- Docker Engine with the Compose plugin **v2.24 or newer** (the override uses `!reset`).
  Check with `docker compose version`.
- Memory: roughly 8 GB RAM when the offline Ollama model is used; about 4 GB is enough when
  Groq is the only AI engine. 20 GB of free disk space.
- A domain name, for example `app.example.com`, with a DNS **A record** pointing to the server.
- Firewall: allow inbound TCP 22 (SSH), 80 and 443, plus UDP 443 (HTTP/3). Block everything else.

## 2. Get the code

```bash
git clone https://github.com/SHASHWAT-MISHRA-997/SHARVAGYA.AI.git
cd SHARVAGYA.AI
cp .env.example .env
chmod 600 .env
```

## 3. Configure `.env`

`.env` holds every secret. It is git-ignored and excluded from Docker images. Never commit it
or paste it anywhere.

Generate strong values:

```bash
python3 -c "import secrets; print(secrets.token_urlsafe(64))"   # JWT_SECRET_KEY
python3 -c "import secrets; print(secrets.token_urlsafe(32))"   # POSTGRES_PASSWORD, REDIS_PASSWORD
```

Set at least these (replace `app.example.com` with your domain):

| Variable | Production value |
|---|---|
| `SHARVAGYA_DOMAIN` | `app.example.com` |
| `SHARVAGYA_VERSION` | Image version to run, for example `2026.11.29` or `sha-ea5afed`. Pin a version; `latest` is the default |
| `POSTGRES_PASSWORD` | Random value; use the same value inside `DATABASE_URL` and `DATABASE_URL_SYNC` |
| `REDIS_PASSWORD` | Random value; use the same value inside `REDIS_URL` |
| `JWT_SECRET_KEY` | Random 64+ character value |
| `FRONTEND_URL` | `https://app.example.com` (used in password-reset emails; must be HTTPS) |
| `ALLOWED_HOSTS` | `["app.example.com"]` (no `localhost`, `127.0.0.1` or `*`) |
| `BACKEND_CORS_ORIGINS` | `["https://app.example.com"]` |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM` | Your email provider's SMTP settings |
| `GOOGLE_CLIENT_ID`, `NEXT_PUBLIC_GOOGLE_CLIENT_ID` | Your Google OAuth client ID (same value in both) |
| `GROQ_API_KEY` | Optional. Without it the assistant uses Ollama, then the local fallback |
| `AI_CHAT_PROVIDER_ORDER` | `groq,ollama,local` (default) |

In production the backend refuses to start if `JWT_SECRET_KEY` is still the placeholder,
`APP_DEBUG` is true, `FRONTEND_URL` is not HTTPS, or `ALLOWED_HOSTS` contains a local or
wildcard host. A failed start is shown in `docker compose logs backend`.

The frontend always calls the API on its own domain (`/api/v1`, set in `docker-compose.yml`),
so no frontend URL needs to be configured.

## 4. Google sign-in

In Google Cloud Console → **APIs & Services → Credentials**, open the OAuth 2.0 client and add
`https://app.example.com` under **Authorized JavaScript origins**. Keep
`http://localhost:8080` there too if you also run the app locally. Without this, Google
rejects the sign-in with "The given origin is not allowed for the given client ID".

The client ID is public and is compiled into the frontend image when it is built. The
published `sharvagya-frontend` image contains the SHARVAGYA.AI client ID, so the
`NEXT_PUBLIC_GOOGLE_CLIENT_ID` value in `.env` does not change it. To use a different
client ID, build and push your own frontend image (step 9).

## 5. Start the stack

```bash
docker compose -f docker-compose.yml -f docker-compose.prod.yml pull
docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d
```

`pull` downloads the published images for `SHARVAGYA_VERSION`; nothing is compiled on the
server. The first start creates the database tables automatically. Caddy
requests the HTTPS certificate as soon as the domain resolves to the server, which usually
takes a few seconds.

To avoid repeating both `-f` flags, set them once per shell session:

```bash
export COMPOSE_FILE=docker-compose.yml:docker-compose.prod.yml
docker compose ps
```

The commands below assume `COMPOSE_FILE` is set.

## 6. Install the offline AI model

```bash
docker compose exec ollama ollama pull llama3.2:3b
```

This is needed once; the model is stored in the `ollama_data` volume. Skip it if you rely only
on Groq; the assistant then falls back to its built-in answers when Groq is unavailable.

## 7. Verify

```bash
docker compose ps                                   # every service "running" / "healthy"
curl -s https://app.example.com/api/v1/health       # {"status":"ok", ...}
curl -sI http://app.example.com | head -3           # 308 redirect to HTTPS
curl -sI https://app.example.com/login | grep -i strict-transport-security
docker compose logs --tail=50 celery-worker         # feed sync running, no errors
```

Then in a browser:

- [ ] Create an account, sign out, sign in again
- [ ] Forgot password → email arrives → reset link works once only
- [ ] Google sign-in completes
- [ ] Dashboard shows live events within a few minutes; map tiles load
- [ ] "Open official source" and "Open in Google Maps" open the correct pages
- [ ] Language switch changes every page
- [ ] AI assistant answers with sources

## 8. Update to a new version

Set the new `SHARVAGYA_VERSION` in `.env`, then:

```bash
git pull                     # nginx, Caddy and Compose files
docker compose pull
docker compose up -d
docker image prune -f
```

Data in the Postgres, Redis, Ollama and Caddy volumes is kept across updates. To roll back,
set the previous `SHARVAGYA_VERSION` and run the same commands.

## 9. Publish a new version (maintainer)

**Automatic (GitHub Actions).** Every push to `master` runs the backend tests, then builds both
images and pushes them to Docker Hub tagged `latest`, `YYYY.MM.DD` and `sha-<commit>`
(`.github/workflows/docker-image.yml`). Pull requests only test and build. One-time setup in
GitHub → **Settings → Secrets and variables → Actions**:

| Kind | Name | Value |
|---|---|---|
| Secret | `DOCKERHUB_USERNAME` | `shashwatmishra062` |
| Secret | `DOCKERHUB_TOKEN` | A Docker Hub access token with *Read & Write* scope (Docker Hub → Account settings → Personal access tokens). Never your password |
| Variable | `NEXT_PUBLIC_GOOGLE_CLIENT_ID` | The public Google OAuth client ID compiled into the frontend |

The `sha-<commit>` tag is unique to each commit; use it for `SHARVAGYA_VERSION` when you need
an exact build. Date tags are overwritten by later pushes on the same day.

**Free, from your own PC (no GitHub Actions needed).** With Docker Desktop running and
`docker login` done as the image owner, from a clean checkout:

```powershell
.\scripts\publish-images.ps1 -DryRun   # build, test and secret-check only
.\scripts\publish-images.ps1          # same, then push latest, yyyy.MM.dd and sha-<commit>
```

The script builds both images, runs the backend tests inside the built image, refuses to
continue if either image contains a `.env` file or a key-like value, pushes the three tags,
and prints the Docker Hub digests. The frontend build reads `NEXT_PUBLIC_GOOGLE_CLIENT_ID`
from `.env`. If Windows blocks the script, run it once with
`powershell -ExecutionPolicy Bypass -File .\scripts\publish-images.ps1`.

## 10. Backups

The database is the only data that cannot be recreated. Back it up daily:

```bash
docker compose exec -T postgres sh -c 'pg_dump -U "$POSTGRES_USER" -Fc "$POSTGRES_DB"' \
  > "backup-$(date +%F).dump"
```

Restore into a running stack:

```bash
docker compose exec -T postgres sh -c 'pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --clean --if-exists' \
  < backup-YYYY-MM-DD.dump
```

Keep backups off the server and keep `.env` with them in a safe place. Without the same
`JWT_SECRET_KEY`, existing sessions are signed out, but no data is lost.

## 11. Operations

| Task | Command |
|---|---|
| Follow logs | `docker compose logs -f backend celery-worker` |
| Restart one service | `docker compose restart backend` |
| Stop everything | `docker compose down` (volumes are kept) |
| Rotate a secret | Edit `.env`, then `docker compose up -d` |
| Rotate the Groq key | Create a new key at console.groq.com, update `GROQ_API_KEY`, `docker compose up -d backend`, then delete the old key |
| Disk usage | `docker system df` |

## 12. Security notes

- Only Caddy is exposed. nginx adds the security headers and Content-Security-Policy, and rate
  limits per visitor IP (API 30 req/s, sign-in 5 req/s). The backend adds its own Redis-backed
  limits.
- Postgres and Redis require passwords and are never published.
- API docs (`/api/v1/docs`) are disabled in production.
- The service worker caches only the offline page, never live data or API responses.
- Run `pip-audit -r backend/requirements.txt` and `npm audit` in `frontend/` before each
  release.

## 13. Troubleshooting

| Symptom | Cause and fix |
|---|---|
| Browser shows a certificate error | DNS does not point to the server yet, or ports 80/443 are blocked. Check `docker compose logs caddy`. |
| `backend` keeps restarting | A production safety check failed; read `docker compose logs backend`. |
| `400 Invalid host header` | The domain is missing from `ALLOWED_HOSTS`. |
| Everyone gets `429 Too Many Requests` | A proxy sits in front of nginx but the stack was started without `docker-compose.prod.yml`, so nginx sees one IP for all visitors. Start it with the override (step 5). |
| Google sign-in fails with "origin is not allowed" | Add the domain to the OAuth client's JavaScript origins (step 4). |
| Password-reset email never arrives | Wrong SMTP settings; check `docker compose logs backend`. |
| Assistant answers slowly | Groq key missing or rate-limited, and Ollama runs on CPU. Add `GROQ_API_KEY` or use a server with more CPU cores. |
| No events on the dashboard | `docker compose logs celery-worker celery-beat`; the server needs outbound HTTPS to the official feeds. |

## Microsoft Store

Once the app runs on its HTTPS domain it can be packaged for the Microsoft Store. See
[`store/README.md`](store/README.md).
