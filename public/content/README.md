# Portfolio content

编辑 `portfolio.json` 可以更新：

- `profile.prompt`：终端中的 user、host 与 path
- `profile.about`：About 文案
- `profile.contact`：联系方式；`href` 会渲染为可点击链接
- `projects`：项目列表、技术栈、许可证、仓库链接、详情与 `relation`

博客不在该 JSON 中维护，而是来自项目根目录的 `content/blog/`。

字段可以是普通字符串，也可以用 `en-US`、`zh-CN` 提供翻译。缺少当前语言时，回退顺序是英文、简体中文。项目 `detail` 使用数组，每一项渲染为独立段落；`relation` 只能是 `creator` 或 `contributor`，用于在终端中分组。

请保持 JSON 有效，不要添加注释或尾随逗号；slug 只能使用小写字母、数字、连字符或下划线，并且必须唯一。
