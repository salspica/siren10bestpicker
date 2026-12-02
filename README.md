# 塞壬唱片 · 选曲台

一个纯静态的小工具，用来给「塞壬唱片（Monster Siren Records / 明日方舟）年度十佳」挑歌：

- 按 **年份 → 专辑** 浏览全部 304 张专辑 / 936 首曲目
- 每首都能直接试听（带可拖动的进度条）
- 每年勾选 **10 首**，并为每首标记 **预览切入点**（秒）
- 选完导出名单：JSON / `data.js` 片段 / 下载文件
- 选不满、或切入点没标全也能导出，会先问你「是否只导出纯名单」

## 本地跑

```bash
node server/serve.mjs        # http://127.0.0.1:5178
```

零依赖，Node 18+ 即可。这个服务器除了托管静态文件，还带一个 `/src` 代理（见下）。

也可以用任意静态服务器，但**必须自己解决 `/src` 代理**，否则没有声音：

```bash
python -m http.server 5178   # 能打开页面，但播放会失败
```

## 为什么要代理

塞壬唱片官方音频是**带签名的直链**，有效期约 10 小时：

```
https://res01.hycdn.cn/<md5>/6B0F95C2/siren/audio/...
                                └─ 0x6B0F95C2 = 过期时间戳
```

过期后 403。官方接口 `monster-siren.hypergryph.com/api/song/<cid>` 能给出新地址，但它**不发 CORS 头**，浏览器跨域读不到 → 需要一个服务端代转。

| 环境 | 做法 |
| --- | --- |
| 本地 | `server/serve.mjs` 自带 `/src` |
| 线上 | 部署 `server/worker.js`（Cloudflare Worker），把地址填进 `config.js` 的 `mediaApi` |

```js
// config.js
window.PICKER_CONFIG = { mediaApi: "https://siren-src.your-name.workers.dev" };
```

## 部署

静态托管（Vercel / Netlify / GitHub Pages / 任意 nginx）都能直接跑，注意两点：

1. 根目录就是站点根，`index.html` 在最外层，不需要构建
2. 静态托管没有 `/src`，**必须**先部署 `server/worker.js` 并填 `mediaApi`

Cloudflare Worker：

```bash
npm i -g wrangler
wrangler login
wrangler deploy server/worker.js --name siren-src
```

## 导出格式

「含切入点」时每首是这样的：

```json
{
  "year": "2019", "id": "2019-01", "songCid": "125019",
  "en": "Ready？", "artists": [" D.D.D."],
  "album": "火蓝之心原声带", "albumCid": "8947",
  "date": "", "yearGuess": true,
  "cover": "https://web.hycdn.cn/siren/pic/...jpg",
  "start": 51
}
```

「纯名单」时不含 `start` 字段。`yearGuess: true` 表示这张专辑的年份是按发行顺序推定的（见下）。

`data.js 片段` 是给配套站点直接用的格式：

```js
window.SIREN_PICKS = [
  { year: "2019", id: "2019-01", start: 51, en: "Ready？", artists: [" D.D.D."], album: "火蓝之心原声带", albumCid: "8947", cover: "..." },
];
```

## 数据说明

`catalog.json` 由 `scripts/build-catalog.mjs` 生成，来源：

- **曲目 / 专辑 / 封面**：塞壬唱片官方曲库（`/api/albums`、`/api/songs`）
- **专辑简介**：官方 `/api/album/<cid>/detail` 的 `intro` 字段（304 张里 290 张有内容）
- **发行时间**：优先网易云专辑的 `publishTime`

关于年份的两个坑：

1. 2021 年以后的专辑，封面 URL 里的日期就是真实发布日期。
2. 2019–2020 那批老专辑在官方全是 `2021-03-22`（官网改版批量上传日），没有真实日期。脚本按发行顺序倒推，末尾 5 张正好是 OST1 / 火蓝之心 / Speed of Light / Zone 10⁻⁸ / Boiling Blood，与已知的 2019 年 5 张吻合；这些标 `yearGuess: true`，导出时 `date` 留空。
3. 网易云能搜到专辑、拿到 `publishTime`、`company`、`alias`，但 **`description` 字段对这些专辑基本是空的**（抽查 5 张全为空），所以专辑简介用的是官方 `intro`，不是网易云。

重新生成：

```bash
node scripts/build-catalog.mjs    # 约 3-5 分钟，304 张专辑
```

## 说明

非官方项目。曲目、专辑、封面、简介版权归 **塞壬唱片 / 鹰角网络** 所有，本项目只做索引与试听跳转，不托管任何音频文件。

代码以 MIT 协议开源。
