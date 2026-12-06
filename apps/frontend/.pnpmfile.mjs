/**
 * Blocks direct dependency changes that bypass the repo's safe:* supply-chain checks.
 * preResolution runs before writes, including no-op commands; --ignore-pnpmfile bypasses it.
 * Keep PROUST_SAFE_PNPM in sync with scripts/safePnpm.ts.
 */

export const hooks = {
  preResolution(_context) {
    if (process.env.PROUST_SAFE_PNPM !== '1') {
      throw new Error(
        "Direct pnpm add/update/install/remove is blocked. Use 'pnpm safe:add', 'pnpm safe:update', " +
          "'pnpm safe:install', or 'pnpm safe:remove' instead — add/update/install run the OSV " +
          'supply-chain check before installing. See docs/features/supply-chain-check.md.',
      )
    }
  },
}
