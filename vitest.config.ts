import { configDefaults, defineConfig } from 'vitest/config'
import { sharedTestOptions } from './test/shared-test-options.js'
import { testEnvironmentVariables } from './test/test-environment.js'

export default defineConfig({
  // Resolves the path aliases declared in tsconfig.json, including the ones
  // added by `nest g library`. Requires Vite 8, which ships this option.
  resolve: { tsconfigPaths: true },
  test: {
    ...sharedTestOptions,
    globals: true,
    root: './',
    include: ['**/*.spec.ts'],
    // Claude Code's worktrees are whole checkouts inside this one.
    exclude: [...configDefaults.exclude, '.claude/worktrees/**'],
    env: testEnvironmentVariables,
  },
})
