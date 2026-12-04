-- PostgreSQL port of the MySQL schema (users, roles, tasks + Sanctum token table).
-- Differences vs MySQL are called out inline.

CREATE TABLE roles (
    id          SMALLSERIAL PRIMARY KEY,                 -- MySQL: TINYINT UNSIGNED AUTO_INCREMENT
    name        VARCHAR(30) NOT NULL UNIQUE,
    label       VARCHAR(60) NOT NULL,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE users (
    id          BIGSERIAL PRIMARY KEY,
    name        VARCHAR(100) NOT NULL,
    email       VARCHAR(191) NOT NULL UNIQUE,
    password    VARCHAR(255) NOT NULL,
    role_id     SMALLINT NOT NULL DEFAULT 2 REFERENCES roles(id) ON UPDATE CASCADE ON DELETE RESTRICT,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
-- Postgres does NOT auto-index foreign keys (InnoDB does).
CREATE INDEX users_role_id_idx ON users (role_id);

-- MySQL ENUM -> native Postgres enum types
CREATE TYPE task_status   AS ENUM ('todo', 'in-progress', 'done');
CREATE TYPE task_priority AS ENUM ('low', 'medium', 'high');

CREATE TABLE tasks (
    id           BIGSERIAL PRIMARY KEY,
    user_id      BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title        VARCHAR(255) NOT NULL,
    description  TEXT,
    status       task_status   NOT NULL DEFAULT 'todo',
    priority     task_priority NOT NULL DEFAULT 'medium',
    due_date     DATE,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX tasks_user_status_created_idx ON tasks (user_id, status, created_at DESC);
CREATE INDEX tasks_status_created_idx      ON tasks (status, created_at DESC);
CREATE INDEX tasks_due_date_idx            ON tasks (due_date) WHERE due_date IS NOT NULL;  -- partial index (no MySQL equivalent)

-- Same layout as Laravel Sanctum so tokens issued by the PHP app could be validated here.
CREATE TABLE personal_access_tokens (
    id              BIGSERIAL PRIMARY KEY,
    tokenable_type  VARCHAR(255) NOT NULL,
    tokenable_id    BIGINT NOT NULL,
    name            TEXT NOT NULL,
    token           CHAR(64) NOT NULL UNIQUE,            -- sha256(plain text token)
    abilities       TEXT,
    last_used_at    TIMESTAMPTZ,
    expires_at      TIMESTAMPTZ,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX pat_tokenable_idx ON personal_access_tokens (tokenable_type, tokenable_id);
