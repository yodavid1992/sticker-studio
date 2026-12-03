import { defineConfig, devices } from '@playwright/test'

const external = process.env.STICKER_E2E_URL
const ci = Boolean(process.env.CI)
const baseURL = external ?? (ci ? 'http://127.0.0.1:3000' : 'http://127.0.0.1:5173')

export default defineConfig({
  testDir: 'tests/e2e', timeout: 60000, fullyParallel: false, workers: 2,
  use: { baseURL, trace: 'retain-on-failure', locale: 'en-US' },
  webServer: external ? undefined : { command: ci ? 'npm run start' : 'npm run dev', url: baseURL + '/api/health', reuseExistingServer: !ci, timeout: 35000,
    env: { RATE_LIMIT_MAX_CREATIONS: '25' } },
  projects: [
    { name:'chromium', use: { ...devices['Desktop Chrome'] } },
    { name:'mobile', use: { ...devices['Pixel 7'] } },
    { name:'firefox', use: { ...devices['Desktop Firefox'] } },
    { name:'webkit', use: { ...devices['Desktop Safari'] } },
  ],
})
