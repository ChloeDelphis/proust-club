import { buildPnpmSteps, type SafeSubcommand, isSafePnpmArg, runSafePnpm, validateSafePnpmArgs } from './safePnpm'

describe('validateSafePnpmArgs', () => {
  it('rejects a package spec on install — pnpm treats "install <pkg>" as "add <pkg>"', () => {
    expect(validateSafePnpmArgs('install', ['lodash'])).toMatch(/safe:add/)
  })

  it('rejects install flags even when they could change resolution', () => {
    expect(validateSafePnpmArgs('install', ['--no-frozen-lockfile'])).toMatch(/safe:install/)
  })

  it('allows install with no args', () => {
    expect(validateSafePnpmArgs('install', [])).toBeNull()
  })

  it('allows package specs on add/update/remove', () => {
    expect(validateSafePnpmArgs('add', ['lodash'])).toBeNull()
    expect(validateSafePnpmArgs('update', ['lodash'])).toBeNull()
    expect(validateSafePnpmArgs('remove', ['lodash'])).toBeNull()
  })

  it('allows update with no args — updating everything is legitimate', () => {
    expect(validateSafePnpmArgs('update', [])).toBeNull()
  })

  it('rejects remove with no args — nothing to remove', () => {
    expect(validateSafePnpmArgs('remove', [])).toMatch(/at least one package/)
  })
})

describe('isSafePnpmArg', () => {
  it('accepts ordinary package specs', () => {
    expect(isSafePnpmArg('lodash')).toBe(true)
    expect(isSafePnpmArg('@scope/pkg')).toBe(true)
    expect(isSafePnpmArg('lodash@4.17.21')).toBe(true)
    expect(isSafePnpmArg('lodash@^4.17.21')).toBe(false) // this repo pins exact versions anyway
  })

  it('accepts file:/git:/https: sources', () => {
    expect(isSafePnpmArg('file:../local-pkg')).toBe(true)
    expect(isSafePnpmArg('git+https://github.com/user/repo.git')).toBe(true)
  })

  it('rejects flag injection — a leading "-" is never a package spec', () => {
    // Regression test: an injected --registry flag would silently repoint dependency resolution
    // to an attacker-controlled registry — bypassing check:supply-chain entirely, since it only
    // checks name@version identity against OSV, not where the tarball actually came from.
    expect(isSafePnpmArg('--registry=https://attacker.example/')).toBe(false)
    expect(isSafePnpmArg('--registry')).toBe(false)
    // Split across two argv entries, "https://attacker.example/" alone still looks like a
    // harmless URL-shaped string — this is the case the character class alone can't catch.
    expect(isSafePnpmArg('-r')).toBe(false)
  })

  it('rejects shell metacharacters', () => {
    expect(isSafePnpmArg('lodash; rm -rf /')).toBe(false)
    expect(isSafePnpmArg('lodash && echo pwned')).toBe(false)
    expect(isSafePnpmArg('$(whoami)')).toBe(false)
    expect(isSafePnpmArg('lodash|cat')).toBe(false)
    expect(isSafePnpmArg('lodash"')).toBe(false)
    expect(isSafePnpmArg('lodash with spaces')).toBe(false)
  })
})

describe('buildPnpmSteps', () => {
  it.each<[SafeSubcommand, string[], string]>([
    ['install', [], '--ignore-scripts'],
    ['add', ['lodash@4.17.21', 'zod'], '--ignore-scripts'],
    ['update', ['lodash'], '--ignore-scripts'],
    ['update', [], '--ignore-scripts'],
    ['remove', ['lodash', 'zod'], '--config.ignore-scripts=true'],
  ])('%s %j resolves without scripts, checks the new lockfile and freezes installation', (command, args, flag) => {
    expect(buildPnpmSteps(command, args)).toEqual([
      [command, ...args, '--lockfile-only', flag],
      ['check:supply-chain'],
      ['install', '--frozen-lockfile'],
    ])
  })
})

describe('runSafePnpm', () => {
  it('runs the frozen install only after a successful check', () => {
    const run = vi.fn(() => 0)
    expect(runSafePnpm('install', [], run)).toBe(0)
    expect(run.mock.calls).toEqual([
      [['install', '--lockfile-only', '--ignore-scripts']],
      [['check:supply-chain']],
      [['install', '--frozen-lockfile']],
    ])
  })

  it('stops before checking if resolution fails', () => {
    const run = vi.fn(() => 1)
    expect(runSafePnpm('add', ['missing-package'], run)).toBe(1)
    expect(run).toHaveBeenCalledExactlyOnceWith(['add', 'missing-package', '--lockfile-only', '--ignore-scripts'])
  })

  it.each<[SafeSubcommand, string[]]>([
    ['install', []],
    ['remove', ['lodash']],
    ['add', ['lodash']],
    ['update', []],
  ])('%s stops on a detection or an incomplete check and preserves the exit code', (command, args) => {
    for (const code of [1, 2]) {
      const run = vi.fn((step: string[]) => (step[0] === 'check:supply-chain' ? code : 0))
      expect(runSafePnpm(command, args, run)).toBe(code)
      expect(run).toHaveBeenCalledTimes(2)
      expect(run).toHaveBeenLastCalledWith(['check:supply-chain'])
    }
  })

  it('never retries a rejected frozen install with a mutable lockfile', () => {
    const run = vi.fn((step: string[]) => (step.includes('--frozen-lockfile') ? 1 : 0))
    expect(runSafePnpm('install', [], run)).toBe(1)
    expect(run).toHaveBeenCalledTimes(3)
    expect(run).toHaveBeenLastCalledWith(['install', '--frozen-lockfile'])
  })
})
