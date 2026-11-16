import { defineConfig } from '@playwright/test';

const environment = {
  VITE_API_URL: 'http://127.0.0.1:5199',
  VITE_FIREBASE_PROJECT_ID: 'phase7-browser-fixture',
  VITE_FIREBASE_API_KEY: 'test_fixture_without_credentials',
  VITE_FIREBASE_APP_ID: '1:123456789:web:fixture',
};

export default defineConfig({
  testDir: './test/browser',
  workers: 1,
  reporter: 'list',
  use: {
    browserName: 'chromium',
    launchOptions: { executablePath: process.env.PHASE7_BROWSER_BINARY || undefined },
  },
  webServer: [
    { command: 'npm run dev -- --host 127.0.0.1', url: 'http://127.0.0.1:5174', env: environment },
    { command: 'npm --prefix ../admin-web run dev -- --host 127.0.0.1', url: 'http://127.0.0.1:5173', env: environment },
  ],
});
