import { chromium } from 'playwright';
import express from 'express';
import fs from 'node:fs';
import assert from 'node:assert/strict';
// Run after the production build with Chrome and ffmpeg installed.
import { execFileSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'booklyn-'));
const folder = path.join(tmp, 'sample');
fs.mkdirSync(path.join(folder, 'nested'), { recursive: true });
for (let i = 1; i <= 14; i++)
  fs.writeFileSync(path.join(folder, 'nested', 'Story' + i + '.txt'), 'Hello reader. “Good morning!”');
fs.writeFileSync(path.join(folder, 'skip.xyz'), 'skip');
const ff = (...args) => execFileSync('ffmpeg', ['-loglevel', 'error', ...args], { cwd: tmp });
ff('-f', 'lavfi', '-i', 'color=c=red:s=100x120', '-frames:v', '1', 'cover.jpg');
for (const filename of ['Track.mp3', 'Chapter.m4b']) {
  ff(
    '-f',
    'lavfi',
    '-i',
    'sine=frequency=220:duration=8',
    '-i',
    'cover.jpg',
    '-map',
    '0:a',
    '-map',
    '1:v',
    '-c:v',
    'copy',
    '-disposition:v',
    'attached_pic',
    'sample/' + filename,
  );
}
const app = express();
let state = Object.values(JSON.parse(fs.readFileSync('data/booklynn-sync.json')).accounts)[0];
state.books = [];
app.use(express.json(), express.static('dist'));
app.use('/api/sync', (req, res) => {
  if (req.body?.state) state = req.body.state;
  res.json({ state, seriesCatalog: [] });
});
app.post('/api/cast', (req, res) => res.json(req.body.lines.map((_, i) => (i ? 'Alice' : 'narrator'))));
app.use('/api', (req, res) => res.json({ recommendations: [] }));
const server = app.listen(0, '127.0.0.1');
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
page.setDefaultTimeout(4000);
page.on('pageerror', (err) => console.error(err.message));
page.on('dialog', (d) => d.accept());
await page.route('https://**', (r) => r.abort());
await page.addInitScript(() => {
  window.spoken = [];
  const voices = ['A', 'B'].map((name) => ({ name, lang: 'en-US' }));
  Object.defineProperty(window, 'speechSynthesis', {
    value: {
      cancel() {},
      getVoices: () => voices,
      speak(u) {
        spoken.push([u.text, u.voice?.name]);
        setTimeout(() => u.onend(), 20);
      },
    },
  });
  window.SpeechSynthesisUtterance = class {
    constructor(text) {
      this.text = text;
    }
  };
});
const lib = () => page.locator('nav').getByText('Library', { exact: true }).click();
try {
  await page.goto('http://127.0.0.1:' + server.address().port);
  await lib();
  await page.locator('header button[title*="Night"]').dblclick({ force: true });
  assert(await page.locator('html').evaluate((e) => e.classList.contains('dark-theme')));
  await page.locator('[webkitdirectory]').setInputFiles(folder);
  await page.getByText('Story14', { exact: true }).first().waitFor();
  for (let i = 0; i < 50 && !state.books.length; i++) await page.waitForTimeout(100);
  console.log(
    'records',
    state.books.length,
    'cover',
    state.books.find((b) => b.title === 'Track')?.coverUrl?.length,
    'width',
    await page.evaluate(() => document.documentElement.scrollWidth),
  );
  assert.equal(state.books.length, 16);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
  assert(state.books.find((b) => b.title === 'Chapter').coverUrl);
  await page.reload();
  await lib();
  await page.locator('[webkitdirectory]').setInputFiles(folder);
  await page.getByText(/Saved 0 on this device.*17 skipped/).waitFor();
  await page.waitForTimeout(3700);
  for (const title of ['Track', 'Chapter']) {
    await page.getByText(title, { exact: true }).first().click();
    await page.getByText('Audiobook', { exact: true }).first().click();
    await page.waitForFunction(() => document.querySelector('audio').currentTime > 0.1);
    console.log('playing', title);
    await page.locator('nav').getByText('Library', { exact: true }).click();
  }
  await page.getByText('Story14', { exact: true }).first().click();
  for (const name of ['Standard TTS', 'AI Multi-Voice']) {
    await page.getByText(name, { exact: true }).first().click();
    await page.waitForFunction((n) => spoken.length === n, name === 'Standard TTS' ? 2 : 4);
    console.log(await page.evaluate(() => spoken));
  }
  assert.equal(await page.evaluate(() => spoken.at(-1)[1]), 'B');
  await page.route('**/api/cast', (r) => r.fulfill({ status: 503 }));
  await page.waitForFunction(() => !document.querySelector('[role=status]')?.textContent);
  await page.getByText('AI Multi-Voice', { exact: true }).first().click();
  await page.waitForFunction(() => spoken.length === 6);
  assert.deepEqual(await page.evaluate(() => spoken.slice(-2).map((x) => x[1])), ['A', 'B']);
  assert(state.books.find((b) => b.title === 'Track').coverUrl);
} catch (e) {
  console.log((await page.locator('body').innerText()).slice(0, 500));
  throw e;
} finally {
  await browser.close();
  server.close();
  fs.rmSync(tmp, { recursive: true });
}
