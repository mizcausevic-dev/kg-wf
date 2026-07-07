import { test, expect } from '@playwright/test';
import { pathToFileURL } from 'node:url';
import path from 'node:path';

const demoUrl = pathToFileURL(path.resolve('demo/rum.html')).href;

const VALID_RATINGS = ['good', 'needs-improvement', 'poor'];

const gtagCalls = (page) => page.evaluate(() => window.__gtagCalls || []);

test('real web_vitals gtag events fire with numeric values and valid ratings', async ({ page }) => {
  await page.goto(demoUrl);

  // A real interaction generates event-timing entries (INP material) and
  // finalizes LCP candidates under reportAllChanges.
  await page.click('#cta');
  await page.mouse.click(300, 400);

  await expect
    .poll(
      async () => (await gtagCalls(page)).filter((c) => c[0] === 'event' && c[1] === 'web_vitals').length,
      { timeout: 10_000 }
    )
    .toBeGreaterThan(0);

  const vitals = (await gtagCalls(page)).filter((c) => c[0] === 'event' && c[1] === 'web_vitals');
  for (const [, , params] of vitals) {
    expect(['LCP', 'CLS', 'INP']).toContain(params.metric_name);
    expect(typeof params.metric_value).toBe('number');
    expect(Number.isFinite(params.metric_value)).toBe(true);
    expect(VALID_RATINGS).toContain(params.metric_rating);
    expect(typeof params.page_path).toBe('string');
  }
});

test('a [data-kg-track] click fires kg_interaction with its label', async ({ page }) => {
  await page.goto(demoUrl);
  await page.click('#cta');

  await expect
    .poll(async () =>
      (await gtagCalls(page)).some(
        (c) => c[0] === 'event' && c[1] === 'kg_interaction' && c[2] && c[2].label === 'demo-cta'
      )
    )
    .toBe(true);
});
