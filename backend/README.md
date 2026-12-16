# Kent Fine Touch backend (Django)

Django + Django REST Framework. Owns the database, every API, sign-in, files and each page's head; the React app in `frontend/` is the only client, on the same site.

## Setup (Windows)

```powershell
cd backend
python -m venv .venv
.venv\Scripts\python.exe -m pip install -r requirements.lock.txt
copy .env.example .env        # then fill it in (see .env.example)
cd ..
npm.cmd run backend:migrate   # create/upgrade the database
npm.cmd run dev               # Django on 8000 + React on 3000
npm.cmd run backend:test
```

## Database

- `DATABASE_URL` in `backend/.env`: the Neon PostgreSQL connection string (pooled). Empty: SQLite at `database/local/kent.sqlite3` (ignored by Git).
- `manage.py test` always uses its own temporary SQLite database, never Neon.

## Configuration

Every setting is listed, with no real values, in [.env.example](.env.example). The live server's setup is in [documentation/DEPLOY_OPENLITESPEED.md](../documentation/DEPLOY_OPENLITESPEED.md).

## Layout

- `kent/`: settings, the URL table (`urls.py`), every API address (`api_routes.py`), sign-in cookies (`browser_session.py`), who is calling (`auth.py`) and permissions (`permissions.py`; `frontend/src/lib/permissions.ts` mirrors it for the interface).
- `accounts`: staff accounts, invitations, sign-in and the development role preview.
- `catalog`: products, variants, images, collection orders, audit history, storefront replies, the admin's product editor, reviews, home video and contact settings.
- `commerce`: customers, addresses, emailed codes, Google sign-in, the bag, orders, payments (Paymob), messages and the staff History views.
- `files`: uploads and file addresses (`/uploads`, `/order-files`, `/review-images`, `/home-videos`, `/media`), on disk or in Supabase Storage.
- `web`: page addresses: the React build's `index.html` with each page's title, description, image and JSON-LD; `robots.txt` and `sitemap.xml` (indexing is switched off in code until launch).

## Authentication

Django's own signed cookies: `kent-staff` (8 hours, ends on a password change), `kent-customer` (30 days), and `kent-preview` for the development role preview (DEBUG and localhost only). Every POST, PUT and DELETE must come from a page on this site (Origin check), except the Paymob webhook. A view that names no permission is closed.
