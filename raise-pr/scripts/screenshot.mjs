#!/usr/bin/env node
// Usage: node screenshot.mjs <url> <out-dir> <label>
// Writes <out-dir>/<label>-desktop.png and <out-dir>/<label>-mobile.png
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { createRequire } from 'node:module';
// Resolve playwright from the repo you run this in (cwd), not from this file's location.
const { chromium } = createRequire(join(process.cwd(), 'noop.js'))('playwright');

const [url, outDir, label] = process.argv.slice(2);
if (!url || !outDir || !label) {
  console.error('usage: screenshot.mjs <url> <out-dir> <label>');
  process.exit(1);
}
mkdirSync(outDir, { recursive: true });

const viewports = {
  desktop: { viewport: { width: 1440, height: 900 } },
  mobile: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
};

const browser = await chromium.launch();
try {
  for (const [name, opts] of Object.entries(viewports)) {
    const page = await browser.newPage(opts);
    // Dev servers compile on first request; allow a slow first load.
    const res = await page.goto(url, { waitUntil: 'networkidle', timeout: 120_000 });
    await page.waitForTimeout(1000); // let fonts/animations settle
    const file = join(outDir, `${label}-${name}.png`);
    await page.screenshot({ path: file });
    console.log(`${file}\tHTTP ${res?.status()}`);
    await page.close();
  }
} finally {
  await browser.close();
}
