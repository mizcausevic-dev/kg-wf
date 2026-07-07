import { test, expect } from '@playwright/test';
import { pathToFileURL } from 'node:url';
import path from 'node:path';

const demoUrl = pathToFileURL(path.resolve('demo/theme.html')).href;

// Token values from demo/theme.html, as Chromium computed rgb().
const BENTO_LIGHT_BG = 'rgb(250, 247, 242)'; // #faf7f2
const BENTO_DARK_BG = 'rgb(23, 20, 18)'; // #171412

test('first load reflects prefers-color-scheme: dark', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto(demoUrl);
  await expect(page.locator('html')).toHaveAttribute('data-mode', 'dark');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'bento');
});

test('first load reflects prefers-color-scheme: light', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto(demoUrl);
  await expect(page.locator('html')).toHaveAttribute('data-mode', 'light');
});

test('toggle flips data-mode and persists kg-mode in localStorage', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto(demoUrl);
  await expect(page.locator('html')).toHaveAttribute('data-mode', 'light');

  await page.click('[data-kg-theme-toggle]');
  await expect(page.locator('html')).toHaveAttribute('data-mode', 'dark');
  expect(await page.evaluate(() => localStorage.getItem('kg-mode'))).toBe('dark');

  await page.click('[data-kg-theme-toggle]');
  await expect(page.locator('html')).toHaveAttribute('data-mode', 'light');
  expect(await page.evaluate(() => localStorage.getItem('kg-mode'))).toBe('light');
});

test('theme setter persists kg-theme and survives reload', async ({ page }) => {
  await page.goto(demoUrl);
  await page.click('[data-kg-theme-set="cosmic"]');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'cosmic');
  expect(await page.evaluate(() => localStorage.getItem('kg-theme'))).toBe('cosmic');

  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'cosmic');
});

test('FOUC check: persisted mode is applied by the head boot before paint', async ({ page }) => {
  // Visit as a light-preference user, flip to dark, persist.
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto(demoUrl);
  await page.click('[data-kg-theme-toggle]');
  await expect(page.locator('html')).toHaveAttribute('data-mode', 'dark');

  await page.reload();

  // The probe ran inline in <head>, before the deferred bundle and before
  // first paint. If the head boot had not run, mode would be null/light and
  // the background would be the light token.
  const snapshot = await page.evaluate(() => window.__kgBootSnapshot);
  expect(snapshot.mode).toBe('dark');
  expect(snapshot.theme).toBe('bento');
  expect(snapshot.bg).toBe(BENTO_DARK_BG);

  // And the settled background equals the pre-paint background: no flash.
  const settledBg = await page.evaluate(
    () => getComputedStyle(document.documentElement).backgroundColor
  );
  expect(settledBg).toBe(snapshot.bg);
  expect(settledBg).not.toBe(BENTO_LIGHT_BG);
});
