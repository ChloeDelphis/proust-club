# Frontend — Proust Club

**Tech stack** — React · TypeScript · Vite · TanStack Query · Base UI

For initial setup, see [Getting started](../../README.md#getting-started).

## pnpm commands

In `proust-club/apps/frontend/`.

| Command | Description |
| --- | --- |
| `pnpm dev` | Start the development server on port 5173 |
| `pnpm build` | Check TypeScript types and build for production |
| `pnpm preview` | Serve the production build locally |
| `pnpm lint` | Check the code with ESLint |
| `pnpm test` | Run tests in watch mode |
| `pnpm test:run` | Run all tests once |
| `pnpm test:coverage` | Run tests with coverage |
| `pnpm generate:api` | Generate TypeScript types and validation constraints from OpenAPI |

The development server forwards `/api` requests to the backend on `localhost:8080`.

## Dependency management

In `proust-club/apps/frontend/`. The project blocks direct dependency changes. All four `safe:*` commands check the resolved lockfile before installing with it frozen.

| Command | Description |
| --- | --- |
| `pnpm safe:install` | Synchronize dependencies after a clone, pull or override change |
| `pnpm safe:add <package>` | Add a dependency |
| `pnpm safe:update [package]` | Update one dependency or omit the package name to update all |
| `pnpm safe:remove <package>` | Remove a dependency |
| `pnpm check:supply-chain` | Check the lockfile without installing dependencies |

For transitive fixes, follow the [override procedure](../../docs/security/dependency-security.md#transitive-dependencies). See [supply-chain checks](../../docs/features/supply-chain-check.md) for what each command verifies.

## API contracts

When a backend contract changes, start the backend on port 8080. In `proust-club/apps/frontend/`, run `pnpm generate:api` and review both generated files before committing them.

- `src/api/schema.generated.ts` — TypeScript types
- `src/api/generated/validationConstraints.generated.ts` — form validation constraints

Check handwritten response types against the updated backend DTOs. [ADR-006](../../docs/architecture/ADR-006-openapi-type-generation.md) explains the exceptions.

## Tests

Tests use Vitest, React Testing Library and jsdom. The frontend CI runs lint, tests with coverage and the production build. The line coverage floor is 85%.

## Source layout

| Directory | Responsibility |
| --- | --- |
| `src/api` | HTTP client, domain types and generated contracts |
| `src/components` | Components shared across features |
| `src/features` | Feature-specific components, hooks and tests |
| `src/locales` | [Translation catalog](../../docs/features/internationalization.md) |
| `src/styles` | Fonts and [design tokens](../../docs/architecture/ADR-016-css-design-tokens.md) |
