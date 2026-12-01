import { defineConfig } from '@playwright/test';
import process from 'node:process';

const port = process.env.DEMO_PORT || "5171";
if (!/^\d+$/.test(port)) {
  throw new Error("DEMO_PORT must be a port number");
}
const baseURL = `http://127.0.0.1:${port}`;

export default defineConfig({
  testDir: './e2e/demo',
  timeout: 30_000,
  retries: 0,
  use: {
    baseURL,
    headless: true,
  },
  webServer: {
    // Against the production build, not the dev server: dev-only code
    // paths (HMR, unminified bundles) are not what ships, and the gate
    // scans dist/, not src/.
    command: `npm run build && npx vite preview --port ${port} --strictPort --host 127.0.0.1`,
    url: baseURL,
    reuseExistingServer: false,
    timeout: 120_000,
  },
  projects: [
    { name: '1440x900', use: { viewport: { width: 1440, height: 900 } } },
    { name: '1280x720', use: { viewport: { width: 1280, height: 720 } } },
  ],
});
