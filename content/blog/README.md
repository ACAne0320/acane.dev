# Blog content

## 最简单的发布方式

为每篇文章新增一个小写 slug 文件：

```text
content/blog/my-article.md
```

平铺文件默认使用 `zh-CN`。复制 `ARTICLE_TEMPLATE.md`，填写三个 frontmatter 字段，然后直接写普通 Markdown：

```md
---
title: "文章标题"
date: "2026-07-15"
excerpt: "显示在 blog 列表中的一句简介。"
---

## 第一节

正文。
```

提交该文件后，构建过程会自动把本地化标题加入 `blog` 列表。文章可通过 `blog 1`、`blog <slug>` 或 `blog "文章标题"` 打开，`blog <slug>` 支持 Tab 补全。

## 可选翻译

不需要为了发布而补齐三种语言。需要翻译时，可以保留中文平铺文件，并添加：

```text
content/blog/my-article.md
content/blog/my-article/en-US.md
content/blog/my-article/ja-JP.md
```

也可以把所有语言都放在目录中，包括 `zh-CN.md`。同一 slug 的语言文件必须使用相同 `date`。当当前界面语言没有对应文章时，回退顺序是 `en-US`、`zh-CN`、`ja-JP`。

## 图片与 Markdown

本地图片建议放在：

```text
public/blog-assets/my-article/image.png
```

文章中使用：

```md
![说明](/blog-assets/my-article/image.png)
```

渲染器支持标题、段落、粗体、斜体、删除线、链接、图片、行内代码、围栏代码块、引用、列表、任务列表、分隔线和 GFM 表格。原始 HTML 会显示为文本，不会注入页面。

发布前运行 `npm test` 和 `npm run build`。
