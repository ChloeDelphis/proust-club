# Frontend supply-chain check

The local check compares every resolved frontend package version in `pnpm-lock.yaml` against OSV's malicious-package records. It covers direct and transitive dependencies.

## Installation flow

All four [safe commands](../../apps/frontend/README.md#dependency-management) follow the same sequence. Even removing a package can apply a pending workspace override and change the version of another dependency.

1. Resolve the requested change into the lockfile with lifecycle scripts disabled. Leave `node_modules` untouched.
2. Check the resolved package versions against OSV. Stop if a malicious package is detected or the check cannot complete.
3. Install with a frozen lockfile. If pnpm needs to rewrite it to satisfy the configuration, installation fails without a fallback.

For workspace overrides, follow the [installation and verification procedure](../security/dependency-security.md#transitive-dependencies).

The pnpm guard blocks direct add, update, install and remove commands. `pnpm safe:install` accepts no arguments. After a failure, review changes to `package.json` and `pnpm-lock.yaml` before retrying. The wrapper leaves them in place to preserve unrelated local edits.

## OSV check results

| Exit code | Meaning |
| --- | --- |
| `0` | No matching `MAL-*` record found |
| `1` | A package matches a malicious-package record |
| `2` | The check could not complete, including an unreadable lockfile or an unavailable OSV service |

The check fails closed. It reads all OSV result pages and runs with Node built-ins before `node_modules` exists.

## Scope and limits

The check covers known `MAL-*` records. A clean result cannot guarantee safety. It does not inspect package contents, check backend dependencies or replace `pnpm audit` for CVE/GHSA advisories. CI uses the reviewed lockfile without rerunning this OSV check. Unsupported lockfile entries fail the check.

See [dependency security](../security/dependency-security.md) for operational guidance and [ADR-008](../architecture/ADR-008-supply-chain-security.md) for dependency policy.
