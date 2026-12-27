export const SAFE_SUBCOMMANDS = ['add', 'update', 'install', 'remove'] as const
export type SafeSubcommand = (typeof SAFE_SUBCOMMANDS)[number]

export const PROUST_SAFE_PNPM_ENV = 'PROUST_SAFE_PNPM'

// pnpm treats `install <pkg>` as an alias for add. Keep safe:install argument-free.
export function validateSafePnpmArgs(subcommand: SafeSubcommand, extraArgs: string[]): string | null {
  if (subcommand === 'install' && extraArgs.length > 0) {
    return "pnpm safe:install doesn't take any arguments — did you mean `pnpm safe:add`?"
  }
  if (subcommand === 'remove' && extraArgs.length === 0) {
    return 'pnpm safe:remove needs at least one package name.'
  }
  return null
}

// Even install and remove can resolve new versions after a workspace override changes.
// Only the resolution step receives the package arguments validated by the CLI.
export function buildPnpmSteps(subcommand: SafeSubcommand, extraArgs: string[]): string[][] {
  // pnpm 11 remove rejects --ignore-scripts as a CLI option but accepts the config form.
  const ignoreScripts = subcommand === 'remove' ? '--config.ignore-scripts=true' : '--ignore-scripts'
  return [
    [subcommand, ...extraArgs, '--lockfile-only', ignoreScripts],
    ['check:supply-chain'],
    ['install', '--frozen-lockfile'],
  ]
}

// Package specs pnpm accepts: name (with optional @scope), optional @version/@range, or a
// file:/git:/https: source. No shell metacharacters — the CLI wrapper spawns pnpm with
// `shell: true` (needed on Windows to resolve the pnpm.cmd shim), so args must be validated
// before use rather than relying on quoting to neutralize them.
//
// Rejecting a leading `-` is not just character hygiene — it's the actual security boundary.
// `=` isn't in the character class above, so `--registry=<url>` is already rejected by the class
// check alone — but `--registry <url>` split across two separate argv entries is not: `<url>` on
// its own is a "safe"-looking string. Either form, if it slipped through, would let pnpm resolve
// that one package from an attacker-controlled registry: the poisoned resolution gets written
// into pnpm-lock.yaml, check:supply-chain only checks the requested name@version identity against
// OSV (not the actual tarball's origin), and the final `pnpm install` step re-fetches from that
// same pinned registry — a full bypass of the check this whole mechanism exists to enforce.
// Rejecting any leading `-` closes both forms, current and future flags alike, rather than
// denylisting `--registry` specifically.
const SAFE_PNPM_ARG = /^[A-Za-z0-9@_./:+~-]+$/

export function isSafePnpmArg(arg: string): boolean {
  return !arg.startsWith('-') && SAFE_PNPM_ARG.test(arg)
}

export type PnpmRunner = (args: string[]) => number

// Keep the first failure code. Automatic rollback could discard pre-existing manifest edits.
export function runSafePnpm(subcommand: SafeSubcommand, extraArgs: string[], run: PnpmRunner): number {
  const steps = buildPnpmSteps(subcommand, extraArgs)
  for (const step of steps) {
    const exitCode = run(step)
    if (exitCode !== 0) {
      return exitCode
    }
  }
  return 0
}
