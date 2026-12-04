import { defineConfig, chromium } from '@playwright/test';
import { existsSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const PORT = Number(process.env.PORT ?? 4319);
// Use Playwright's own Chromium when it is installed, else the preinstalled one.
const bundled = (() => { try { return chromium.executablePath(); } catch { return ''; } })();
const executablePath = bundled && existsSync(bundled) ? undefined : '/opt/pw-browsers/chromium';

export default defineConfig({
  testDir: 'e2e',
  outputDir: path.join(os.tmpdir(), 'alo-design-test-results'),
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  reporter: 'list',
  use: {
    browserName: 'chromium', baseURL: `http://127.0.0.1:${PORT}/`, trace: 'off', screenshot: 'off',
    viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, launchOptions: { executablePath },
  },
  webServer: { command: `node e2e/server.mjs ${PORT}`, url: `http://127.0.0.1:${PORT}/css/alo.css`, reuseExistingServer: false },
});
