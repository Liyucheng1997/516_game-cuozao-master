// node tools/shots/page.mjs 名字 路径 [名字 路径 ...]  —— 并行（最多 4 页同时）
import { chromium } from 'playwright-core';
const a = process.argv.slice(2), b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const jobs = []; for (let i = 0; i < a.length; i += 2) jobs.push([a[i], a[i + 1]]);
const run = async () => { for (let j; (j = jobs.shift());) { const p = await b.newPage({ viewport: { width: 1600, height: 900 } }); p.on('pageerror', e => console.log(j[0], 'ERR', e.message)); p.on('console', m => !/404|vite|X3595/.test(m.text()) && console.log(j[0], m.text().slice(0, 1800)));
  await p.goto('http://localhost:5516/' + j[1]); await p.waitForFunction('window.ready', null, { timeout: 25000 }).catch(() => console.log(j[0], 'timeout')); await p.screenshot({ path: `shots/${j[0]}.png` }); await p.close(); } };
await Promise.all([run(), run(), run(), run()]); await b.close();
