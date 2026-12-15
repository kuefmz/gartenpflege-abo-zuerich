import { defineConfig, devices } from '@playwright/test';
export default defineConfig({
  testDir: './tests/browser',
  timeout: 30000,
  use: { baseURL: 'http://127.0.0.1:4322', ...devices['iPhone 13'], browserName: 'chromium', headless: true },
  webServer: {
    command: 'npm run dev -- --port 4322',
    url: 'http://127.0.0.1:4322/',
    reuseExistingServer: false,
    timeout: 120000,
    env: { PUBLIC_LAUNCH_READY: 'true', ENABLE_ENQUIRIES: 'true' }
  }
});
