/**
 * 音频地址代理 · Cloudflare Worker
 *
 * 官方音频是签名直链（约 10 小时过期），官方接口又不发 CORS 头，
 * 浏览器拿不到新地址，所以线上必须有一个代理。
 *
 * 部署：
 *   1) npm i -g wrangler && wrangler login
 *   2) wrangler deploy server/worker.js --name siren-src
 *   3) 把 worker 地址填进 config.js 的 mediaApi
 *
 * 接口：
 *   GET /src?cid=306858  →  { "url": "https://res01.hycdn.cn/...mp3" }
 */

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET,OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...CORS },
  });

export default {
  async fetch(request) {
    const url = new URL(request.url);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });

    if (url.pathname === '/src') {
      const cid = String(url.searchParams.get('cid') || '').trim();
      if (!/^\d{4,8}$/.test(cid)) return json({ error: 'bad_cid' }, 400);
      try {
        const r = await fetch(`https://monster-siren.hypergryph.com/api/song/${cid}`, {
          headers: { Referer: 'https://monster-siren.hypergryph.com/' },
        });
        const j = await r.json();
        return json({ url: (j && j.data && j.data.sourceUrl) || '' });
      } catch (e) {
        return json({ url: '', error: String(e && e.message) }, 502);
      }
    }

    return json({ error: 'not_found' }, 404);
  },
};
