# Task 3 — Database design & query optimization

Full DDL: [`schema.sql`](schema.sql) (equivalent to the Laravel migrations in `backend/database/migrations`).
EXPLAIN script for MySQL: [`explain.sql`](explain.sql).
Captured EXPLAIN ANALYZE on a 50,000-task dataset: [`explain-postgres-50k.txt`](explain-postgres-50k.txt).

## 1. Entity-relationship diagram

```mermaid
erDiagram
    ROLES ||--o{ USERS : "has"
    USERS ||--o{ TASKS : "owns"
    USERS ||--o{ PERSONAL_ACCESS_TOKENS : "authenticates with"
    USERS |o--o{ AUDIT_LOGS : "performed"

    ROLES {
        tinyint id PK
        varchar name UK "admin | user"
        varchar label
    }
    USERS {
        bigint id PK
        varchar name "indexed"
        varchar email UK
        varchar password "bcrypt"
        tinyint role_id FK
    }
    TASKS {
        bigint id PK
        bigint user_id FK "owner"
        varchar title
        text description
        enum status "todo | in-progress | done"
        enum priority "low | medium | high"
        date due_date
        timestamp created_at
    }
    PERSONAL_ACCESS_TOKENS {
        bigint id PK
        bigint tokenable_id
        varchar token UK "sha256"
        text abilities "access | refresh"
        timestamp expires_at
    }
    AUDIT_LOGS {
        bigint id PK
        bigint actor_id FK
        varchar action
        varchar target_type
        bigint target_id
        json meta
    }
```

## 2. Design decisions

| Decision | Why |
|---|---|
| **`roles` table + `users.role_id` FK** (not a string column) | Roles are real entities. The FK stops a typo'd role from existing, the table can be extended (permissions, labels), and the two rows ship *in the migration* because the app can't run without them. `ON DELETE RESTRICT` blocks deleting a role that's still in use. One role per user is enough for this scope. A `role_user` pivot would be the next step for multi-role users. |
| **`tasks.user_id` FK `ON DELETE CASCADE`** | Deleting a user removes their tasks, so you never get orphaned rows. |
| **`ENUM` for `status` / `priority`** | Small, fixed value sets. 1 byte on disk, invalid values rejected by MySQL, and the values match PHP backed enums (`App\Enums\TaskStatus`). The trade-off is that adding a value needs an `ALTER TABLE`, which is acceptable here. A lookup table would be the choice if statuses were user-configurable. |
| **`due_date DATE`** (not DATETIME) | The UI works with days. Comparing against `CURDATE()` is simple and timezone-proof. |
| **Tokens hashed (sha256)** | A DB leak doesn't leak usable tokens (Sanctum default). `expires_at` is indexed for the daily prune job. |
| **`audit_logs` append-only, `actor_id ON DELETE SET NULL`** | The audit trail survives even if the admin account is deleted later. |
| **utf8mb4, `email VARCHAR(191)`** | Full Unicode. 191 × 4 bytes stays inside the InnoDB index prefix limit on older MySQL row formats. |

## 3. Indexes and the queries they serve

```sql
tasks_user_status_created_idx (user_id, status, created_at)
tasks_status_created_idx      (status, created_at)
tasks_due_date_idx            (due_date)
users_email_unique            (email)
users_name_index              (name)
```

Column order follows the rule *equality columns first, then the sort column*:

* Regular users always filter `user_id = ?` (row-level security) and often `status = ?`, then sort by `created_at DESC`.
  The composite index answers the filter **and** the ORDER BY. In InnoDB every secondary index also carries the PK,
  so the effective key is `(user_id, status, created_at, id)` and the `id DESC` tie-breaker needs no filesort either.
* The leading `user_id` also satisfies the FK, so no separate `user_id` index is needed. One less index to maintain on every write.
* Admins don't filter by user, so they need `(status, created_at)` for "all tasks by status, newest first".
* Without a status filter, the users' query still uses the composite's `user_id` prefix.
* `due_date` supports the "overdue" filter and due-date sorting.

**Deliberately not indexed:** `title`/`description` search uses `LIKE '%term%'`, which no B-tree can serve.
It always runs *after* the `user_id`/`status` index has narrowed the rows. At larger scale I'd add a
`FULLTEXT(title, description)` index and switch to `MATCH ... AGAINST`.

## 4. The optimized queries the app actually runs

### Q1 — a user's tasks by status (GET `/api/tasks?status=todo`)
```sql
SELECT * FROM tasks
WHERE user_id = ? AND status = ?
ORDER BY created_at DESC, id DESC
LIMIT 10 OFFSET 0;
```
Expected MySQL plan: `type=ref`, `key=tasks_user_status_created_idx`, `key_len` covers `user_id+status`,
`Extra: Backward index scan`. **No `Using filesort`**, because rows come out of the index already ordered.

Measured (PostgreSQL, 50k tasks): `Index Scan using tasks_user_status_created_idx`, **0.17 ms**.

### Q2 — admin: all tasks with owner info (GET `/api/tasks` as admin)
Laravel eager loading runs this as two indexed queries instead of N+1:
```sql
SELECT * FROM tasks WHERE status = ? ORDER BY created_at DESC, id DESC LIMIT 10;   -- tasks_status_created_idx
SELECT id, name, email FROM users WHERE id IN (?, ?, ...);                         -- PRIMARY
```
Equivalent JOIN measured on 50k rows: index scan on `tasks_status_created_idx` + PK lookup on users, **0.10 ms**.
The owner relation selects only `id, name, email`, so the password hash is never pulled for list views.

### Q3 — task counts per user (admin Users page) — *tuned*
First version, one statement:
```sql
SELECT u.id, u.name, r.name, COUNT(t.id), SUM(CASE WHEN t.status='todo' THEN 1 ELSE 0 END), ...
FROM users u JOIN roles r ON r.id = u.role_id
LEFT JOIN tasks t ON t.user_id = u.id
GROUP BY u.id, u.name, r.name ORDER BY u.name LIMIT 15;
```
EXPLAIN showed the problem: it **aggregates every task** (seq scan + hash join over 50k rows) and only then
keeps 15 users. **21.4 ms**, and it grows linearly with the tasks table.

Tuned version (`app/Queries/UserTaskCountsQuery.php`): paginate users first, then count only that page's tasks:
```sql
SELECT u.id, u.name, u.email, u.created_at, r.name AS role
FROM users u JOIN roles r ON r.id = u.role_id
ORDER BY u.name, u.id LIMIT 15 OFFSET ?;                                    -- 0.08 ms

SELECT user_id, status, COUNT(*) AS total
FROM tasks WHERE user_id IN (/* the 15 ids */)
GROUP BY user_id, status;                                                   -- 2.7 ms
```
The second query is answered from `tasks_user_status_created_idx` alone. In MySQL, EXPLAIN shows
`Using index` (a covering index, with no row lookups). Total is about **2.8 ms vs 21.4 ms (~8× faster)**. The cost now
depends on the page size instead of the table size.

### Q4 — dashboard counters (GET `/api/tasks/summary`)
```sql
SELECT status, COUNT(*) FROM tasks WHERE user_id = ? GROUP BY status;
```
The `(user_id, status)` prefix makes this an index-only group-by in MySQL (`Using index`). Measured: **0.25 ms**.

## 5. Other tuning done in code

* **No N+1:** owner info is eager-loaded with column selection. `Model::shouldBeStrict()` throws on lazy loading in dev/test, so a regression fails loudly.
* **Stable pagination:** every ORDER BY ends with `id`, so rows can't jump between pages when timestamps tie.
* **Priority sort** uses `CASE priority WHEN 'high' THEN 3 ...` (semantic order). Sorting the raw ENUM in MySQL would follow declaration order, but being explicit keeps it portable.
* **Filters are validated** (`ListTasksRequest`): unknown statuses or sort columns return 422 and never reach SQL. Sort columns are whitelisted, never interpolated from input.
* **Row-level scoping** (`Task::visibleTo($user)`) is applied in the query itself, not filtered in PHP, so pagination totals are correct and the index is used.

> Captured plans are from PostgreSQL (embedded 19.0 build) with 50k generated tasks across 200 users. A MySQL server couldn't be
> downloaded in the environment I built this in. Run `docs/explain.sql` against the Docker MySQL to capture the
> equivalent MySQL `EXPLAIN FORMAT=TREE` output. The index reasoning above is written for InnoDB.
