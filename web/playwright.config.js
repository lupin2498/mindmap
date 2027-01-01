import { defineConfig, devices } from '@playwright/test';

const PORT = 8123;
const window = { viewport: { width: 1280, height: 800 } };
const TOUCH = /touch\.spec/;

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  timeout: 20_000,
  reporter: process.env.CI ? [['list'], ['github']] : 'list',
  use: {
    baseURL: `http://localhost:${PORT}/mindmap/`,
    locale: 'vi-VN',
    timezoneId: 'Asia/Ho_Chi_Minh',
    // Without it, Chrome for Linux cannot give downloads Vietnamese names.
    launchOptions: { env: { ...process.env, LC_ALL: 'C.UTF-8' } },
  },
  webServer: { command: `node tools/serve.js ${PORT}`, port: PORT },
  projects: [
    { name: 'chrome', use: { ...devices['Desktop Chrome'], ...window }, testIgnore: TOUCH },
    { name: 'edge', use: { ...devices['Desktop Edge'], ...window, channel: 'msedge' }, testIgnore: TOUCH },
    { name: 'firefox', use: { ...devices['Desktop Firefox'], ...window }, testIgnore: TOUCH },
    { name: 'safari', use: { ...devices['Desktop Safari'], ...window }, testIgnore: TOUCH },
    { name: 'android', use: devices['Pixel 7'], testMatch: TOUCH },
    { name: 'iphone', use: devices['iPhone 14'], testMatch: TOUCH },
  ],
});
