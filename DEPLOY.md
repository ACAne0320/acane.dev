# 部署

项目会构建为纯静态资源，不需要数据库、文件系统 API、服务端 Markdown 渲染或常驻 Node 进程。

## Cloudflare Workers

`wrangler.jsonc` 已把 `dist` 配置为 Worker 静态资源目录，并为旧博客路径与客户端路由启用 SPA fallback。

```bash
npm ci
npx wrangler login
npm run deploy
```

`npm run deploy` 会先测试和构建，再执行 `wrangler deploy`。在 CI 或 Cloudflare 控制台中，可以使用：

- Build command: `npm run build`
- Deploy command: `npx wrangler deploy`
- Node.js: 20 或更新版本

首次部署后，在 Cloudflare Workers 的 Domains & Routes 中绑定自定义域名。

## Vercel

仓库仍兼容 Vercel。导入仓库后选择 Vite，构建命令使用 `npm run build`，输出目录使用 `dist`。`vercel.json` 会让旧 `/post/<slug>/` 路径回到单页应用。
