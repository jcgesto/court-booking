import type { TestUserConfig } from 'vitest/config'

/** Vitest options shared by the unit, integration and e2e configs. */
export const sharedTestOptions = {
  // Before each test: spies from vi.spyOn get their original back, and every
  // mock forgets its calls.
  restoreMocks: true,
  clearMocks: true,
} satisfies TestUserConfig
