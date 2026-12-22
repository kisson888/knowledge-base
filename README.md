# 半亩书阁

杨晓兵的私人专题知识库。半亩，取朱熹《观书有感》「半亩方塘一鉴开」，说的是源头有活水。按领域分章，一个主题写透一篇，写完一章再进下一章。
找东西靠两个入口：标签、日期。

- 主线（Cloudflare Pages）：https://knowledge-base-19l.pages.dev/
- 备用（GitHub Pages）：https://kisson888.github.io/knowledge-base/
- 总纲与进度：[PLAN.md](PLAN.md)
- 写作模板：[kb/_template.md](kb/_template.md)

## 结构

```
index.html        站点外壳（顶栏、搜索框、页脚）
assets/site.css   基础样式
assets/site.js    路由、渲染、检索、目录
assets/site-ui.js 品牌文案与首页版式
assets/home.css   首页头图与双栏
assets/reader.js  听读（浏览器语音合成，无后端）
manifest.json     索引，脚本生成，勿手改
PLAN.md           知识树与进度
kb/               正文，按 领域/章/篇 三层，目录不带序号
tools/            索引脚本
```

## 日常

```bash
python3 tools/generate-manifest.py     # 重建索引，和正文一起提交
```

目录顺序由各层 `_index.md` 的 `order` 字段控制，不靠目录名。
改样式后记得把 `index.html` 里的 `?v=N` 加一，否则会被 Cloudflare 边缘缓存挡住。
