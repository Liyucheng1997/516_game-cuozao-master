// node tools/shots/sculpt.mjs 输出名 模型 视角 [更多三元组...]  —— 多张并行截图
import { chromium } from 'playwright-core';
const a = process.argv.slice(2), b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const jobs = []; for (let i = 0; i < a.length; i += 3) jobs.push(a.slice(i, i + 3));
await Promise.all(jobs.map(async ([o, m, v]) => { const p = await b.newPage({ viewport: { width: 1500, height: 820 } }); p.on('pageerror', e => console.log('ERR', e.message)); p.on('console', m => m.type() === 'error' && console.log(m.text()));
  await p.goto(`http://localhost:5516/dev/sculpt.html?m=${m}&v=${encodeURIComponent(v || '')}`); await p.waitForFunction('window.ready', null, { timeout: 30000 }); await p.screenshot({ path: `shots/${o}.png` }); }));
await b.close();
