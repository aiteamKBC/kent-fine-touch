# Deploying on Hostinger (OpenLiteSpeed): React build + Django

This guide is for whoever sets up the live server. The site needs no Node.js process at runtime. Node is used only on your machine, or once on the server, to build the React files.

## What runs where

```
OpenLiteSpeed (one domain, HTTPS)
├── /assets/  /brand/  /fonts/  /home/   static files from frontend/dist (OpenLiteSpeed serves them)
├── /static/                             Django admin's CSS/JS (backend/staticfiles)
└── everything else                      Django through LSAPI (backend/kent/wsgi.py)
```

Django answers every API (`/api/...`), every uploaded file, `robots.txt`, `sitemap.xml` and every page URL. For a page URL it returns `frontend/dist/index.html`, with the page's title, description and image already filled in. Do **not** let OpenLiteSpeed serve `index.html` itself.

## 1. Files on the server

```
/home/<user>/kent/                 the repository (git clone or uploaded copy)
/home/<user>/kent/backend/.venv/   Python virtual environment
/home/<user>/kent/frontend/dist/        the React build (step 3)
/home/<user>/kent-data/            uploads that must survive deploys (step 2)
```

## 2. Python and Django

```bash
cd ~/kent/backend
python3 --version                      # development and the locked packages use Python 3.13
python3 -m venv .venv
.venv/bin/pip install -r requirements.lock.txt
.venv/bin/pip install wsgi-lsapi        # OpenLiteSpeed's Python bridge
```

Create `backend/.env` on the server; `backend/.env.example` lists every setting. These are the ones the live site needs:

| Setting | Live value |
| --- | --- |
| `KENT_DEBUG` | `false` |
| `DJANGO_SECRET_KEY` | 50+ random characters |
| `DJANGO_ALLOWED_HOSTS` | the domain, e.g. `example.com,www.example.com` |
| `KENT_SITE_URL` | `https://example.com` (canonical links, sitemap) |
| `KENT_SSL_REDIRECT` | `true` |
| `KENT_ADMIN_PATH` | a less guessable path for Django's admin |
| `DATABASE_URL` | the Neon pooled connection string |
| `KENT_WEB_DIST` | `/home/<user>/kent/frontend/dist` (the default when the build is at `frontend/dist`) |
| `KENT_UPLOADS_DIR` | `/home/<user>/kent-data/uploads` |
| `KENT_MEDIA_STORAGE`, `KENT_SUPABASE_URL`, `KENT_SUPABASE_SECRET_KEY` | when media lives in Supabase Storage |
| `EMAIL_*`, `DEFAULT_FROM_EMAIL` | the mailbox that sends codes |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | optional |
| `PAYMOB_*` | when payments are switched on |

Leave `KENT_SERVE_WEB_BUILD` and `KENT_DATA_DIR` unset: OpenLiteSpeed serves the build, and `KENT_DATA_DIR` is for tests only.

Then:

```bash
.venv/bin/python manage.py migrate
.venv/bin/python manage.py collectstatic --noinput
.venv/bin/python manage.py check --deploy
```

### Photos, files and the video

They are not in Git, so the server needs them separately. Choose one:

- **Supabase Storage** (`KENT_MEDIA_STORAGE=supabase`, the plan for the live site): nothing to copy to the server. On the development machine, with the Supabase settings in `backend/.env`, run `npm run media:sync-supabase` before going live, then `npm run media:sync-supabase -- --check`.
- **The server's disk** (`KENT_MEDIA_STORAGE` unset): copy these from the development machine to the same places in `/home/<user>/kent/`: `database/media/` (product photos) and, from `database/local/`, `media.json`, `uploads/` (or to `KENT_UPLOADS_DIR`), `review-files/`, `order-files/` and `home-videos/`. Do not copy the rest of `database/local/`. Back these folders up: deleting the repository folder deletes them.

### Unpaid card orders

Once Paymob is on, add a cron job (every 15 minutes) that returns the stock of card orders nobody paid:

```
*/15 * * * * cd /home/<user>/kent/backend && .venv/bin/python manage.py expire_paymob_checkouts
```

## 3. The React build

Build on your machine and upload `frontend/dist/`, or build on the server if Node is available there:

```bash
npm ci
npm run frontend:build          # writes frontend/dist/
```

The build holds no secret and no setting, so the same build works on any server.

## 4. OpenLiteSpeed virtual host

In the OpenLiteSpeed WebAdmin (port 7080), open the virtual host for the domain:

**General**
- Document Root: `/home/<user>/kent/frontend/dist/`
- Enable HTTPS (Listeners → SSL; Hostinger's panel can issue the certificate).

**Contexts**, in this order:

1. Static contexts. For each of `/assets/`, `/brand/`, `/fonts/` and `/home/`, add a **Static** context:
   - URI: `/assets/` (then `/brand/`, `/fonts/`, `/home/`)
   - Location: `/home/<user>/kent/frontend/dist/assets/` (and so on)
   - Extra headers for `/assets/` only: `Cache-Control: public, max-age=31536000, immutable`. The file names there change with every build. The other folders keep their names, so give them a short cache, or none.
2. Static context for Django's admin files:
   - URI: `/static/`
   - Location: `/home/<user>/kent/backend/staticfiles/`
3. **App Server** context for Django:
   - URI: `/`
   - Location: `/home/<user>/kent/backend/`
   - Binary Path: `/home/<user>/kent/backend/.venv/bin/lswsgi`
   - Application Type: `WSGI`
   - Startup File: `kent/wsgi.py`
   - Environment: `PYTHONPATH=/home/<user>/kent/backend` (Django reads the rest from `backend/.env`)

**Rewrite**: leave it off. The contexts above already send everything outside the static folders to Django.

**Upload size**: under Server Configuration → Tuning, set "Max Request Body Size" to at least the largest upload allowed (the home video limit), or uploads fail before they reach Django.

Restart OpenLiteSpeed (Actions → Graceful Restart) after each change.

## 5. Check the live site

- `https://example.com/` sends you to `/ar` and the home page loads.
- View the page source of a product page: it shows that product's `<title>`.
- `https://example.com/robots.txt` answers `Disallow: /` (indexing is switched off in code for now).
- `https://example.com/kent_admin` shows the staff sign-in, and signing in works. This checks cookies and HTTPS.
- `https://example.com/assets/` files arrive with the long cache header.

## When something goes wrong

**Errors:** visitors see a plain error page. The details go to OpenLiteSpeed's error output, usually `/usr/local/lsws/logs/stderr.log`.

**The browser says "too many redirects":** something in front of OpenLiteSpeed (a CDN or proxy) handles HTTPS and passes plain HTTP on, so Django keeps redirecting. Have it connect to the server over HTTPS ("Full (strict)" in Cloudflare). Do not just turn `KENT_SSL_REDIRECT` off: Google sign-in would then get an `http://` address.

If every form answers "forbidden", Django sees a different host name from the one in the browser's address bar, so its same-site check refuses the request. Open the site by the exact name listed in `DJANGO_ALLOWED_HOSTS`. If sign-in seems to work but you stay signed out, the site was opened over `http://`: the session cookies are sent only over HTTPS.

## Updating the site

```bash
git pull                                   # or upload the changed files
backend/.venv/bin/pip install -r backend/requirements.lock.txt
backend/.venv/bin/python backend/manage.py migrate
backend/.venv/bin/python backend/manage.py collectstatic --noinput
npm ci && npm run frontend:build                # only when frontend/ changed
```

Then restart OpenLiteSpeed so Django loads the new code. Django picks up a new `index.html` on its own.
