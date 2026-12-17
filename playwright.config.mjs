import { defineConfig } from '@playwright/test';

const baseURL = 'http://127.0.0.1:4178';
const outDir = 'node_modules/.cache/archive-browser';

export default defineConfig({
  testDir: './tests/browser',
  workers: 2,
  use: {
    baseURL,
    viewport: { width: 375, height: 812 },
    serviceWorkers: 'block',
    trace: 'retain-on-failure',
  },
  projects: ['chromium', 'firefox', 'webkit'].map(browserName => ({
    name: browserName,
    use: { browserName },
  })),
  webServer: {
    command: `vite build --outDir ${outDir} && vite preview --outDir ${outDir} --host 127.0.0.1 --port 4178 --strictPort`,
    url: baseURL,
    env: {
      VITE_SUPABASE_URL: baseURL,
      VITE_SUPABASE_PUBLISHABLE_KEY: 'browser-test',
    },
  },
});
