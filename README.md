# Proust Club

> _« Longtemps, je me suis couché de bonne heure. »_

Have you ever wished you could collect your favorite passages from Marcel Proust's _In Search of Lost Time_, without writing in the margins or filling your books with dog-eared pages?

**Proust Club** lets you find and save the passages you love, add your own notes and tags, and return to them whenever you like.

🌱 _Proust Club is taking shape, one page at a time._

---

## Features

### Available

- **Find passages** — Search the original French text of _In Search of Lost Time_, with matching fragments highlighted and passages displayed in context.
- **Build your collection** — Save your favorite quotes, add personal comments and tags, and browse, filter and manage your collection.
- **Explore your collection** — Revisit saved passages on an interactive timeline organized by volume and page.
- **Manage your account** — Sign up, confirm your email address, sign in and reset your password.

### Planned

- **Community features** — Share and discover passages with other readers.

---

## Tech Stack

- **Backend** — Java, Spring Boot, jOOQ, Flyway, PostgreSQL
- **Frontend** — React, TypeScript, Vite
- **Dev environment** — Docker Compose (PostgreSQL, MailHog)

---

## Documentation

| Goal                                | Guide                                                                                                           |
| ----------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| Understand the product              | [Documentation index](docs/README.md)                                                                           |
| Follow a request through the system | [Architecture overview](docs/architecture/overview.md) · [Data model](docs/architecture/data-model.md)          |
| Understand technical choices        | [Architecture decisions](docs/architecture/README.md)                                                           |
| Develop locally                     | [Backend](apps/backend/README.md) · [Frontend](apps/frontend/README.md)                                         |
| Maintain the application            | [Scheduled jobs](docs/features/scheduled-jobs.md) · [Dependency security](docs/security/dependency-security.md) |

## Getting Started

### Prerequisites

- Java 21 (Gradle Wrapper included)
- Node.js 24 and pnpm 11
- Docker with Docker Compose

### 1. Start PostgreSQL and MailHog

In `proust-club/`.

```bash
docker compose up -d --wait
```

PostgreSQL stores application data. MailHog captures outgoing emails for local testing.

### 2. Start the backend

In `proust-club/apps/backend/`.

```bash
./gradlew importProust  # First launch only
./gradlew bootRun
```

### 3. Start the frontend

In `proust-club/apps/frontend/`.

```bash
pnpm safe:install
pnpm dev
```

### 4. Open the application

Keep both servers running and visit [Proust Club](http://localhost:5173).

## Local services

| Service       | Address                                                                 |
| ------------- | ----------------------------------------------------------------------- |
| Application   | [localhost:5173](http://localhost:5173)                                 |
| Swagger UI    | [localhost:8080/swagger-ui.html](http://localhost:8080/swagger-ui.html) |
| MailHog inbox | [localhost:8025](http://localhost:8025)                                 |
| Health check  | [localhost:8080/actuator/health](http://localhost:8080/actuator/health) |

## License

All rights reserved.

---

Created by **Chloé Delphis**.
