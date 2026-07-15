# ACAne Terminal Portfolio

一个只通过终端交互的个人主页与 Markdown 博客。内容来自 [ACAne0320](https://github.com/ACAne0320) 的真实开源项目，并迁移了原博客的公开文章。

没有顶部导航、卡片列表或 GUI 备用入口。访问者通过 `help`、`projects`、`blog`、`cat`、`lang` 等命令探索内容，Tab 可以补全命令和文章路径。

## 特性

- 纯终端交互，支持命令历史、空回车、`Ctrl+L`、`Ctrl+C` 与参数补全
- `en-US`、`zh-CN`、`ja-JP` 界面切换，文章可只提供一种语言
- 从 Markdown 自动生成博客索引、详情与 Tab 候选
- 安全渲染标题、列表、表格、代码块、链接和图片，不注入文章 HTML
- 项目和联系方式由 JSON 管理，不硬编码在 React 组件中
- 支持 `#blog/<slug>`、`#projects/<slug>` 以及旧 `/post/<slug>/` 深链接
- 纯静态 Vite 构建，可直接部署到 Cloudflare Workers 或 Vercel

## 本地运行

需要 Node.js 20 或更新版本。

```bash
npm ci
npm run dev
```

常用检查：

```bash
npm test
npm run build
npm run check
```

## 发布一篇博客

复制模板，新增一个 Markdown 文件即可：

```bash
cp content/blog/ARTICLE_TEMPLATE.md content/blog/my-new-post.md
```

```md
---
title: "文章标题"
date: "2026-07-15"
excerpt: "显示在 blog 列表中的一句简介。"
---

## 第一节

正文使用普通 Markdown。
```

`content/blog/<slug>.md` 默认是简体中文。翻译是可选项，可另加：

```text
content/blog/<slug>/en-US.md
content/blog/<slug>/ja-JP.md
```

同一篇文章的翻译文件必须使用相同日期。图片放在 `public/blog-assets/<slug>/`，然后用 `/blog-assets/<slug>/image.png` 引用。更完整的说明见 [content/blog/README.md](content/blog/README.md)。

## 修改个人资料与项目

编辑 [public/content/portfolio.json](public/content/portfolio.json) 即可修改 About、终端 prompt、联系方式和项目。保存后刷新开发页面，不需要改 React 代码。

## 迁移 Hugo 静态博客

仓库保留了可重复使用的迁移脚本，可从 Hugo/PaperMod 生成目录中的 RSS 与文章 HTML 恢复 Markdown：

```bash
npm run content:import-legacy -- /path/to/generated-hugo-site
```

脚本默认不会覆盖已存在的文章；确需替换时增加 `--force`。

## Cloudflare Workers

```bash
npx wrangler login
npm run deploy
```

部署配置已写入 `wrangler.jsonc`。详细说明见 [DEPLOY.md](DEPLOY.md)。

## License

[MIT](LICENSE)

---

English summary: a terminal-native portfolio and Markdown blog with content-driven projects, optional translations, safe Markdown rendering, deep links, and direct Cloudflare Workers deployment.
