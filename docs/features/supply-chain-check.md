# Frontend supply-chain check

The local check compares every resolved frontend package version in `pnpm-lock.yaml` against OSV's malicious-package records. It covers direct and transitive dependencies.

## Installation flow

| Command | What the wrapper checks |
| --- | --- |
| `pnpm safe:add <pkg>`, `pnpm safe:update [pkg]` | Resolves the new lockfile with scripts disabled, checks it, then installs. |
| `pnpm safe:install` | Checks the existing lockfile before installation. |
| `pnpm safe:remove <pkg>` | Runs removal without a separate OSV check. |

For workspace overrides, follow the [installation and verification procedure](../security/dependency-security.md#transitive-dependencies).

The pnpm guard blocks direct add, update, install and remove commands. `pnpm safe:install` accepts no arguments. If resolution succeeded and the check failed, manifest and lockfile changes remain for review. Do not discard unrelated local changes.

## Check results

| Exit code | Meaning |
| --- | --- |
| `0` | No matching `MAL-*` record found |
| `1` | A package matches a malicious-package record |
| `2` | The check could not complete, including an unreadable lockfile or an unavailable OSV service |

The check fails closed. It reads all OSV result pages and runs with Node built-ins before `node_modules` exists.

## Scope and limits

The check covers known `MAL-*` records. A clean result cannot guarantee safety. It does not inspect package contents, check backend dependencies or replace `pnpm audit` for CVE/GHSA advisories. CI uses the reviewed lockfile without rerunning this OSV check. Unsupported lockfile entries fail the check.

See [dependency security](../security/dependency-security.md) for operational guidance and [ADR-008](../architecture/ADR-008-supply-chain-security.md) for dependency policy.
