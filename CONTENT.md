# 内容维护

个人简介、终端提示、联系方式与项目资料位于 `public/content/portfolio.json`。

最简单的博客发布方式是新增一个文件：

```text
content/blog/my-article.md
```

平铺文件默认视为简体中文。需要翻译时，再增加同名目录中的语言文件：

```text
content/blog/my-article/en-US.md
content/blog/my-article/ja-JP.md
```

文章格式与图片用法见 `content/blog/README.md`。提交前运行 `npm test` 与 `npm run build`；不需要修改 React 源码。
