-- Demo data for the Node variant.
INSERT INTO roles (id, name, label) VALUES (1, 'admin', 'Administrator'), (2, 'user', 'User');
SELECT setval('roles_id_seq', 2);

-- password hashes are irrelevant here (this service only reads tasks)
INSERT INTO users (id, name, email, password, role_id) VALUES
  (1, 'Admin User', 'admin@example.com', '!', 1),
  (2, 'Demo User',  'user@example.com',  '!', 2);
SELECT setval('users_id_seq', 2);

INSERT INTO tasks (user_id, title, description, status, priority, due_date) VALUES
  (2, 'Write the README',        'Setup + decisions', 'in-progress', 'high',   CURRENT_DATE + 1),
  (2, 'Add EXPLAIN notes',       NULL,                'todo',        'medium', CURRENT_DATE + 3),
  (2, 'Record demo video',       NULL,                'done',        'low',    NULL),
  (1, 'Review candidate submissions', 'Admin-only task', 'todo',     'high',   CURRENT_DATE - 1);

-- Demo access token for user #2.  Use:  Authorization: Bearer 1|demo-node-access-token
-- (token column = sha256('demo-node-access-token'), exactly how Sanctum stores it)
INSERT INTO personal_access_tokens (id, tokenable_type, tokenable_id, name, token, abilities, expires_at)
VALUES (1, 'App\Models\User', 2, 'access:demo',
        '3ddac28b1038e49e52302f33f1adfcdc8b35369c91faae4024d9181b7f68e7c9', '["access"]', now() + interval '30 days');
SELECT setval('personal_access_tokens_id_seq', 1);
