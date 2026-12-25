// 線上網站檢查共用的工具：在 GitHub 的機器上開 Chrome，像一般訪客那樣操作
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pp-'));
spawnSync('npm', ['i', '--silent', '--no-audit', '--no-fund', '--prefix', dir, 'puppeteer-core@24'], { stdio: 'inherit' });
const puppeteer = createRequire(path.join(dir, 'x.js'))('puppeteer-core');
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const sum = { ok: 0, bad: [] };
export function check(name, ok, detail = '') {
  if (ok) { sum.ok++; console.log('✓ ' + name + (detail ? `　${detail}` : '')); } else { sum.bad.push(name); console.log('✗ ' + name + (detail ? `　${detail}` : '')); }
  return ok;
}
export const info = (...a) => console.log('・', ...a);
export const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--lang=zh-TW'] });
export async function open(url, { w = 1280, h = 800, images = false, db = true, slow = null, fresh = true, mobile = false, ctx } = {}) {
  const c = ctx || (fresh ? await browser.createBrowserContext() : browser.defaultBrowserContext());
  const p = await c.newPage();
  p.ctx = c; p.errs = []; p.fail = []; p.imgBad = []; p.imgOk = 0; p.slow = slow;
  await p.setViewport({ width: w, height: h, isMobile: mobile, hasTouch: mobile });
  await p.emulateTimezone('Asia/Taipei');
  p.on('pageerror', (e) => p.errs.push(String(e.message || e).slice(0, 200)));
  p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|ERR_/.test(m.text())) p.errs.push('console: ' + m.text().slice(0, 200)); });
  await p.setRequestInterception(true);
  p.on('request', async (r) => {
    const u = r.url(); const own = u.startsWith('https://jadequarry.github.io/');
    // NEXT：用還沒發布的程式配線上的真實資料來測（只換掉網頁本身的檔案）
    const m = process.env.NEXT !== '0' && u.match(/^https:\/\/jadequarry\.github\.io\/eshop-sale\/(app\.js|style\.css|tags\.js|config\.js|index\.html)?(?:[?#].*)?$/);
    if (m) { const f = m[1] || 'index.html'; return r.respond({ status: 200, contentType: { js: 'text/javascript', css: 'text/css', html: 'text/html' }[f.split('.').pop()], body: fs.readFileSync('site/' + f) }); }
    if (!own && r.resourceType() === 'image' && !images) return r.abort();
    if (!own && r.resourceType() === 'media') return r.abort();
    if (!db && /googleapis\.com\/(v1|token)|identitytoolkit|securetoken/.test(u)) return r.abort();
    if (p.slow && p.slow.re.test(u)) await sleep(p.slow.ms);
    r.continue().catch(() => {});
  });
  p.on('response', (r) => { const u = r.url(); if (u.startsWith('https://jadequarry.github.io/')) { if (r.status() >= 400) p.fail.push(r.status() + ' ' + u); } else if (r.request().resourceType() === 'image') { if (r.status() >= 400) p.imgBad.push(r.status() + ' ' + u); else p.imgOk++; } });
  await p.goto(url, { waitUntil: 'domcontentloaded' });
  return p;
}
export const cards = (p) => p.evaluate(() => [...document.querySelectorAll('.list > .card')].map((c) => ({ t: (c.querySelector('.title') || {}).textContent, nt: (c.querySelector('.nt') || {}).textContent, pct: Number(((c.querySelector('.tag.pct') || {}).textContent || '').replace(/\D/g, '')), when: (c.querySelector('.when') || {}).textContent || '', rate: (c.querySelector('.rate') || {}).textContent || '', tags: [...c.querySelectorAll('.tag')].map((x) => x.textContent), hint: (c.querySelector('.hint:not(.say)') || {}).textContent || '' })));
export const count = (p) => p.evaluate(() => (document.querySelector('.count') || {}).textContent || '');
export async function settle(p, re = /款/, no = /正在讀取/) {
  for (let i = 0; i < 160; i++) { const t = await count(p); if (re.test(t) && !no.test(t)) { await sleep(60); return t; } await sleep(125); }
  return 'TIMEOUT: ' + (await count(p));
}
export const nums = (t) => (t.match(/[\d,]+(?= 款)/g) || []).map((x) => Number(x.replace(/,/g, '')));
export const textBad = (p, sel) => p.evaluate((s) => { const e = document.querySelector(s); const t = e ? e.innerText : '（沒有這個區塊）'; const m = t.match(/.{0,18}(undefined|NaN|\[object|Infinity|null|Invalid Date).{0,18}/); return m ? m[0] : t.trim().length < 2 ? '（空白）' : ''; }, sel);
export const overflow = (p) => p.evaluate(() => { const w = document.documentElement.clientWidth; const g = document.querySelector('#game'); const wide = document.documentElement.scrollWidth > w + 1 || (g && !g.hidden && g.scrollWidth > g.clientWidth + 1); if (!wide) return ''; const e = [...document.querySelectorAll('body *')].find((x) => { const r = x.getBoundingClientRect(); return r.right > w + 2 && r.width > 0 && !x.closest('.regions,.videos'); }); return e ? `${e.tagName}.${e.className}` : '整頁'; });
export async function finish() {
  console.log(`\n通過 ${sum.ok} 項，沒過 ${sum.bad.length} 項${sum.bad.length ? '：\n- ' + sum.bad.join('\n- ') : ''}`);
  await browser.close();
}
