import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { report } from '../tools/report.mjs';
import { defaults } from '../assets/script/game/Rules.ts';
import { root } from '../tools/project.mjs';

test('self-contained HTML keeps failure evidence and safely displays untrusted text', async t => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'cocosframe-html-'));
  t.after(() => rm(dir, { force: true, recursive: true }));
  const png = await readFile(path.join(root, 'docs/screenshots/lights.png'));
  await writeFile(path.join(dir, '390-failure.png'), png);
  const file = await report(dir, { ...defaults, title: '<b>测试</b>' }, [{
    viewport: { width: 390, height: 844 }, steps: [], errors: ['a < b'], failure: '</pre><script>bad()</script>', ok: false,
  }], false, 3);
  const html = await readFile(file, 'utf8');
  assert(html.includes('0 / 3'));
  assert(html.includes('&lt;b&gt;测试'));
  assert(html.includes('a &lt; b'));
  assert(!html.includes('<script>bad()'));
  assert(html.includes('data:image/png;base64,' + png.toString('base64')));
});
