/**
 * 零依赖本地服务器：静态文件 + 音频地址代理
 *
 *   node server/serve.mjs        # http://127.0.0.1:5178
 *   PORT=8080 node server/serve.mjs
 *
 * 代理说明：塞壬唱片官方音频是带签名的直链，约 10 小时过期，而官方接口不发
 * CORS 头，浏览器取不到新地址，所以这里由服务端代转一次。
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.PORT || 5178);
const API = 'https://monster-siren.hypergryph.com/api';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
};

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET,OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

http
  .createServer(async (req, res) => {
    const url = new URL(req.url, `http://127.0.0.1:${PORT}`);
    const rel = decodeURIComponent(url.pathname);

    if (req.method === 'OPTIONS') return res.writeHead(204, CORS).end();

    if (rel === '/src') {
      const cid = url.searchParams.get('cid') || '';
      if (!/^\d{4,8}$/.test(cid)) return res.writeHead(400, CORS).end('{"error":"bad_cid"}');
      try {
        const r = await fetch(`${API}/song/${cid}`, {
          headers: { Referer: 'https://monster-siren.hypergryph.com/' },
        });
        const j = await r.json();
        res.writeHead(200, { ...CORS, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
        return res.end(JSON.stringify({ url: (j && j.data && j.data.sourceUrl) || '' }));
      } catch (e) {
        res.writeHead(502, { ...CORS, 'Content-Type': 'application/json; charset=utf-8' });
        return res.end(JSON.stringify({ url: '', error: String(e && e.message) }));
      }
    }

    let file = rel === '/' ? '/index.html' : rel;
    const full = path.join(ROOT, file);
    if (!full.startsWith(ROOT) || !fs.existsSync(full) || fs.statSync(full).isDirectory()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('404 ' + file);
    }
    res.writeHead(200, {
      'Content-Type': MIME[path.extname(full).toLowerCase()] || 'application/octet-stream',
      'Cache-Control': 'no-store',
    });
    fs.createReadStream(full).pipe(res);
  })
  .listen(PORT, () => {
    console.log(`siren-picker → http://127.0.0.1:${PORT}  (含 /src 音频代理)`);
  });
