// Opens the real game page in a visible browser and runs a brain on it, live, twice.
// Usage: node live/watch.mjs live/natural-38.57.js   (uses your installed Chrome)
import fs from 'fs';
import { chromium } from 'playwright-core';

const url = process.env.QWOP_URL || 'https://foddy.net/legacy/Athletics.html';
const browser = await chromium.launch({
  headless: !!process.env.HEADLESS,
  ...(process.env.QWOP_CHROME ? { executablePath: process.env.QWOP_CHROME } : { channel: process.env.QWOP_CHANNEL || 'chrome' }),
  args: [
    '--window-size=1200,860',
    ...(process.env.QWOP_NO_SANDBOX
      ? ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']
      : []),
  ],
});
const page = await browser.newPage({ viewport: { width: 1180, height: 760 } });
await page.goto(url);
await page.evaluate(fs.readFileSync(process.argv[2], 'utf8'));
for (const r of await page.evaluate(() => window.__runs))
  console.log(`${r.won ? 'finished' : 'fell'}: game clock ${r.clock.toFixed(2)} s, stopwatch ${r.stopwatch.toFixed(2)} s`);
await page.waitForTimeout(8000);
await browser.close();
