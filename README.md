# TaskFlow — Task Manager (PHP / MySQL / React assessment)

A full-stack task manager: **Laravel 12 REST API + MySQL 8** on the backend and a **React 19 SPA** (Vite, Tailwind, axios, React Router) on the frontend.
It includes token auth with refresh tokens, role-based access control, an audit log, Docker, and an AI "describe a task" flow.

![All tasks — admin view](docs/screenshots/tasks-admin.png)

| Task | Status | Where |
|---|---|---|
| 1. Full-stack CRUD (Task Manager) | ✅ Done | `backend/app/Http/Controllers/Api/TaskController.php`, `frontend/src/pages/tasks/*` |
| 2. Auth & authorization | ✅ Done, **plus bonus**: refresh tokens (rotating) and audit logging of admin actions | `AuthController`, `TokenService`, `TaskPolicy`, `EnsureRole`, `ProtectedRoute` |
| 3. DB design & query optimization | ✅ Done: DDL, ER diagram, 4 queries, EXPLAIN ANALYZE, one query tuned 8× | [`docs/DATABASE.md`](docs/DATABASE.md) |
| 4. Docker | ✅ Done: `docker compose up --build`, no manual steps | `docker-compose.yml`, `backend/Dockerfile`, `frontend/Dockerfile` |
| 5. Node.js / PostgreSQL variant | ✅ Done: `GET /api/tasks` ported, run and tested against Postgres | [`node-variant/`](node-variant) |
| 6. Cloud deployment | 📝 Described (not deployed) + CI pipeline implemented | [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md), `.github/workflows/ci.yml` |
| 7. AI feature | ✅ Done: "create a task by describing it" via any OpenAI-compatible API (OpenAI, **Gemini**, Groq…), with an offline fallback | `backend/app/Services/Ai/*`, `frontend/src/pages/tasks/AiTaskCreate.jsx` |


---

## 1. Quick start (Docker — recommended)

```bash
docker compose up --build
```

| URL | What |
|---|---|
| http://localhost:8080 | React app (nginx serves the SPA and forwards `/api/*` to PHP-FPM) |
| http://localhost:8081 | phpMyAdmin (server `db`, user `taskapp` / `taskapp_secret`) |
| localhost:3307 | MySQL from your host |

On first start the backend container runs migrations and seeds demo data automatically.
Every setting has a default, so `.env` is optional. Copy `.env.example` to `.env` to set a stable `APP_KEY`, change ports, or add an AI key.

**Demo accounts**

| Role | Email | Password |
|---|---|---|
| Admin | `admin@example.com` | `Admin@12345` |
| User | `user@example.com` | `User@12345` |

## 2. Manual setup (without Docker)

Requirements: PHP 8.2+ (pdo_mysql), Composer, MySQL 8, Node 20+.

```bash
# Backend
cd backend
composer install
cp .env.example .env          # set DB_DATABASE / DB_USERNAME / DB_PASSWORD
php artisan key:generate
mysql -uroot -e "CREATE DATABASE task_manager CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci"
php artisan migrate --seed
php artisan serve             # http://localhost:8000

# Frontend (second terminal)
cd frontend
cp .env.example .env
npm install
npm run dev                   # http://localhost:5173  (proxies /api → :8000)
```

Run the tests with `cd backend && php artisan test`. They use in-memory SQLite by default; CI runs them against MySQL 8.

---

## 3. Architecture

```
frontend/ (React SPA)                        backend/ (Laravel API)
 ├─ components/layout                         ├─ routes/api.php           ← every endpoint, grouped by middleware
 │   ├─ AppLayout   navbar + sidebar + <Outlet/> main stage
 │   ├─ ProtectedRoute / GuestRoute           ├─ Http/Controllers/Api     ← thin controllers
 ├─ pages/ (Dashboard, tasks/*, admin/*)      ├─ Http/Requests            ← validation (FormRequests)
 ├─ api/client.js   axios + token refresh     ├─ Http/Resources           ← JSON shape
 ├─ api/services.js one function per endpoint ├─ Policies/TaskPolicy      ← row-level authorization
 └─ context/        Auth + Toast              ├─ Services/                ← TokenService, AuditLogger, Ai/*
                                              ├─ Queries/                 ← tuned SQL (UserTaskCountsQuery)
                                              └─ Enums/                   ← TaskStatus, TaskPriority, RoleName
```

* **Every Laravel feature is a JSON API.** The backend renders no HTML, and all `/api/*` errors are JSON.
* **The React shell is shared.** Navbar and sidebar render once; React Router swaps only the main stage. Admin menu items aren't rendered for regular users.
* **Forms go through axios** (`api/services.js`) with client-side validation that mirrors the server rules. Laravel 422 errors are mapped back onto the matching fields.

### API reference

All endpoints are prefixed with `/api`. 🔒 = `Authorization: Bearer <access_token>` required.

| Method | Endpoint | Description | Codes |
|---|---|---|---|
| POST | `/auth/register` | Create account (role is always `user`) and return tokens | 201, 422, 429 |
| POST | `/auth/login` | Return `{ user, access_token, refresh_token, expires_in }` | 200, 401, 422, 429 |
| POST | `/auth/refresh` | **Refresh token** as Bearer. Rotates and returns a new pair | 200, 401, 403 |
| POST | `/auth/logout` 🔒 | Revoke this device's access + refresh token | 204 |
| GET | `/auth/me` 🔒 | Current user | 200, 401 |
| GET | `/tasks` 🔒 | List with filters: `status`, `priority`, `search`, `overdue=1`, `user_id` (admin), `sort`, `direction`, `page`, `per_page` (≤50) | 200, 422 |
| GET | `/tasks/summary` 🔒 | Counts by status, overdue, due today (scoped to the caller) | 200 |
| POST | `/tasks` 🔒 | Create. `user_id` (assign to someone else) is admin-only | 201, 403, 422 |
| GET | `/tasks/{id}` 🔒 | Show | 200, 403, 404 |
| PUT/PATCH | `/tasks/{id}` 🔒 | Update (partial allowed) | 200, 403, 404, 422 |
| PATCH | `/tasks/{id}/status` 🔒 | Quick status change | 200, 403, 422 |
| DELETE | `/tasks/{id}` 🔒 | Delete | 204, 403, 404 |
| POST | `/ai/parse-task` 🔒 | `{ text }` → task **draft** (nothing saved) | 200, 422, 429 |
| GET | `/admin/users` 🔒👑 | Users with task counts per status | 200, 403 |
| GET | `/admin/users/options` 🔒👑 | `id, name, email` for the owner dropdown | 200, 403 |
| PATCH | `/admin/users/{id}/role` 🔒👑 | `{ role: admin \| user }` (audited; can't demote yourself) | 200, 403, 422 |
| GET | `/admin/audit-logs` 🔒👑 | Paginated audit trail, `?action=` | 200, 403 |

👑 = admin only.

---

## 4. Authentication & authorization (Task 2)

**Passwords.** The `User` model uses Laravel's `hashed` cast, which calls `password_hash()` (bcrypt). Login uses `Hash::check()`, which calls `password_verify()`.
Login also runs a dummy hash check when the email doesn't exist, so response timing doesn't reveal which accounts are registered. `Hash::needsRehash()` upgrades old hashes on login.

**Tokens (Laravel Sanctum, with an access/refresh split I built on top):**

| | Access token | Refresh token |
|---|---|---|
| Ability | `access` | `refresh` |
| Lifetime | 60 min (`ACCESS_TOKEN_TTL`) | 7 days (`REFRESH_TOKEN_TTL`) |
| Accepted by | every API route (`abilities:access`) | only `/auth/refresh` (`abilities:refresh`) |

* Tokens are stored as **sha256 hashes**, never in plain text.
* **Rotation:** each refresh revokes the used refresh token and its access token, then issues a new pair. A stolen refresh token stops working as soon as it's used once.
* **Expiry:** Sanctum rejects expired tokens with 401. A daily scheduled `sanctum:prune-expired` job deletes them.
* **Logout** revokes only that device's pair. Both tokens of a pair share a pair id in their name.
* **The SPA** (`api/client.js`) catches a 401, makes one shared refresh call (parallel requests wait on it), and retries the original request. If the refresh fails, it clears the session and sends the user to `/login`.

**Authorization has three layers:**

1. `auth:sanctum` → **401** when the token is missing, invalid or expired.
2. `role:admin` middleware (`EnsureRole`) on `/api/admin/*` → **403** for non-admins.
3. `TaskPolicy` → **403** when a user touches another user's task. List queries apply `Task::visibleTo($user)` in SQL, so a user can never page into other users' rows. Sending `user_id` is ignored for listing and returns 403 for assigning.

**React side:** `ProtectedRoute` redirects guests to `/login` and sends them back to the page they asked for after login. `ProtectedRoute role="admin"` shows a 403 screen, and admin-only menu items aren't rendered. This is UX only; the API enforces everything.

**Bonus — audit log:** when an admin creates, edits, re-assigns, changes the status of, or deletes **another user's** task, or changes a role, a row goes into `audit_logs` with a before/after diff and the IP address. Admins can view it at *Audit log*.

**Other hardening:** login locks for a minute after **5 failed attempts** per email+IP. Only failures count and a successful login resets the counter, like Laravel Breeze. On top of that there's a 30/min per-IP cap on login. Registration is limited to 5/min per email+IP, the API to 120/min per user and the AI endpoint to 10/min. Public registration can never set a role. An admin can't demote themselves, which prevents locking everyone out.

> **Trade-off:** tokens live in `localStorage` so the SPA and API can sit on different origins. The short access TTL plus rotating refresh tokens limit the damage if a token is stolen.
> For a same-domain deployment, Sanctum's cookie-based SPA mode (httpOnly session cookie + CSRF) would be the stronger choice.

## 5. Validation & status codes

* The server uses FormRequests (`StoreTaskRequest`, `UpdateTaskRequest`, `ListTasksRequest`…) with PHP backed enums (`Rule::enum`). Input is trimmed, and empty strings become `null`.
* The client mirrors the same rules (`validateTask()` in `TaskForm.jsx`) for instant feedback, and server 422 messages are shown under the matching fields.
* Status codes: `201` create, `204` delete/logout, `401` unauthenticated, `403` forbidden, `404` missing, `422` validation, `429` throttled. Invalid list filters return `422` instead of being silently ignored.
* The UI has loading skeletons, error alerts with **Retry**, empty states, optimistic status changes with rollback, and a confirm dialog before delete.

## 6. AI feature — "create a task by describing it" (Task 7)

![AI flow](docs/screenshots/ai-describe-task.png)

**Flow:** the user types free text → `POST /api/ai/parse-task` → the API returns a *draft* → the draft pre-fills the normal task form → the user reviews it and saves through the regular `POST /api/tasks`.
Nothing the model returns is saved without passing the same validation as manual input.

**Provider:** any **OpenAI-compatible Chat Completions** endpoint, configured with three env vars:

```dotenv
AI_BASE_URL=https://generativelanguage.googleapis.com/v1beta/openai   # Gemini (free tier)
AI_API_KEY=...
AI_MODEL=gemini-2.0-flash
```
`.env.example` lists the OpenAI, Groq and OpenRouter (free models) settings too.

**Prompt** (`AiTaskParser::SYSTEM_PROMPT`, abridged):
```
You convert a short natural-language description into a task for a task manager.
Reply with ONE JSON object and nothing else, using exactly these keys:
{ "title", "description", "priority": low|medium|high, "status": todo|in-progress|done, "due_date": "YYYY-MM-DD"|null }
- Today is {{TODAY}} ({{WEEKDAY}}). Resolve relative dates against it. Never invent a date.
- priority "high" for urgent/ASAP/critical..., "low" for someday/whenever..., else "medium".
- status is "todo" unless the text clearly says started/finished.
```

**Parsing and applying the response:**
1. The request uses `response_format: {type: "json_object"}` and `temperature: 0.1` to get deterministic JSON.
2. `decodeJson()` strips ```json fences and any extra text, extracts the first `{...}` block and decodes it with `JSON_THROW_ON_ERROR`.
3. `TaskFieldNormalizer` coerces every field: unknown priority becomes `medium`, `"in progress"` becomes `in-progress`, impossible dates (e.g. `2030-02-31`) become `null`, the title is limited to 255 characters and an empty title falls back to the user's text.
4. On any network, HTTP or JSON error, or when no API key is set, `RuleBasedTaskParser` takes over. It handles keywords like *urgent* and *someday*, and dates like *tomorrow*, *next friday*, *in 3 days*, *25 dec* and *2026-12-31*. The response says which parser produced the draft (`source: ai | rules`), and the UI shows it as a badge.

## 7. Node.js / PostgreSQL variant (Task 5)

`node-variant/` re-implements **`GET /api/tasks`** (authenticated, role-scoped, filtered, paginated) with Express 5 + `pg`, using the same response shape as Laravel.
It validates **the same Sanctum tokens**: format `id|plain`, with `sha256(plain)` looked up in `personal_access_tokens`.

```bash
docker compose --profile node up --build
curl -H "Authorization: Bearer 1|demo-node-access-token" "http://localhost:4000/api/tasks?status=todo"
```

I ran it against PostgreSQL: 401 without a token, 403 with a refresh token, user scoping, admin view with owners, filters, search, pagination and 422 on a bad filter.

| Concern | PHP / MySQL | Node / PostgreSQL |
|---|---|---|
| Placeholders | PDO `?` (Laravel query builder) | positional `$1, $2…` built by hand |
| Connections | PHP-FPM: a connection per request | long-lived process → `pg.Pool` (max 10), shared across requests |
| Auth middleware | `auth:sanctum` + `abilities:access` | `authenticate()`: parses the bearer, does a constant-time hash compare, checks expiry and ability |
| Enums | `ENUM('todo',…)` column | `CREATE TYPE task_status AS ENUM` (sorts by declaration order, so priority needs no `CASE`) |
| Case-insensitive search | `LIKE` (case-insensitive collation) | `ILIKE` |
| FK indexes | InnoDB creates them automatically | must be created explicitly (`users_role_id_idx`) |
| Total + page | paginator runs 2 queries (`COUNT` + page) | one query with `COUNT(*) OVER ()` window function |
| NULLs in ORDER BY | `ORDER BY due_date IS NULL, due_date` | `NULLS LAST` |
| Partial index | — | `WHERE due_date IS NOT NULL` |
| Errors | exception handler → JSON | Express 5 forwards async errors to the error middleware |

## 8. Database (Task 3)

Summary below. The full write-up with the ER diagram, DDL, EXPLAIN plans and the tuning story is in **[docs/DATABASE.md](docs/DATABASE.md)**.

* `tasks (user_id, status, created_at)` serves the hottest query (a user's tasks by status, newest first) with no filesort, and also covers the FK.
* `tasks (status, created_at)` serves the admin view of all tasks by status.
* Admin "task counts per user" was rewritten from a whole-table aggregate (21 ms on 50k tasks) to *page users first, then a covering-index count for that page*. That brought it to 2.8 ms.

## 9. Project layout

```
.
├── backend/              Laravel 12 API (+ Dockerfile, docker/entrypoint.sh)
├── frontend/             React 19 + Vite + Tailwind SPA (+ Dockerfile, nginx.conf)
├── node-variant/         Task 5: Express + PostgreSQL port of GET /api/tasks
├── docs/                 DATABASE.md, schema.sql, explain.sql, EXPLAIN output, DEPLOYMENT.md, screenshots
├── .github/workflows/    CI: Laravel tests on MySQL, React build, Docker build
├── docker-compose.yml
└── .env.example          optional overrides for compose
```

## 10. Tests

`backend/tests` has 25 tests across feature and unit suites:

* **AuthTest:** register (role can't be injected, password is hashed), validation, login, 401 without a token, expired token, refresh rotation (an old refresh token is rejected, and a refresh token can't call the API), logout revokes the pair, failed-login lockout, and a JSON 401 even when HTML is requested.
* **TaskApiTest:** create, validation, pagination, status filter, 422 on a bad filter, status update, partial update, delete then 404, summary scoping, AI fallback.
* **AuthorizationTest:** a user sees only their own tasks, gets 403 on another user's task, and can't assign tasks to others. An admin sees all tasks with owners, edits other users' tasks with an audit trail, and manages roles. Admin endpoints return 403 for users.
* **Unit/AiTaskParsingTest:** normalizer rejects bad model output, JSON extraction from fenced output, rule-parser dates and priorities.

![Dashboard](docs/screenshots/dashboard.png)

## 11. End-to-end tests (Playwright)

`e2e/` has 56 Playwright tests that run against the live app. They cover the happy path and everything that should be refused.

| File | Tests | What it covers |
|---|---|---|
| `api-positive-workflow.spec.js` | 13 | register → login/me → create → list/filter/search → update → status → summary → AI draft → refresh rotation → admin sees all → admin edits & assigns → user counts + promote → audit log → delete → logout |
| `ui-positive-workflow.spec.js` | 2 journeys | **User:** register, create, edit, inline status, filter/search, AI draft, delete, dashboard, re-login. **Admin:** owner filter, edit user's task, assign, users & roles, promote, audit log |
| `api-negative.spec.js` | 25 | **401:** no, garbage, forged, rotated or logged-out tokens; wrong credentials. **403:** refresh token used as access token and vice versa, another user's task, assigning to others, user on admin endpoints. **404:** missing or malformed ids, unknown route. **422:** register, login, task, filter, AI and role validation; demoting yourself. **429:** brute-force lockout. Also: API errors stay JSON even when HTML is requested |
| `ui-negative.spec.js` | 16 | guest → login and back to the page they wanted; broken session → login; login, register, task and AI form validation sends no request; wrong password; duplicate email; user on admin pages → 403; another user's task → Access denied; missing task; 404 page; cancelling a delete keeps the task; empty state; tampered URL filter → error with Retry; admin can't change their own role |

```bash
docker compose up -d --build       # app on http://localhost:8080
cd e2e
npm install
npx playwright install chromium    # one time
npx playwright test                # all 56 (headless)
npx playwright test api-negative ui-negative     # only the negative suites
npm run test:watch                 # ALL UI tests in a visible, slowed-down Chrome
npm run test:watch:positive        # only the positive journeys
npm run test:watch:negative        # only the negative UI checks
npm run test:watch:negative -- 1000 max   # 1 s per action, maximized (or e.g. 1280x800)
npx playwright show-report         # HTML report with step screenshots
```

Every run creates its own uniquely named users, so the suite can be re-run against the same database.
Set `E2E_BASE_URL=http://localhost:5173` to point it at the Vite dev server instead.
