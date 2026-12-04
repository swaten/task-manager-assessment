-- =====================================================================
--  Task Manager — MySQL 8 schema (equivalent to the Laravel migrations)
--  Engine InnoDB, utf8mb4. Run migrations normally; this file is the
--  reviewable DDL for Task 3.
-- =====================================================================

CREATE TABLE roles (
    id          TINYINT UNSIGNED NOT NULL AUTO_INCREMENT,
    name        VARCHAR(30)  NOT NULL,
    label       VARCHAR(60)  NOT NULL,
    created_at  TIMESTAMP NULL,
    updated_at  TIMESTAMP NULL,
    PRIMARY KEY (id),
    UNIQUE KEY roles_name_unique (name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO roles (id, name, label, created_at, updated_at) VALUES
  (1, 'admin', 'Administrator', NOW(), NOW()),
  (2, 'user',  'User',          NOW(), NOW());

CREATE TABLE users (
    id                 BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    name               VARCHAR(100) NOT NULL,
    email              VARCHAR(191) NOT NULL,
    email_verified_at  TIMESTAMP NULL,
    password           VARCHAR(255) NOT NULL,          -- bcrypt (password_hash)
    role_id            TINYINT UNSIGNED NOT NULL DEFAULT 2,
    remember_token     VARCHAR(100) NULL,
    created_at         TIMESTAMP NULL,
    updated_at         TIMESTAMP NULL,
    PRIMARY KEY (id),
    UNIQUE KEY users_email_unique (email),             -- login lookup
    KEY users_name_index (name),                       -- admin list ORDER BY name
    KEY users_role_id_foreign (role_id),
    CONSTRAINT users_role_id_foreign FOREIGN KEY (role_id) REFERENCES roles (id)
        ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE tasks (
    id           BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    user_id      BIGINT UNSIGNED NOT NULL,             -- owner
    title        VARCHAR(255) NOT NULL,
    description  TEXT NULL,
    status       ENUM('todo','in-progress','done') NOT NULL DEFAULT 'todo',
    priority     ENUM('low','medium','high')       NOT NULL DEFAULT 'medium',
    due_date     DATE NULL,
    created_at   TIMESTAMP NULL,
    updated_at   TIMESTAMP NULL,
    PRIMARY KEY (id),
    KEY tasks_user_status_created_idx (user_id, status, created_at),  -- also serves the FK
    KEY tasks_status_created_idx (status, created_at),
    KEY tasks_due_date_idx (due_date),
    CONSTRAINT tasks_user_id_foreign FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE personal_access_tokens (               -- Laravel Sanctum (access + refresh tokens)
    id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    tokenable_type  VARCHAR(255) NOT NULL,
    tokenable_id    BIGINT UNSIGNED NOT NULL,
    name            TEXT NOT NULL,
    token           VARCHAR(64) NOT NULL,           -- sha256 of the plain token
    abilities       TEXT NULL,
    last_used_at    TIMESTAMP NULL,
    expires_at      TIMESTAMP NULL,
    created_at      TIMESTAMP NULL,
    updated_at      TIMESTAMP NULL,
    PRIMARY KEY (id),
    UNIQUE KEY personal_access_tokens_token_unique (token),
    KEY personal_access_tokens_tokenable_type_tokenable_id_index (tokenable_type, tokenable_id),
    KEY personal_access_tokens_expires_at_index (expires_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE audit_logs (
    id           BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    actor_id     BIGINT UNSIGNED NULL,
    action       VARCHAR(60) NOT NULL,
    target_type  VARCHAR(60) NULL,
    target_id    BIGINT UNSIGNED NULL,
    meta         JSON NULL,
    ip_address   VARCHAR(45) NULL,
    created_at   TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY audit_logs_created_at_index (created_at),
    KEY audit_logs_target_type_target_id_index (target_type, target_id),
    CONSTRAINT audit_logs_actor_id_foreign FOREIGN KEY (actor_id) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
