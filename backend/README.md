# Kent Fine Touch backend (Django)

Django + Django REST Framework. Owns the database and the APIs; the React/Next.js frontend calls it.

## Setup (Windows)

```powershell
cd backend
python -m venv .venv
.venv\Scripts\python.exe -m pip install -r requirements.txt
cd ..
npm.cmd run backend:migrate   # create/upgrade the database
npm.cmd run backend:import    # copy the current local JSON data in (read-only, repeatable)
npm.cmd run backend:dev       # http://127.0.0.1:8000
npm.cmd run backend:test
```

## Database

- Development: SQLite at `database/local/kent.sqlite3` (ignored by Git).
- Target: Neon PostgreSQL. Set `DATABASE_URL=postgresql://…?sslmode=require`, then run `backend:migrate` and `backend:import`. No code changes.

## Configuration

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | Database connection (SQLite default) |
| `KENT_SERVICE_TOKEN` | Shared secret for server-to-server calls from the frontend server (32+ chars). In development it is generated once into `database/local/.service-token` |
| `DJANGO_SECRET_KEY` | Required when `KENT_DEBUG=false` |
| `KENT_DEBUG` | `true` (default) for development |
| `DJANGO_ALLOWED_HOSTS` | Comma-separated hosts (default `127.0.0.1,localhost`) |

## Apps

- `catalog`: products, variants, images (with product/dimension `kind`), collection orders, audit history. The API record matches the frontend `Product` shape; unknown fields are kept in `extra`.
- `commerce`: customers, addresses, orders, order lines (snapshot of what was sold), payments and refunds. The source for the staff History views (not exposed yet).

Authentication: `Authorization: Service <token>` from the frontend server; staff calls add `X-Kent-Staff-Role` (SUPER_ADMIN or ADMIN; EDITOR is rejected). Permissions mirror `frontend/src/lib/permissions.ts`. Production staff and customer authentication will use Django users and sessions.
