// Copyright © 2026 Victor Rodrigues (@victorrodriguessf). Consulte LICENSE.
// Os testes rodam na instalação de demonstração (dados fictícios), numa pasta nova a cada execução.
import { defineConfig } from '@playwright/test';
const pasta = process.env.E2E_DATA_DIR || `test-results/guide-store-${Date.now()}`;
process.env.E2E_DATA_DIR = pasta;
export default defineConfig({
  testDir: './tests', testMatch: '*.spec.ts', workers: 1, reporter: 'list',
  use: { baseURL: 'http://127.0.0.1:3100', headless: true },
  webServer: { command: 'npm run demo', env: { PORT: '3100', GUIDE_DATA_DIR: pasta }, url: 'http://127.0.0.1:3100/api/health', reuseExistingServer: false },
});
