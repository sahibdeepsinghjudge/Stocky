// Renders reel.html to frames and pipes them to ffmpeg. Usage: node render.mjs <out.mp4> [stillsAt=1,2,3]
import puppeteer from 'puppeteer-core';
import { spawn } from 'node:child_process';
import path from 'node:path';
const [outFile, stills] = process.argv.slice(2);
const FPS = 30;
const browser = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: true, args: ['--allow-file-access-from-files', '--font-render-hinting=none'] });
const page = await browser.newPage();
await page.setViewport({ width: 1080, height: 1920, deviceScaleFactor: 1 });
await page.goto('file://' + path.resolve('reel.html'));
await page.evaluate(() => document.fonts.ready);
const dur = await page.evaluate(() => window.DURATION);
if (stills) {
  for (const s of stills.split(',')) { await page.evaluate(t => render(t), +s); await page.screenshot({ path: `${outFile}_${s}.jpg`, quality: 80 }); }
} else {
  const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-i', '-',
    '-c:v', 'libx264', '-preset', 'medium', '-crf', '17', '-pix_fmt', 'yuv420p', outFile], { stdio: ['pipe', 'inherit', 'inherit'] });
  const n = Math.ceil(dur * FPS);
  for (let i = 0; i < n; i++) {
    await page.evaluate(t => render(t), i / FPS);
    const buf = await page.screenshot({ type: 'jpeg', quality: 95 });
    if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r));
    if (i % 150 === 0) console.log(`frame ${i}/${n}`);
  }
  ff.stdin.end(); await new Promise(r => ff.on('close', r));
}
console.log(JSON.stringify(await page.evaluate(() => ({ dur: window.DURATION, cues: window.CUES }))));
await browser.close();
