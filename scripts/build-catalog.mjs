/**
 * 生成 catalog.json：专辑 / 曲目 / 简介 / 年份
 *
 *   node scripts/build-catalog.mjs
 *
 * 零依赖。约 304 次官方专辑请求 + 304 次网易云搜索，跑一遍 3-5 分钟。
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const API = 'https://monster-siren.hypergryph.com/api';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0 Safari/537.36';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const norm = (s) => String(s || '').toLowerCase().replace(/[\s·・:：,，.。'"'"()（）\-—_/!！?？]/g, '');

async function pool(items, n, fn, onDone) {
  let i = 0, done = 0;
  await Promise.all(Array.from({ length: n }, async () => {
    while (i < items.length) {
      const idx = i++;
      try { await fn(items[idx], idx); } catch {}
      done++;
      if (onDone && done % 20 === 0) onDone(done, items.length);
    }
  }));
}

const albums = (await (await fetch(`${API}/albums`)).json()).data;
const songs = (await (await fetch(`${API}/songs`)).json()).data.list;
console.log('albums', albums.length, 'songs', songs.length);

const byAlbum = {};
songs.forEach((s) => { (byAlbum[s.albumCid] = byAlbum[s.albumCid] || []).push(s); });

const LEGACY = '/20210322/';            // 官网改版批量上传日，不是真实发行日
const LEGACY_2019_TAIL = 5;             // 最后 5 张属于 2019

const meta = {};
await pool(albums, 4, async (a) => {
  const m = { name: a.name.trim(), intro: '', neId: '', nePublish: '' };
  const d = a.coverUrl.match(/\/pic\/(\d{4})(\d{2})(\d{2})\//);
  m.coverDate = d ? `${d[1]}-${d[2]}-${d[3]}` : '';

  try {
    const r = await fetch(`${API}/album/${a.cid}/detail`);
    const j = await r.json();
    m.intro = ((j.data && j.data.intro) || '').trim();
  } catch {}

  try {
    const q = encodeURIComponent(`${a.name.trim()} 塞壬`);
    const r = await fetch(`https://music.163.com/api/search/get/web?s=${q}&type=10&limit=3`, {
      headers: { 'User-Agent': UA, Referer: 'https://music.163.com/' },
    });
    const j = await r.json();
    const list = (j.result && j.result.albums) || [];
    const hit = list.find((x) => norm(x.name) === norm(a.name)) || list[0];
    if (hit && hit.publishTime) {
      m.neId = hit.id;
      m.nePublish = new Date(hit.publishTime).toISOString().slice(0, 10);
    }
  } catch {}

  meta[a.cid] = m;
  await sleep(90);
}, (d, t) => process.stdout.write(`  ${d}/${t}\r`));

const legacyOrdered = albums.filter((a) => a.coverUrl.includes(LEGACY)).map((a) => a.cid);
const legacySet = new Set(legacyOrdered);

const out = albums.map((a) => {
  const m = meta[a.cid];
  let year = '', guess = false;

  if (m.nePublish) year = m.nePublish.slice(0, 4);
  else if (m.coverDate && !legacySet.has(a.cid)) year = m.coverDate.slice(0, 4);

  if (!year && legacySet.has(a.cid)) {
    const posFromEnd = legacyOrdered.length - legacyOrdered.indexOf(a.cid);
    year = posFromEnd <= LEGACY_2019_TAIL ? '2019' : '2020';
    guess = true;
  }
  if (!year) { year = 'unknown'; guess = true; }

  return {
    cid: a.cid,
    name: m.name,
    cover: a.coverUrl,
    year,
    guess,
    date: m.nePublish || (guess ? '' : m.coverDate) || '',
    intro: m.intro,
    neId: m.neId || '',
    songs: (byAlbum[a.cid] || []).map((s) => ({ cid: s.cid, name: s.name, artists: s.artists })),
  };
});

const years = {};
out.forEach((a) => { years[a.year] = (years[a.year] || 0) + 1; });

fs.writeFileSync(
  path.join(ROOT, 'catalog.json'),
  JSON.stringify({ generatedAt: new Date().toISOString(), albums: out }),
  'utf8'
);
console.log('\nwritten catalog.json', 'albums', out.length, JSON.stringify(years));
