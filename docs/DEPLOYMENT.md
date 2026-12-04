# Task 6 — Cloud deployment (AWS) — *described, not deployed*

The Docker setup from Task 4 is the deployable unit, so the same images run locally and in the cloud.

## Option A — smallest free-tier footprint (recommended for this assessment)

```
             ┌──────────────── EC2 t3.micro (free tier, Amazon Linux 2023) ────────────────┐
 Internet ──▶│  Caddy/nginx :443 (Let's Encrypt)                                           │
             │     └─▶ frontend (nginx: SPA + /api → fastcgi) ─▶ backend (php-fpm)         │──▶ RDS MySQL 8 (db.t3.micro, free tier)
             │                                                     └─▶ redis (container)    │
             └─────────────────────────────────────────────────────────────────────────────┘
```

| Concern | Service |
|---|---|
| Compute | **EC2 t3.micro** running `docker compose up -d` (the `db` and `phpmyadmin` services are dropped in a `docker-compose.prod.yml` override) |
| Database | **RDS for MySQL 8** (db.t3.micro, 20 GB gp3, automated backups, not publicly accessible; security group allows 3306 only from the EC2 SG) |
| Static assets | Served by the frontend container. Optionally push `frontend/dist` to **S3 + CloudFront** and keep EC2 for the API only |
| TLS / domain | Route 53 + Caddy (automatic HTTPS) in front of the frontend container |
| Logs | Containers log to stdout (`LOG_CHANNEL=stderr`) → CloudWatch via the `awslogs` Docker log driver |

## Secrets and environment variables

* Nothing secret is baked into images (Task 4 requirement). Every value comes from the environment.
* Secrets (`APP_KEY`, `DB_PASSWORD`, `AI_API_KEY`) live in **AWS Systems Manager Parameter Store** (SecureString, free tier)
  under `/task-manager/prod/*`.
* The EC2 instance role has `ssm:GetParametersByPath` on that path only. On deploy, a small script renders `.env`:
  ```bash
  aws ssm get-parameters-by-path --path /task-manager/prod --with-decryption \
    --query 'Parameters[*].[Name,Value]' --output text \
  | awk '{ sub(".*/", "", $1); print $1"="$2 }' > /opt/task-manager/.env
  chmod 600 /opt/task-manager/.env
  ```
* RDS credentials could move to Secrets Manager with rotation later (not free-tier).

## CI/CD

* **CI (implemented):** `.github/workflows/ci.yml` runs the Laravel feature tests (PHP 8.3 + MySQL service container),
  builds the React app, and builds both Docker images on every push/PR.
* **CD (planned):** on push to `main`, after CI passes:
  1. build and push images to **Amazon ECR** (`backend`, `frontend`), tagged with the git SHA;
  2. `aws ssm send-command` on the EC2 instance → `docker compose pull && docker compose up -d`
     (the entrypoint runs `php artisan migrate --force` on start);
  3. smoke-test `GET /up` and roll back to the previous tag if it fails.
* GitHub → AWS auth uses **OIDC** (an IAM role trusted for this repo), so no long-lived AWS keys are stored in GitHub.

## Option B — managed containers

ECS Fargate (backend + frontend as one task, or two services behind an ALB) + RDS + ElastiCache. Less to patch,
but the ALB and Fargate are not free-tier, so Option A fits the brief better.

## GCP equivalent

Compute Engine e2-micro (always-free) + Cloud SQL for MySQL + Secret Manager + Artifact Registry + Cloud Build.
Or Cloud Run for the frontend/backend containers with the Cloud SQL Auth Proxy.
