# Money Tracker

A simple family expense tracker, installed on phones as a web app.
FastAPI and SQLite behind a React frontend. See [PLAN.md](PLAN.md) and [IDEAS.md](IDEAS.md).

## Setup

Needs Python 3.11+ and Node.js 20.19+.

```bash
python3 -m venv .venv
.venv/bin/pip install -r requirements-dev.txt
cp .env.example .env                  # settings
cp seed.example.toml seed.local.toml  # starting accounts and categories
cd frontend && npm install && npm run build
```

`.env`, `seed.local.toml` and the database are private and ignored by Git.
The seed file is only read while the database is empty.

## Development

Set `DEV_USER_EMAIL` in `.env`, then run in two terminals:

```bash
.venv/bin/uvicorn app:app --host 127.0.0.1 --port 5001 --reload
cd frontend && npm run dev
```

Checks:

```bash
.venv/bin/python -m pytest
cd frontend && npm test && npm run lint && npm run build
```

## Deployment

1. In Cloudflare Zero Trust, create a self-hosted Access application for the hostname, with a policy that allows only the family's emails.
2. In that application, add a public path override for `/public/*`. Phones fetch the app icon and name without logging in.
3. Put the team domain (`<team>.cloudflareaccess.com`) and the first application's AUD tag in `.env`. Leave `DEV_USER_EMAIL` empty.
4. Install `deploy/money-tracker.service` in `/etc/systemd/system/`, replacing `YOUR_USER`, then enable and start it.
5. Only then, add the hostname to the Cloudflare Tunnel, pointing to `http://localhost:5001`.

The backend listens on localhost only and checks the Access login on every API request.
