import { defineConfig, devices } from '@playwright/test'; // Import Playwright helpers for config and device presets

export default defineConfig({ // Export configuration object for Playwright
  testDir: './tests/playwright', // Directory containing Playwright specs
  timeout: 30 * 1000, // Global test timeout (30 seconds)
  expect: {
    timeout: 5 * 1000, // Expect assertion timeout (5 seconds)
  },
  fullyParallel: true, // Allow tests to run in parallel when possible
  retries: process.env.CI ? 2 : 0, // Retry failed tests twice on CI, none locally
  reporter: 'list', // Use list reporter for console output
  use: {
    baseURL: 'http://127.0.0.1:4173', // Base URL used by page.goto and other navigations
    trace: 'on-first-retry', // Capture trace when retrying a failed test
    screenshot: 'only-on-failure', // Take screenshots on failures for debugging
  },
  webServer: {
    command: 'PORT=4173 npm start', // Command to launch the app before running tests
    url: 'http://127.0.0.1:4173', // URL checked to ensure server is ready
    reuseExistingServer: !process.env.CI, // Reuse server between runs locally to save time
    timeout: 120 * 1000, // Time to wait for server startup (120 seconds)
  },
  projects: [ // Define browser/device projects
    {
      name: 'chromium', // Run tests using Chromium browser
      use: { ...devices['Desktop Chrome'] }, // Apply Desktop Chrome device settings
    },
  ],
});
