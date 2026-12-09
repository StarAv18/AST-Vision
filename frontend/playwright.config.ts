import { defineConfig } from '@playwright/test'
import process from 'node:process'

const remote = process.env.AST_E2E_URL
const python = process.env.AST_PYTHON || 'python'
const executablePath = process.env.AST_CHROMIUM_PATH

export default defineConfig({
  testDir: './tests',
  testMatch: '*.spec.ts',
  timeout: 100000,
  expect: { timeout: 25000 },
  workers: 1,
  reporter: 'list',
  use: {
    baseURL: remote || 'http://localhost:3000',
    launchOptions: executablePath ? { executablePath } : {},
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
    acceptDownloads: true,
  },
  webServer: remote ? undefined : [
    {
      command: `${python} -m uvicorn backend.app.main:app --host 127.0.0.1 --port 8009 --no-access-log`,
      cwd: '..', url: 'http://127.0.0.1:8009/health', reuseExistingServer: !process.env.CI,
    },
    {
      command: 'npm run preview',
      url: 'http://localhost:3000', reuseExistingServer: !process.env.CI,
    },
  ],
})
