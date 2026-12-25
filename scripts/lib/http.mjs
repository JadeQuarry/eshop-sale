// 連線工具：每個網站各自限速、失敗自動重試、逾時中斷。

const realSleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function createHttp({
  fetchImpl = globalThis.fetch,
  userAgent = 'eshop-sale-viewer',
  hosts = {},
  defaults = { concurrency: 2, gapMs: 300 },
  timeoutMs = 30000,
  retries = 3,
  sleep = realSleep,
  log = () => {},
} = {}) {
  const limiters = new Map();
  const stats = {}; // host -> { ok, fail, retry }

  function limiterFor(host) {
    if (!limiters.has(host)) {
      limiters.set(host, { cfg: { ...defaults, ...(hosts[host] || {}) }, active: 0, queue: [], next: 0 });
    }
    return limiters.get(host);
  }
  async function acquire(l) {
    if (l.active >= l.cfg.concurrency) await new Promise((res) => l.queue.push(res));
    else l.active++;
    const now = Date.now();
    const slot = Math.max(now, l.next);
    l.next = slot + l.cfg.gapMs;
    if (slot > now) await sleep(slot - now);
  }
  function release(l) {
    const nextWaiter = l.queue.shift();
    if (nextWaiter) nextWaiter(); // 直接把名額交給下一個
    else l.active--;
  }

  // 回傳 { status, ok, headers, text }；連不上或一直失敗時回傳 status 0
  async function get(url, { redirect = 'follow', headers = {} } = {}) {
    const host = new URL(url).host;
    const l = limiterFor(host);
    const st = (stats[host] ||= { ok: 0, fail: 0, retry: 0 });
    let lastErr = '';
    for (let attempt = 0; attempt <= retries; attempt++) {
      await acquire(l);
      let res = null;
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), timeoutMs);
      try {
        res = await fetchImpl(url, {
          redirect,
          signal: ctrl.signal,
          headers: { 'user-agent': userAgent, accept: '*/*', 'accept-language': 'zh-TW,zh;q=0.9,en;q=0.8', ...headers },
        });
        const status = res.status;
        if (status === 429 || status >= 500) {
          lastErr = 'HTTP ' + status;
          const ra = Number(res.headers.get('retry-after'));
          if (attempt < retries) {
            st.retry++;
            clearTimeout(timer);
            release(l);
            await sleep(Math.min(60000, ra > 0 ? ra * 1000 : 1000 * 3 ** attempt));
            continue;
          }
        }
        const text = redirect === 'manual' && status >= 300 && status < 400 ? '' : await res.text();
        clearTimeout(timer);
        release(l);
        if (status >= 200 && status < 400) st.ok++;
        else st.fail++;
        return { status, ok: status >= 200 && status < 300, headers: res.headers, text };
      } catch (e) {
        clearTimeout(timer);
        release(l);
        lastErr = String(e && e.message ? e.message : e);
        if (attempt < retries) {
          st.retry++;
          await sleep(1000 * 3 ** attempt);
          continue;
        }
      }
    }
    st.fail++;
    log(`連線失敗 ${host}：${lastErr}`);
    return { status: 0, ok: false, headers: new Headers(), text: '', error: lastErr };
  }

  async function getJson(url, opts) {
    const r = await get(url, opts);
    if (!r.ok) return { ...r, json: null };
    try {
      return { ...r, json: JSON.parse(r.text) };
    } catch {
      return { ...r, ok: false, json: null, error: 'JSON 解析失敗' };
    }
  }

  return { get, getJson, stats };
}

// 小工具
export const chunk = (arr, n) => {
  const out = [];
  for (let i = 0; i < arr.length; i += n) out.push(arr.slice(i, i + n));
  return out;
};

// 同時最多跑 n 個工作（實際速度仍受每個網站的限速控制）
export async function pool(items, n, fn) {
  const out = new Array(items.length);
  let i = 0;
  const workers = Array.from({ length: Math.min(n, items.length) }, async () => {
    while (i < items.length) {
      const idx = i++;
      out[idx] = await fn(items[idx], idx);
    }
  });
  await Promise.all(workers);
  return out;
}
