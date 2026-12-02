/* 部署配置
 *
 * mediaApi：换音频地址的代理地址。
 *   官方音频是签名直链（约 10 小时过期），而官方接口不带 CORS 头，
 *   浏览器无法直接取新地址，必须由服务端转一道。
 *
 *   本地开发：留空即可，server/serve.mjs 自带 /src 路由
 *   线上部署：把 server/worker.js 部署到 Cloudflare Workers，填进来
 */
window.PICKER_CONFIG = {
  mediaApi: "",
};
