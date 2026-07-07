import { defineConfig } from '@playwright/test';

// Specs open local demo files via file:// URLs. No web server.
export default defineConfig({
  testDir: 'test/e2e',
  projects: [{ name: 'chromium', use: { browserName: 'chromium' } }],
});
