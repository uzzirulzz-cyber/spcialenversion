# LeadPulse21 CRM comparison

Repaired Django REST + React comparison module for seven CRMs. The supplied data is reference material, not verified current pricing or integration availability. This module compares products; it does not extract WhatsApp contacts or connect CRM accounts.

## Requirements

Python 3.12+ and Node.js 22+. SQLite is the default database. No API key is required.

## Start the backend

From the extracted `leadpulse21` directory:

```bash
cp .env.example .env
cd backend
python -m venv venv
source venv/bin/activate
# Windows PowerShell: .\venv\Scripts\Activate.ps1
pip install -r requirements.lock.txt
python manage.py migrate
python manage.py loaddata crm_comparison
python manage.py runserver
```

The included initial migration creates the comparison table. `loaddata` loads all seven CRM rows. To edit them, run `python manage.py createsuperuser`, then sign in at http://localhost:8000/admin/. No administrator credentials are shipped.

## Start the frontend

In a separate terminal, from `leadpulse21`:

```bash
cd frontend
npm ci
npm start
```

Open http://localhost:3000. The development server proxies `/api` to Django at `127.0.0.1:8000`. List and detail views both use the API; there is no silent static-data fallback.

Production frontend build: `npm run build` produces `frontend/dist`. Set `VITE_API_URL` at build time if the backend has a different HTTPS origin, then configure the backend's `CORS_ALLOWED_ORIGINS`. Static hosting must serve `index.html` for frontend routes such as `/crm/zoho-crm`.

## API

All comparison routes are read-only. Writes return 405; authenticated edits belong in the Django admin.

| Route | Purpose |
| --- | --- |
| `/api/v1/crm-comparison/` | Paginated list |
| `/api/v1/crm-comparison/<id>/` | Detail |
| `/api/v1/crm-comparison/popular/` | Popular subset |
| `/api/v1/crm-comparison/free_tier/` | Explicit free-tier flag; excludes trials |
| `/api/v1/crm-comparison/whatsapp_supported/` | Explicit supplied support flag |
| `/api/v1/crm-comparison/categories/` | Distinct categories |

List and subset routes accept `search`, `category`, `pricing_model`, `is_popular`, `has_free_tier`, `supports_whatsapp`, `ordering` (`crm_name`, `category`, or descending with `-`) and `page`. List-shaped responses consistently use `count`, `next`, `previous` and `results`.

The supplied dataset marks all seven platforms as supporting some form of WhatsApp integration, including third-party/API options. This is not a claim of native support or a tested connection. Five supplied records have a free-tier flag; trial-only products are excluded.

## Data and database

- `crm-comparison-data.json`: normalized supplied comparison records.
- `backend/crm/fixtures/crm_comparison.json`: Django fixture with valid app label and timestamps.
- `backend/crm/migrations/0001_initial.py`: application database migration.
- `database/crm_comparison_schema.sql`: independently tested SQLite schema + seven seed inserts.
- `database/crm_comparison_postgresql.sql`: PostgreSQL reference schema; not tested against a live PostgreSQL server.

Use Django migrations/fixtures for the application. The SQL scripts are alternative reference setups; do not run them over an already migrated application database. The included backend configuration uses SQLite. A PostgreSQL deployment additionally needs the driver and its own Django database settings.

## Checks

```bash
cd backend
python manage.py check
python manage.py makemigrations --check --dry-run
python manage.py test crm
cd ../frontend
npm run build
```

Eight backend tests cover fixture loading, detail/404, search and ordering, category filtering, subset actions, explicit WhatsApp/free-tier flags, category uniqueness and rejected public writes. Browser checks cover list/filter/search/detail flow and responsive layout.

## Deployment configuration

For a separately hosted Django service, set `DEBUG=False`, a unique strong `SECRET_KEY`, correct `ALLOWED_HOSTS` and HTTPS frontend origins. Place a production WSGI/ASGI server behind HTTPS, configure static files and database backups, and retain secure cookie settings. This archive is a tested application package, not a preconfigured production server.

The `.env` loader reads the project-root and backend `.env` files; actual process environment variables take precedence. Development generates a temporary signing key if omitted; production refuses to start without `SECRET_KEY`.

## Existing WhatsApp app integration

The live LeadPulse21 application uses its existing edge runtime. Its CRM comparison tab uses a read-only snapshot of this dataset behind the existing PIN session. It does not execute Django at the edge or expose Django admin. Changes made in a separately hosted Django admin are not automatically synchronized to the deployed snapshot; export and redeploy, or connect that backend explicitly.

Original uploaded files and PDFs were treated as reference data. The unrelated chat-app ZIP and visual-AI PDF are not part of this module. The lead-generator screenshot's source/yield counters were not imported as operational metrics.
