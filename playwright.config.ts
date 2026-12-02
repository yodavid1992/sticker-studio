import { defineConfig, devices } from '@playwright/test'
const external = process.env.STICKER_E2E_URL
export default defineConfig({
  testDir: 'tests/e2e', timeout: 60000, fullyParallel: false, workers: 2,
  use: { baseURL: external ?? 'http://127.0.0.1:5173', trace: 'retain-on-failure', locale: 'en-US' },
  webServer: external ? undefined : { command: 'npm run dev', url: 'http://127.0.0.1:5173/api/health', reuseExistingServer: !process.env.CI, timeout: 35000,
    env: { RATE_LIMIT_MAX_CREATIONS: '25' } },
  projects: [
    { name:'chromium', use: { ...devices['Desktop Chrome'] } },
    { name:'mobile', use: { ...devices['Pixel 7'] } },
    { name:'firefox', use: { ...devices['Desktop Firefox'] } },
    { name:'webkit', use: { ...devices['Desktop Safari'] } },
  ],
})
