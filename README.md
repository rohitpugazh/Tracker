# Calorie Tracker

A single-user calorie and macro tracker. Log meals from meal-prep recipes or by
hand, and see each day's totals against your active goal profile.

- **Backend:** FastAPI + SQLAlchemy (SQLite by default, PostgreSQL via `DATABASE_URL`)
- **Frontend:** React + TypeScript + Vite + Tailwind CSS

Product requirements live in [`.cursor/rules/requirements.mdc`](.cursor/rules/requirements.mdc).

## Run it

You need Python 3.12+ and Node 20+. Use two terminals.

**Backend** (http://localhost:8000, API docs at `/docs`):

```powershell
cd backend
python -m venv venv
.\venv\Scripts\Activate.ps1          # macOS/Linux: source venv/bin/activate
pip install -r requirements-dev.txt
uvicorn app.main:app --reload
```

**Frontend** (http://localhost:5173):

```powershell
cd frontend
npm install
npm run dev
```

The dev server proxies `/api/*` to the backend, so no CORS setup is needed.
To point it at a backend elsewhere: `API_TARGET=http://host:port npm run dev`.

### PostgreSQL

Tables are created on startup. SQLite (`backend/tracker.db`) is used unless
`DATABASE_URL` is set, e.g. in `backend/.env`:

```
DATABASE_URL=postgresql://user:password@localhost:5432/tracker
```

Plain `postgresql://` URLs are mapped onto the installed psycopg 3 driver.

## Tests and checks

In `backend/`:

```powershell
python -m pytest        # API tests against an isolated in-memory database
```

In `frontend/`:

```powershell
npm test                # unit tests (vitest)
npm run lint            # oxlint
npm run build           # type-check + production build
```

## How it works

| Page | What it does |
|------|--------------|
| **Day** (`/?date=YYYY-MM-DD`) | Calendar picker (days with meals are dotted), meals grouped by Breakfast/Lunch/Dinner/Snacks, day totals with a meter per macro against the active goal and how much is left or over. |
| **Recipes** (`/recipes`) | Meal-prep batches: servings, macros per serving (or enter whole-batch totals and they're divided for you), and a free-text ingredients box that takes a pasted list or a URL. |
| **Goals** (`/goals`) | Named target profiles; one is active at a time. The first one you create becomes active automatically. |

Logging a meal either picks a recipe and a number of servings, or takes a name,
macros per serving and a quantity. The entry's totals are always stored on the
log row itself, so editing or deleting a recipe never changes past days.
Changing an entry's servings later rescales its stored macros.

### API at a glance

| Method & path | Purpose |
|---------------|---------|
| `GET/POST /goal-profiles/`, `GET/PATCH/DELETE /goal-profiles/{id}` | Goal profile CRUD |
| `PATCH /goal-profiles/{id}/activate` | Make a profile the only active one |
| `GET/POST /recipes/`, `GET/PATCH/DELETE /recipes/{id}` | Recipe CRUD |
| `GET /meal-logs/?date=`, `POST /meal-logs/`, `GET/PATCH/DELETE /meal-logs/{id}` | Meal log CRUD (recipe or manual mode) |
| `GET /summary/?date=` | One day: meals, totals, active goal, deltas (positive = over) |
| `GET /summary/days?start=&end=` | Per-day totals for days with entries (calendar) |

## Not done yet

From the requirements backlog:

- **Copy day:** copy all meals from one day to another.
- **AI macro calculator:** fill a recipe's macros from its ingredients text or URL.

Schema changes are currently picked up by `create_all`, which only creates
missing tables. Switch to Alembic migrations (already in `requirements.txt`)
before changing existing columns.
