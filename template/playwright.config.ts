import { defineConfig, devices } from '@playwright/test';

const url = 'http://127.0.0.1:4188';

export default defineConfig({
  testDir: 'tests',
  testMatch: '*.spec.ts',
  workers: 1, // varios contextos WebGL a la vez compiten por la GPU
  use: { baseURL: url, channel: 'chrome' }, // el Chrome instalado renderiza con la GPU real
  projects: [
    { name: 'desktop', use: { viewport: { width: 1280, height: 720 } } },
    { name: 'mobile', use: { ...devices['Pixel 7'] } },
  ],
  webServer: {
    command: 'pnpm build && pnpm preview --host 127.0.0.1 --port 4188 --strictPort',
    url,
  },
});
