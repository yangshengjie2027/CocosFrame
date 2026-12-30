import { createServer } from 'node:http';
import { readFile, realpath, mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { once } from 'node:events';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { report } from './report.mjs';

const mime = {
  '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json',
  '.html': 'text/html', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.webp': 'image/webp', '.wasm': 'application/wasm', '.svg': 'image/svg+xml',
  '.mp3': 'audio/mpeg', '.woff2': 'font/woff2',
};

export async function serve(dir) {
  const root = await realpath(dir);
  const server = createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://127.0.0.1/');
      if (url.pathname === '/favicon.ico') return res.writeHead(204).end();
      const relative = url.pathname === '/' ? 'index.html' : decodeURIComponent(url.pathname.slice(1));
      const file = await realpath(path.resolve(root, relative));
      if (!file.startsWith(root + path.sep) || !['GET', 'HEAD'].includes(req.method)) {
        return res.writeHead(403).end();
      }
      const data = await readFile(file);
      res.writeHead(200, { 'Content-Type': mime[path.extname(file)] || 'application/octet-stream',
        'Cache-Control': 'no-store' }).end(data);
    } catch { res.writeHead(404).end(); }
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return { url: 'http://127.0.0.1:' + server.address().port + '/', close: () => server.close() };
}

export async function playtest(url, spec, reports, { live = false } = {}) {
  await mkdir(reports, { recursive: true });
  const browser = await chromium.launch({
    ...(process.env.CF_CHROME ? { executablePath: process.env.CF_CHROME } : { channel: 'chrome' }),
    args: ['--enable-unsafe-swiftshader'], headless: true,
  });
  const results = [];
  const sizes = live ? [[860, 960]] : [[390, 844], [360, 640], [768, 1024]];
  try {
    for (const [width, height] of sizes) {
      const viewport = { width, height };
      const page = await browser.newPage({ viewport, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
      const errors = [];
      const result = { viewport, steps: [], errors, ok: false };
      results.push(result);
      page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text().slice(0, 600)); });
      page.on('pageerror', error => errors.push(error.message));
      page.on('response', res => { if (res.status() >= 400) errors.push(res.status() + ' ' + res.url()); });
      const shot = async name => {
        const file = width + '-' + name + '.png';
        await page.screenshot({ path: path.join(reports, file) });
        return file;
      };
      const read = () => page.evaluate(() => window.__cocosframe());
      const step = async (id, expected) => {
        const before = await read();
        const [u, v] = before.targets[id];
        const canvas = await page.locator('#GameCanvas').boundingBox();
        assert(canvas, '未找到游戏画布');
        const x = canvas.x + u * canvas.width, y = canvas.y + v * canvas.height;
        assert(x > 0 && x < width && y > 0 && y < height, id + ' 超出可点击区域');
        await page.touchscreen.tap(x, y);
        await page.waitForFunction(expected => {
          const state = window.__cocosframe();
          return Object.entries(expected).every(([key, value]) => state[key] === value);
        }, expected, { timeout: 4000 });
        const { phase, moves, level, hints } = await read();
        result.steps.push({ id, x: Math.round(x), y: Math.round(y), phase, moves, level, hints });
      };
      try {
        const target = new URL(url);
        target.searchParams.set('cf_qa', '1');
        await page.goto(target.href, { waitUntil: 'load', timeout: 30000 });
        await page.waitForFunction(() => typeof window.__cocosframe === 'function', undefined, { timeout: 20000 });
        const start = await read();
        assert.equal(start.id, spec.id);
        assert.equal(start.phase, 'ready');
        assert.equal(start.cells.length, spec.size ** 2);
        await shot('start');
        await step('hint', { hints: 1 });
        await shot('hint');
        await step('cell' + start.next, { moves: 1, phase: 'running' });
        assert.notDeepEqual((await read()).cells, start.cells);
        await step('pause', { phase: 'paused' });
        await shot('paused');
        await step('advance', { phase: 'running' });
        await step('restart', { phase: 'ready', moves: 0, hints: 0 });
        assert.deepEqual((await read()).cells, start.cells);
        for (let i = 0; i < spec.size ** 2; i++) {
          const state = await read();
          if (state.phase === 'won') break;
          assert(state.next >= 0);
          await step('cell' + state.next, { moves: state.moves + 1 });
        }
        assert.equal((await read()).phase, 'won');
        await shot('won');
        await step('advance', { level: 2, phase: 'ready', moves: 0, best: 1 });
        await page.reload();
        await page.waitForFunction(() => window.__cocosframe?.().best === 1, undefined, { timeout: 20000 });
        assert.deepEqual(errors, [], '发现浏览器或资源错误 ' + errors.join(' / '));
        result.ok = true;
      } catch (error) {
        result.failure = error.message;
        await shot('failure').catch(() => {});
        throw new Error(width + '×' + height + ' 试玩失败 ' + [error.message, ...errors].join(' / ') + '，见 ' + reports);
      } finally { await page.close(); }
    }
    return { passed: results.length, reports, report: path.join(reports, 'index.html') };
  } finally {
    await browser.close();
    await writeFile(path.join(reports, 'playtest.json'), JSON.stringify(results, null, 2) + '\n');
    await report(reports, spec, results, live, sizes.length);
  }
}
