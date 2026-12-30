import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const states = { start: '首屏', hint: '提示', paused: '暂停', won: '过关', failure: '失败现场' };
const phases = { ready: '待操作', running: '进行中', paused: '暂停', won: '过关', lost: '超时' };
const controls = { hint: '提示', pause: '暂停', advance: '继续', restart: '重来' };

function escape(value) {
  return String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
}

async function captures(folder, width) {
  const frames = [];
  for (const [id, label] of Object.entries(states)) {
    const file = path.join(folder, width + '-' + id + '.png');
    try {
      const png = await readFile(file, 'base64');
      frames.push('<figure><img alt="' + label + '" src="data:image/png;base64,' + png +
        '"><figcaption>' + label + '</figcaption></figure>');
    } catch (error) { if (error.code !== 'ENOENT') throw error; }
  }
  return frames.join('');
}

function rows(steps) {
  return steps.map(({ id, x, y, phase, moves, level, hints }, i) => {
    const name = id.startsWith('cell') ? '第 ' + (Number(id.slice(4)) + 1) + ' 格'
      : id === 'advance' && phase === 'ready' ? '下一关' : controls[id] ?? id;
    const data = [i + 1, name, x + ', ' + y, phases[phase] ?? phase, level, moves, hints];
    return '<tr>' + data.map(cell => '<td>' + escape(cell) + '</td>').join('') + '</tr>';
  }).join('');
}

export async function report(folder, spec, results, live, expected) {
  const file = path.join(folder, 'index.html');
  const buttons = [], panels = [];
  const passed = results.filter(r => r.ok).length;
  const success = passed === expected;
  const initial = Math.max(0, results.findIndex(r => !r.ok));
  for (const [i, result] of results.entries()) {
    const { viewport: { width, height }, steps, errors, failure, ok } = result;
    const title = width + ' × ' + height;
    const failures = [...new Set([failure, ...errors].filter(Boolean))];
    const selected = i === initial;
    buttons.push('<button aria-pressed="' + selected + '" aria-controls="screen-' + i +
      '"><i class="' + (ok ? 'ok' : 'failed') + '"></i>' + title + '</button>');
    panels.push(`<section id="screen-${i}" ${selected ? '' : 'hidden'}>
      <div class="summary"><b>${title}</b><span>${steps.length} 次触控　/　${errors.length} 条浏览器错误</span></div>
      ${failures.length ? '<pre>' + escape(failures.join('\n')) + '</pre>' : ''}
      <div class="frames">${await captures(folder, width)}</div>
      <details ${ok ? '' : 'open'}><summary>触控记录 · ${steps.length} 步</summary>
      <div class="scroll"><table><thead><tr><th>步骤</th><th>操作</th><th>坐标</th><th>状态</th><th>关卡</th><th>步数</th><th>提示</th></tr></thead>
      <tbody>${rows(steps)}</tbody></table></div></details>
    </section>`);
  }
  const title = escape(spec.title);
  const html = `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title} · CocosFrame 试玩报告</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#0c1120;color:#f2f5ff;font:15px/1.55 system-ui,sans-serif;font-variant-numeric:tabular-nums}
main{max-width:1120px;margin:auto;padding:32px 32px 56px}header,.summary,.heading,nav{display:flex;align-items:center;gap:16px}
header,.summary,.heading{justify-content:space-between}header{color:#adbbd5;font-size:13px;padding-bottom:20px;border-bottom:1px solid #283248}
header b{color:#d5ddff;letter-spacing:1px}header b::before{content:'✦';color:#ffd577;margin-right:10px;font-size:21px}
h1{margin:0 0 5px;line-height:1.2;font-size:clamp(25px,4.5vw,46px);overflow-wrap:anywhere}p{margin:0;color:#9eafcd}
.heading{margin:34px 0}.status{font-weight:700;white-space:nowrap;background:#152441;padding:9px 16px;border-radius:30px}
.ok{color:#88ecd2}.failed{color:#ffac9a}nav{gap:9px;flex-wrap:wrap}button{cursor:pointer;font:inherit;font-weight:600;color:#becce3;border-radius:10px;background:#182135;border:1px solid #303c51;padding:9px 20px}
button[aria-pressed=true]{border-color:#7ce1ff;color:white;background:#1a3451}i{display:inline-block;width:7px;height:7px;background:currentColor;border-radius:50%;margin-right:10px}
.summary{margin:27px 0 14px;color:#acbed9;font-size:14px}.summary b{color:white;font-size:16px}.frames{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:16px}
figure{margin:0;background:#151e30;border-radius:15px;overflow:hidden;border:1px solid #283653}
img{display:block;width:100%;height:auto}figcaption{font-size:14px;text-align:center;padding:10px;color:#c9d4e9}
pre{padding:18px;background:#341f2b;color:#ffc3ae;white-space:pre-wrap;overflow-wrap:anywhere;border-radius:12px}
details{margin-top:20px;padding:16px 20px;border-radius:12px;border:1px solid #283653}summary{cursor:pointer}.scroll{overflow:auto}
table{width:100%;min-width:560px;text-align:left;border-collapse:collapse;margin-top:12px}td,th{padding:10px;border-top:1px solid #233049}th{color:#afbfdd}
footer{font-size:13px;color:#93a4bf;margin-top:26px}@media(max-width:720px){main{padding:18px 16px 30px}.frames{grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
header,.summary,.heading{flex-wrap:wrap;gap:8px}button{padding:8px;font-size:13px}nav{gap:6px}i{margin-right:5px}.heading{margin:24px 0}.status{font-size:14px;padding:6px 10px}}
</style></head><body><main>
<header><b>CocosFrame</b><span>试玩报告　/　${live ? 'Creator 预览' : 'Web Mobile'}</span></header>
<div class="heading"><div><h1>${title}</h1><p>${escape(spec.id)}　·　${spec.size} × ${spec.size}　·　${spec.seconds} 秒　·　种子 ${spec.seed}</p></div>
<div class="status ${success ? 'ok' : 'failed'}">${passed} / ${expected} 个视口通过</div></div>
<nav aria-label="切换视口">${buttons.join('')}</nav>${panels.join('')}
<footer>浏览器触控测试　·　${new Date().toISOString()}　·　格子从左到右、从上到下编号，坐标单位为 CSS 像素。</footer>
</main><script>
for(const button of document.querySelectorAll('nav button')) button.onclick=()=>{
  for(const item of document.querySelectorAll('nav button')) item.setAttribute('aria-pressed',String(item===button))
  for(const panel of document.querySelectorAll('section')) panel.hidden=panel.id!==button.getAttribute('aria-controls')
}
</script></body></html>`;
  await writeFile(file, html);
  return file;
}
