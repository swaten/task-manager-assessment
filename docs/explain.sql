-- Run against the seeded MySQL database to capture real EXPLAIN output:
--   docker compose exec db mysql -utaskapp -ptaskapp_secret task_manager < docs/explain.sql
-- (For meaningful plans, bulk-insert more rows first — see the generator at the bottom.)

-- Q1: a user's tasks filtered by status, newest first (GET /api/tasks?status=todo)
EXPLAIN FORMAT=TREE
SELECT * FROM tasks
WHERE user_id = 2 AND status = 'todo'
ORDER BY created_at DESC, id DESC
LIMIT 10 OFFSET 0;

-- Q2: admin view of all tasks (filtered by status) + owner info.
--     Laravel eager loading runs it as two indexed queries:
EXPLAIN FORMAT=TREE
SELECT * FROM tasks WHERE status = 'in-progress' ORDER BY created_at DESC, id DESC LIMIT 10;
EXPLAIN FORMAT=TREE
SELECT id, name, email FROM users WHERE id IN (1, 2, 3);
--     ...equivalent single JOIN:
EXPLAIN FORMAT=TREE
SELECT t.*, u.name, u.email
FROM tasks t JOIN users u ON u.id = t.user_id
WHERE t.status = 'in-progress'
ORDER BY t.created_at DESC, t.id DESC
LIMIT 10;

-- Q3: task counts per user (admin Users page) — tuned two-step version
EXPLAIN FORMAT=TREE
SELECT u.id, u.name, u.email, u.created_at, r.name AS role
FROM users u JOIN roles r ON r.id = u.role_id
ORDER BY u.name, u.id LIMIT 15 OFFSET 0;

EXPLAIN FORMAT=TREE
SELECT user_id, status, COUNT(*) AS total
FROM tasks WHERE user_id IN (1, 2, 3, 4, 5)
GROUP BY user_id, status;

-- Q4: dashboard counters for one user (GET /api/tasks/summary)
EXPLAIN FORMAT=TREE
SELECT status, COUNT(*) AS total FROM tasks WHERE user_id = 2 GROUP BY status;

-- ---------------------------------------------------------------------
-- Optional: generate ~50k extra tasks to make the optimizer's choices realistic
-- ---------------------------------------------------------------------
-- SET SESSION cte_max_recursion_depth = 60000;
-- INSERT INTO tasks (user_id, title, status, priority, due_date, created_at, updated_at)
-- WITH RECURSIVE seq (n) AS (SELECT 1 UNION ALL SELECT n + 1 FROM seq WHERE n < 50000)
-- SELECT 1 + MOD(n, 6),                      -- the seeder creates users 1..6
--        CONCAT('Generated task ', n),
--        ELT(1 + FLOOR(RAND() * 3), 'todo', 'in-progress', 'done'),
--        ELT(1 + FLOOR(RAND() * 3), 'low', 'medium', 'high'),
--        IF(RAND() < 0.8, CURDATE() + INTERVAL FLOOR(RAND() * 60) - 20 DAY, NULL),
--        NOW() - INTERVAL FLOOR(RAND() * 365) DAY, NOW()
-- FROM seq;
-- ANALYZE TABLE tasks, users;
