import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { readFile, rm, unlink, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { PNG } from 'pngjs';
import { draw, importArt, normalizePNG, repair } from '../tools/art.mjs';
import { getSpec, json } from '../tools/project.mjs';
import { create } from '../tools/plan.mjs';
import { validate } from '../tools/qa.mjs';

function sample(width = 64, height = 64, empty = false) {
  const png = new PNG({ width, height });
  png.data.fill(0);
  if (!empty) png.data[3] = 255;
  return PNG.sync.write(png);
}

test('PNG imports check shape, signature, dimensions, CRC and opacity', () => {
  assert.throws(() => normalizePNG(Buffer.from('unrecognized')));
  assert.throws(() => normalizePNG(sample(48, 48)));
  assert.throws(() => normalizePNG(sample(128, 64)));
  assert.throws(() => normalizePNG(sample(64, 64, true)));
  const invalid = sample();
  invalid[invalid.length - 3] ^= 1;
  assert.throws(() => normalizePNG(invalid));
  assert.equal(PNG.sync.read(normalizePNG(sample())).width, 64);
});

test('local image provider, staged review, import, missing image fallback and backup', async t => {
  const { dir } = await create({ id: 'asset-' + randomUUID().slice(0, 10), brief: '点亮星星' });
  t.after(() => rm(dir, { recursive: true, force: true }));
  const requests = [];
  const server = createServer(async (request, response) => {
    let body = '';
    for await (const chunk of request) body += chunk;
    requests.push(JSON.parse(body));
    response.writeHead(200, { 'Content-Type': 'application/json' });
    response.end(JSON.stringify({ data: [{ b64_json: sample().toString('base64') }] }));
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  const overrides = { CF_IMAGE_ENDPOINT: 'http://127.0.0.1:' + server.address().port,
    CF_IMAGE_MODEL: 'test-only', CF_IMAGE_API_KEY: '' };
  for (const [key, value] of Object.entries(overrides)) {
    const original = process.env[key];
    process.env[key] = value;
    t.after(() => { if (original === undefined) delete process.env[key]; else process.env[key] = original; });
  }
  const { file } = await draw(dir, 'star');
  assert.equal(requests[0].model, 'test-only');
  assert.match(requests[0].prompt, /五角星/);
  assert.deepEqual((await getSpec(dir)).art, {});
  await assert.rejects(() => draw(dir, 'star'), /已存在/);
  assert.equal(requests.length, 1);
  await assert.rejects(() => importArt(dir, '../star'));
  const { resource } = await importArt(dir, 'star');
  assert.equal((await getSpec(dir)).art.star, 'texture/star/spriteFrame');
  await assert.rejects(() => importArt(dir, 'star'));
  await writeFile(file, 'invalid');
  await assert.rejects(() => importArt(dir, 'star', true));
  assert.equal(PNG.sync.read(await readFile(resource)).width, 64);
  assert((await validate(dir)).missingMeta.some(f => f.endsWith('star.png')));
  await unlink(resource);
  await assert.rejects(() => validate(dir), /缺少图片/);
  const result = await repair(dir);
  assert.equal(result.record.length, 1);
  assert.equal((await json(result.backup)).art.star, 'texture/star/spriteFrame');
  assert.equal(path.dirname(result.backup), path.join(dir, 'reports'));
  assert.deepEqual((await getSpec(dir)).art, {});
  assert.deepEqual((await repair(dir)).record, []);
  await validate(dir);
});
