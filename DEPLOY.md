# 部署

站点是一个 Cloudflare Worker 项目：预渲染页面、脚本、样式、字体、`/skill/acane-dev/` 和 `/openapi.json` 作为静态资源直接返回；`/api/*` 和动态页面（首页、随笔、友链、Shino、RSS）由 `worker/` 处理，数据存在 D1。图片放在现有的公开 R2 存储桶 `nyaashino`，由 `https://r2.acane.dev` 直接提供（文章配图在 `docs/`，API 上传的在 `img/`）；每日备份放在私有存储桶 `acane-dev-backups`。全部在免费版额度内。

## 首次部署

```bash
npm ci
npx wrangler login

# 1. 创建数据库，把输出的 database_id 填进 wrangler.jsonc 的 d1_databases
npx wrangler d1 create acane-dev
# 2. 建表
npm run db:migrate
# 3. 创建私有备份存储桶（图片用现有的 nyaashino，不用新建）
npx wrangler r2 bucket create acane-dev-backups
# 4. 设置 API token（bot 配置里放同一个值）
openssl rand -hex 32 | npx wrangler secret put API_TOKEN
# 5. Steam Web API key（https://steamcommunity.com/dev/apikey），首页"在玩"用；
#    SteamID 已写在 wrangler.jsonc。Steam 资料和游戏详情需要公开。
npx wrangler secret put STEAM_API_KEY
# 6. 构建并部署
npm run deploy
```

自定义域名 `acane.dev` 由 `wrangler.jsonc` 的 `routes` 绑定。

## 日常

- `npm run deploy`：测试、构建、部署。
- 新增迁移文件后：`npm run db:migrate`。
- 更换 token：重新执行 `wrangler secret put API_TOKEN`，旧 token 立即失效。
- 每天 03:00（北京时间）的定时任务会先同步 Steam 最近两周玩过的游戏，再把 D1 导出到私有存储桶 `acane-dev-backups` 的 `backup/<日期>.json`，保留 30 天，并清理过期的登录请求和会话。

## 本地开发

```bash
printf 'API_TOKEN=%s\n' "$(openssl rand -hex 32)" > .dev.vars   # 只在本地使用，已被 gitignore
# 可选：在 .dev.vars 里加一行 STEAM_API_KEY=… 测试"在玩"
npm run dev:worker     # 先构建，再起本地 D1 / R2，http://localhost:8787（全部页面和 API）
npm run api:smoke      # 另开一个终端，跑完整的发布 → 读取 → 修改 → 删除 → 导出流程
```

只改前端时可以另开 `npm run dev`（Vite，`/api` 会代理到 8787）。改完重新 `npm run build`，wrangler dev 会自动加载新的构建。手动触发定时任务：`curl "http://localhost:8787/cdn-cgi/handler/scheduled"`。
