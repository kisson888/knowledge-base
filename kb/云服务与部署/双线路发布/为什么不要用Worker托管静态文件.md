---
title: 为什么不要用 Worker 托管静态文件
domain: 云服务与部署
chapter: 双线路发布
status: done
tags: [Worker, Pages, 静态托管, 部署坑]
updated: 2026-12-23
summary: 纯静态站用 Pages，不要用 Worker。两边静态请求都不计费，多出来的是配置项、版本偏差与额度口径三笔维护账，脚本一开还会撞上每天 10 万次的免费上限。
---

# 为什么不要用 Worker 托管静态文件

2026 年 12 月 17 日，一个只装了 HTML 和几张图的仓库接到 Cloudflare 上，构建日志停在第 35 行：`Could not detect a directory containing static files`。同一份文件换到 Pages，填三个空，两分钟出页面。

## 一、一句话结论

没有接口、不跑脚本的纯静态站，放在 Cloudflare Pages 上，不要用 Worker——Worker 托管静态资源本身不花钱，多出来的是配置项、版本偏差、额度口径这三笔维护账。

## 二、概念与边界

三个名字都带 Pages 或 Worker，先把它们分开。

| 东西 | 是什么 | 什么时候用 |
| --- | --- | --- |
| Cloudflare Pages | 连 Git 仓库，构建完直接发布静态文件 | 纯静态站 |
| Worker + 静态资源 | 一个 Worker 版本附一份资源清单，命中清单就不跑脚本 | 有接口、鉴权、服务端渲染 |
| Workers Builds | 给 Worker 做 CI，构建完调 wrangler 部署 | 上面那种站才需要 |

**它不是什么。** 不是「Worker 不能托管静态文件」。能，2026 年的 Worker 版本里静态资源是正式能力，配置文件写一个 `assets.directory` 就行。

**也不是「Pages 更便宜」。** 两边的静态请求都不计费，官方定价页写的是同一句话：Requests to static assets are free and unlimited，静态资源请求免费且不设上限。

差别在别的地方：谁来决定一个请求走不走脚本、配置面多大、出问题时看得见什么。

**边界。** 本文只管纯静态站：HTML、CSS、JS、Markdown，没有后端、没有数据库、没有登录。要接口、要登录、要服务端渲染，走 Worker 是对的，这篇不劝你改。

## 三、底层原理拆解

**第一步，请求先对清单。** 每个 Worker 版本自带一份资源清单，路径能对上文件就直接返回。因为不执行脚本，这类请求不进 Workers 的请求额度——这是「免费且不限」的由来。

**第二步，对不上才跑脚本。** 没有对应文件时，请求交给 Worker 代码，代码可以返回内容，也可以回头去取静态文件。免费计划每天 10 万次请求，超限返回 429。所以「静态免费」和「10 万次一天」并不矛盾，计的是跑脚本那部分。分流只有这一条规则，见图 3-1。

![图 3-1 一个请求的分流路径](../../../assets/diagrams/Worker静态托管/01-请求分流.svg)

图 3-1 说明：绿色那条不执行脚本，落在额度之外；橙色那条每走一次计一次。

**第三步，一个开关改账。** `run_worker_first` 能让指定路径先跑脚本。命中之后，静态免费的前提就没了：官方文档写明，免费账号在这类路径上超限直接返回 429，不会退回静态托管。一个 `/api/*` 手滑写成 `/*`，全站每个请求都变成计费请求。

**版本偏差是隐藏成本。** 部署需要时间铺到每个节点，这段时间里 HTML 和它引用的资源可能来自不同版本；新上传的文件不会补进旧版本的清单。Pages 的缓存保留说明管不到这件事。站点小的时候看不出来，改版频繁时会看到「样式没跟上」。

**这套说法什么时候不成立。** 三种情况：要写接口；重写规则超出 `_redirects` 的静态 2,000 条加动态 100 条；要跟着 Cloudflare 的主推方向走。官方已经出了一份《Migrate from Pages to Workers》，明说 Workers 功能更全、成本结构接近。方向在往 Worker 挪，这点写在这里，不藏。

## 四、关键参数与判定标准

| 参数 | Pages | Worker 静态资源 | 对结论的影响 |
| --- | --- | --- | --- |
| 静态请求计费 | 免费、不限 | 免费、不限 | 打平，不构成选型理由 |
| 脚本请求额度（免费） | 无脚本 | 10 万次/天，超限 429 | 一旦写脚本就得盯这个数 |
| 文件数（免费） | 20,000 | 20,000 | 打平 |
| 单文件大小 | 25 MiB | 25 MiB | 打平 |
| 必填配置 | 项目名、分支、输出目录 | wrangler 配置 + assets 目录 | Worker 多一层文件要维护 |
| 免费构建次数 | 500 次/月 | 随构建系统 | 一天十几次 push 也撞不到 |

图 4-1 把三个额度摊在一根对数轴上：

![图 4-1 免费额度对照](../../../assets/diagrams/Worker静态托管/02-额度对照.svg)

图 4-1 说明：横轴为每天可承接的请求数，对数刻度。前两条没有终点，画成向右出框的箭头；第三条有硬顶。

**这里有个口径要拆开。** 同为「免费」，指的并不是同一件事：定价页说静态请求不限量，限制页说免费版 20,000 个文件、单文件 25 MiB。前者管请求次数，后者管文件体量，两条都真。把「免费」当成「什么都不用管」，就会在文件数上翻车。

**付费版的数字也要配操作。** 文件数上限拉到 100,000 时，Workers 要求 wrangler 4.34.0 以上，Pages 要在项目里设环境变量 `PAGES_WRANGLER_MAJOR_VERSION=4`。上限一样，开关不一样。

**要维护的东西差多少，见图 4-2。** 左边是五个空，其中三个必填；右边是六个字段，少填一个就报「检测不到目录」。

![图 4-2 两边要填的字段对照](../../../assets/diagrams/Worker静态托管/03-配置对照.svg)

图 4-2 说明：差异不在能力，在开机成本。Pages 建完即发布，Worker 要带一份配置文件。

**判定四问。** 四条都答「不需要」，才是纯静态站：

1. 有没有需要服务端计算的东西？
2. 有没有登录态或 Cookie 校验？
3. 重写规则是否超出 `_redirects` 的 2,000 条静态、100 条动态？
4. 要不要在返回 HTML 前改写内容（HTMLRewriter 那类）？

## 五、实操流程

**第一步，确认产物。** 输入是仓库根目录。动作：用浏览器直接打开 `index.html`，资源走相对路径。输出：一份不依赖构建的目录。判断：仓库里有 `package.json` 且要跑 `npm run build` 的，先构建出产物再发布。

**第二步，接 Pages。** 输入：GitHub 仓库。动作：Workers & Pages → Create → Pages → Connect to Git；框架预设 None，构建命令留空，输出目录填 `/`。输出：`<项目名>.pages.dev`。填错预设时命令会被自动插入，清空即可。

**第三步，开备用线路。** 仓库 Settings → Pages → Deploy from a branch → main、`/ (root)`。输出：`https://用户名.github.io/仓库名/`。这一步必须验子路径，见《子路径部署的路径陷阱》。

**第四步，写清退路。** 把两个网址写进页脚。判据：主线路打不开时，页脚那个还能点。

**第五步，只有确实要脚本时才动 Worker。** 输入：确实要接口。动作：建 Worker，wrangler 配置里写 `assets.directory`，接口路径用 `run_worker_first` 收到 `/api/*`。输出：静态照旧免费，接口单独计费。判据：上线一周后看请求曲线，涨幅应该只出现在接口路径上。

四问怎么走，见图 5-1。

![图 5-1 四问的走向](../../../assets/diagrams/Worker静态托管/04-选型四问.svg)

图 5-1 说明：任何一问答「是」，就该在 Worker 上建站；四问全否，Pages 三个空结束。

## 六、常见误区

**你以为不花钱就可以随便上。** 钱确实不花，花的是时间。`assets.directory` 写错，本地 `wrangler dev` 能跑，线上 404；报错只说检测不到目录，不告诉你该写哪一行。

**你以为 Workers Builds 一定要填部署命令。** 12 月 17 日那天表单确实强制要部署与预览命令，静态站没命令可填，只能写 `exit 0` 绕过。现在官方文档改了：构建命令可选，部署命令默认 `npx wrangler deploy`。这是版本变化，别拿旧经验否掉新文档。

**你以为 10 万次/天是给静态页面的。** 静态页面不计入。计的是跑脚本的请求。把这个数记到静态站头上，会误判「流量一大就得付费」。

**你以为 `run_worker_first` 只影响接口路径。** 写成 `/*` 就是全站先跑脚本。免费额度一破，静态页跟着吃 429。

**你以为 Worker 名字随便起。** 走 `workers.dev` 子域时，名字就是 DNS 标签：63 字符以内、只能字母数字和连字符、不能以连字符开头或结尾，中文和下划线都不行。

## 七、案例对照

2026 年 12 月 17 日，一个免费服务器目录站走过的真实路径，据本站《双线路部署》记录：

输入：只有 HTML、CSS、JS 的仓库，无后端，十几个页面。

1. 建 Worker，部署命令填 `npx wrangler deploy` → 构建失败，日志 `Could not detect a directory containing static files`。
2. 改走 Workers Builds → 表单强制要部署与预览命令 → 填 `exit 0` 能出页面，但每次构建都要养两个假命令。
3. 页面能开，`*.workers.dev` 却是关闭状态，地址打不开。
4. 推翻重来：删掉 Worker，走 Pages，预设 None、命令留空、输出 `/` → 一次成功。
5. 同时开 GitHub Pages，页面空白 → 路径前缀问题，改完 `BASE` 两条线路都通。

判据：四问全否，本该第一步就选 Pages。错在动手之前没做判定，先建了 Worker，再花三轮把它拆掉。

![图 7-1 一次翻车的时间线](../../../assets/diagrams/Worker静态托管/05-案例时间线.svg)

图 7-1 说明：横轴是时间顺序，不是真实间隔。第 1 到第 3 步都在给错误的选择打补丁，第 4 步才回到正轨。

## 八、关联文档

- [双线路部署](双线路部署.md)：两条线路一起开的完整路径，本篇是把它里面一个坑挖到底
- [子路径部署的路径陷阱](子路径部署的路径陷阱.md)：案例第 5 步的修复细节
- [知识库怎么用](../../使用说明/知识库怎么用.md)：本站的三个入口

## 九、参考来源

- [Static Assets](https://developers.cloudflare.com/workers/static-assets/) — Cloudflare Docs，更新于 2026-12-21，访问 2026-12-23
- [Static Assets · Billing and Limitations](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/) — Cloudflare Docs，更新于 2026-11-12，访问 2026-12-23
- [Workers Builds · Configuration](https://developers.cloudflare.com/workers/ci-cd/builds/configuration/) — Cloudflare Docs，更新于 2026-12-09，访问 2026-12-23
- [Workers · Pricing](https://developers.cloudflare.com/workers/platform/pricing/) — Cloudflare Docs，更新于 2026-12-03，访问 2026-12-23
- [Workers · Limits（Static Assets 小节）](https://developers.cloudflare.com/workers/platform/limits/) — Cloudflare Docs，更新于 2026-12-22，访问 2026-12-23
- [Pages · Limits](https://developers.cloudflare.com/pages/platform/limits/) — Cloudflare Docs，访问 2026-12-23
- [workers.dev](https://developers.cloudflare.com/workers/configuration/routing/workers-dev/) — Cloudflare Docs，访问 2026-12-23
- [Migrate from Pages to Workers](https://developers.cloudflare.com/workers/static-assets/migration-guides/migrate-from-pages/) — Cloudflare Docs，更新于 2026-11-30，访问 2026-12-23

## 十、修订记录

- 2026-12-23 首版，依据 Cloudflare 官方文档与本站 2026-12-17 的部署记录整理

坑挖到这儿就一句：纯静态站别上 Worker。下一篇接着回答另一件事——一次 push 之后，manifest.json 和关系图为什么自己就更新了，索引重建到底跑了什么。
