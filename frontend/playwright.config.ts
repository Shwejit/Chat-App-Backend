import { defineConfig, devices } from '@playwright/test'

const baseURL = process.env.E2E_APP_URL || 'http://127.0.0.1:4177'

export default defineConfig({
  testDir: 'tests',
  timeout: 80_000,
  workers: 1,
  use: {
    ...devices['Desktop Chrome'],
    baseURL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    launchOptions: { executablePath: process.env.E2E_CHROME_PATH || undefined },
  },
  webServer: process.env.E2E_APP_URL ? undefined : {
    command: 'npm run preview -- --host 127.0.0.1 --port 4177 --strictPort',
    url: baseURL,
    reuseExistingServer: false,
    env: { BACKEND_ORIGIN: process.env.E2E_BACKEND_ORIGIN || 'http://127.0.0.1:3000' },
  },
})
