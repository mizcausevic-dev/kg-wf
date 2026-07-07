import { test, expect } from '@playwright/test';
import { pathToFileURL } from 'node:url';
import path from 'node:path';

const demoUrl = pathToFileURL(path.resolve('demo/triggers.html')).href;

const fires = (page, name) => page.evaluate((n) => (window.__fires && window.__fires[n]) || 0, name);

test('scroll:50 fires once past half the document, and only once', async ({ page }) => {
  await page.goto(demoUrl);
  expect(await fires(page, 'scroll-fired')).toBe(0);

  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await expect(page.locator('#scroll-box')).toHaveClass(/is-open/);
  await expect.poll(() => fires(page, 'scroll-fired')).toBe(1);

  // Scroll away and back past the threshold: once=true means no re-fire.
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(200);
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await page.waitForTimeout(300);
  expect(await fires(page, 'scroll-fired')).toBe(1);
});

test('idle:1000 fires after quiet time and does not re-fire under once=true', async ({ page }) => {
  await page.goto(demoUrl);
  await page.waitForTimeout(400);
  expect(await fires(page, 'idle-fired')).toBe(0); // not yet idle long enough

  await page.waitForTimeout(1400);
  expect(await fires(page, 'idle-fired')).toBe(1);

  await page.waitForTimeout(1300);
  expect(await fires(page, 'idle-fired')).toBe(1); // armed once, spent
});

test('rage-click: three fast clicks in one spot fire it', async ({ page }) => {
  await page.goto(demoUrl);
  await page.mouse.click(500, 400);
  await page.mouse.click(503, 402);
  await page.mouse.click(498, 399);
  await expect.poll(() => fires(page, 'rage-fired')).toBe(1);
});

test('rage-click: a double-click never triggers', async ({ page }) => {
  await page.goto(demoUrl);
  await page.mouse.dblclick(500, 400);
  await page.waitForTimeout(400);
  expect(await fires(page, 'rage-fired')).toBe(0);
});

test('exit-intent fires on a true top-edge exit', async ({ page }) => {
  await page.goto(demoUrl);
  await expect(page.locator('#exit-box')).toBeHidden();

  await page.mouse.move(400, 300); // pointer seen deep in the page first
  await page.mouse.move(400, 0); // then a real top-edge crossing
  await expect(page.locator('#exit-box')).toBeVisible();
  await expect.poll(() => fires(page, 'exit-fired')).toBe(1);
});

test('exit-intent ignores normal in-page mouse movement', async ({ page }) => {
  await page.goto(demoUrl);
  await page.mouse.move(400, 300);
  await page.mouse.move(200, 150);
  await page.mouse.move(600, 80);
  await page.waitForTimeout(300);
  expect(await fires(page, 'exit-fired')).toBe(0);
  await expect(page.locator('#exit-box')).toBeHidden();
});
