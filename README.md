# 层序

层序，一层压一层写下来的私人专题知识库。按领域分章，一个主题写透一篇，写完一章再进下一章。
找东西靠两个入口：标签、日期。

- 主线（Cloudflare Pages）：https://knowledge-base-19l.pages.dev/
- 备用（GitHub Pages）：https://kisson888.github.io/knowledge-base/
- 总纲与进度：[PLAN.md](PLAN.md)
- 写作模板：[kb/_template.md](kb/_template.md)

## 结构

```
index.html        站点外壳（顶栏、搜索、路由）
graph.html        关系图（书架 + 弧线）
kb/               正文，<领域>/<章>/<篇名>.md
tools/            索引与关系图生成脚本
actions/          GitHub Actions 工作流
```

## 约定

- 目录与文件名不带序号，顺序由各层 `_index.md` 的 `order` 字段控制。
- 每篇首页写一句话结论，文末挂关联文档与来源。
- 推文后工作流自动重建 `manifest.json` 与 `graph.json`。
