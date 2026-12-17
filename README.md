# 知识库

按专题攒的结构化知识库：每个领域拆成若干章，每章若干篇，一篇讲透一件事。

- 主线（Cloudflare Pages）：https://knowledge-base-19l.pages.dev/
- 备用（GitHub Pages）：https://kisson888.github.io/knowledge-base/
- 总纲与进度：[PLAN.md](PLAN.md)
- 写作模板：[kb/_template.md](kb/_template.md)

## 结构

```
index.html    站点（路由/检索/markdown 渲染，单文件）
manifest.json 索引，脚本生成，勿手改
PLAN.md       知识树与进度
kb/           正文，按 领域/章/篇 三层，目录不带序号
 tools/       索引脚本
```

## 日常

```bash
python3 tools/generate-manifest.py     # 重建索引，和正文一起提交
```

目录顺序由各层 `_index.md` 的 `order` 字段控制，不靠目录名。
