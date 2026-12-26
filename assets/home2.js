/* 首页 v3：图文幻灯片 + 领域地图 + 紧凑上沿（2026-12-26）
   site.js 仍按老结构渲染首页，这一层在渲染后整体替换；不动 site.js 的正文、搜索与路由。 */
(function () {
  "use strict";
  var BASE = location.pathname.replace(/[^\/]*$/, "");
  var MAN = null, DEG = null, BUSY = false;
  /* 封面直链写死在脚本里：少一次请求，也不会被 json 缓存卡住；换图要动版本号 */
  var CVX = {
    "kb/使用说明/知识库怎么用.md": "https://aka.doubaocdn.com/s/oI2VrsmISq",
    "kb/云服务与部署/双线路发布/为什么不要用Worker托管静态文件.md": "https://aka.doubaocdn.com/s/m5i6RudLKc",
    "kb/云服务与部署/双线路发布/双线路部署.md": "https://aka.doubaocdn.com/s/6pMXxpSO3K",
    "kb/云服务与部署/双线路发布/子路径部署的路径陷阱.md": "https://aka.doubaocdn.com/s/h64F9xCTLZ",
    "kb/云服务与部署/双线路发布/索引自动重建.md": "https://aka.doubaocdn.com/s/8k1dgwsKq5",
    "kb/饮食与菜系/中国菜系与滇菜/中国菜系谱系与区域划分.md": "https://aka.doubaocdn.com/s/bWPqNZ7ZVX",
    "kb/饮食与菜系/中国菜系与滇菜/滇菜体系总纲：五条机制与四项判据.md": "https://aka.doubaocdn.com/s/eF79jbRZMV",
    "kb/饮食与菜系/中国菜系与滇菜/宣威火腿：从鲜腿到五项指标.md": "https://aka.doubaocdn.com/s/eh9h9dwNZP",
    "kb/饮食与菜系/中国菜系与滇菜/酸笋与乳酸发酵：中段的风险.md": "https://aka.doubaocdn.com/s/5g9tkguAq1",
    "kb/时空与力/力学的边界/量纲与量级：三步判断该用哪套力学.md": "https://aka.doubaocdn.com/s/CYAVaZmjfC",
    "kb/时空与力/力学的边界/牛顿力学的误差账：从 GPS 到水星近日点.md": "https://aka.doubaocdn.com/s/Aiz6nlVuvk",
    "kb/时空与力/力学的边界/从力到作用量：最小作用量为什么好用.md": "https://aka.doubaocdn.com/s/JE1EmYOJqf",
    "kb/中国房地产/制度的起点/房子从哪来：1980 年那场住房讨论.md": "https://aka.doubaocdn.com/s/oQSwkMvGb7",
    "kb/中国房地产/制度的起点/土地的第一槌：1987 年深圳土地拍卖.md": "https://aka.doubaocdn.com/s/CC9gmdXWB7",
    "kb/中国房地产/制度的起点/宪法改了一句话：1988 年土地使用权可以转让.md": "https://aka.doubaocdn.com/s/MhVkeEEgjP",
    "kb/中国房地产/制度的起点/分税制：地方政府的钱从哪里来.md": "https://aka.doubaocdn.com/s/5hejL2nOQy",
    "kb/地球地理/地球的量与形/地球到底是个什么形状.md": "https://aka.doubaocdn.com/s/lOhRW9EyRN",
    "kb/地球地理/地球的量与形/经纬网不是方格纸.md": "https://aka.doubaocdn.com/s/NJjqtVd5ih",
    "kb/高等数学/极限与连续/0.999… 到底等不等于 1.md": "https://aka.doubaocdn.com/s/rULlAxthbe",
    "kb/高等数学/极限与连续/中值定理为什么重要.md": "https://aka.doubaocdn.com/s/SbTLPj6Mhr",
    "kb/高等数学/极限与连续/无穷小到底是不是零.md": "https://aka.doubaocdn.com/s/d8U9b5pf5p",
    "kb/高等数学/极限与连续/极限不是「越来越接近」.md": "https://aka.doubaocdn.com/s/9fqFU9sjXz",
    "kb/高等数学/极限与连续/连续与可导之间隔着什么.md": "https://aka.doubaocdn.com/s/tQvCqbByEx",
    "kb/高等数学/导数与变化率/导数就是放大看像直线.md": "https://aka.doubaocdn.com/s/U3dmpzIMM8",
    "kb/高等数学/解析几何与测量坐标/圆锥曲线：一个离心率串起四类曲线.md": "https://aka.doubaocdn.com/s/UwuAPTZoqk",
    "kb/高等数学/解析几何与测量坐标/坐标变换链：从大地坐标到图纸.md": "https://aka.doubaocdn.com/s/20VIWsAk6Z",
    "kb/词语探源/数学的词源/代数与算法：同一个人的两个名字.md": "https://aka.doubaocdn.com/s/OwlfBnSUUP"
  };

  var NH = { items: [], i: 0, timer: 0, pause: false };
  var COLORS = ["#b4471f", "#2f5540", "#3b5f8a", "#8a6a2f", "#6d4c7d", "#2f6f6f"];
  var SLIDES = 8;

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function enc(s) { return encodeURIComponent(String(s)); }
  function url(p) { return BASE + String(p).split("/").map(encodeURIComponent).join("/"); }
  function get(p, mode) {
    return fetch(BASE + p, { cache: mode || "force-cache" }).then(function (r) {
      if (!r.ok) throw new Error(p + " HTTP " + r.status);
      return r.json();
    });
  }
  function flat(j) {
    var out = [];
    ((j && j.domains) || []).forEach(function (d) {
      (d.chapters || []).forEach(function (c) {
        (c.docs || []).forEach(function (x) { out.push({ doc: x, domain: d, chapter: c }); });
      });
    });
    return out;
  }
  function byDate(a, b) { return String(b.doc.updated || "").localeCompare(String(a.doc.updated || "")); }
  function shuffle(a) {
    var i, j, t;
    for (i = a.length - 1; i > 0; i--) {
      j = Math.floor(Math.random() * (i + 1)); t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  /* 没有配图的篇目，现场画一张封面：领域色块 + 断行的篇名，不额外存文件 */
  function plate(it, color) {
    var title = String(it.doc.title || ""), lines = [], i, seg;
    for (i = 0; i < title.length; i += 9) {
      seg = title.slice(i, i + 9);
      lines.push('<text x="44" y="' + (168 + lines.length * 46) + '">' + esc(seg) + "</text>");
      if (lines.length >= 3) break;
    }
    var svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 420">' +
      '<rect width="640" height="420" fill="#f7f3ea"/>' +
      '<rect x="0" y="0" width="640" height="6" fill="' + color + '"/>' +
      '<g font-family="Georgia,Songti SC,serif" fill="#2b2723" font-size="40">' + lines.join("") + "</g>" +
      '<g font-family="Songti SC,serif" fill="#9a938a" font-size="16">' +
      '<text x="44" y="108">' + esc(it.domain.name) + " · " + esc(it.chapter.name) + "</text></g>" +
      '<g font-family="Georgia,serif" fill="#6a645c" font-size="14"><text x="44" y="392">半亩书阁 · banmu</text></g>' +
      "</svg>";
    return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
  }

  function slideHTML(it, i, color) {
    var x = it.doc;
    var fall = x.cover ? url(x.cover) : plate(it, color);
    var ext = CVX[x.path] || "";
    /* 三档题图：外部实拍图（失败自动退回）→ 正文首图 → 现场画的色块封面 */
    var picA;
    if (ext) {
      picA = '<a class="nh-pic nh-ext" href="#/p/' + enc(x.path) + '" style="background-image:url(' + esc(fall) + ')">' +
        '<img src="' + esc(ext) + '" alt="' + esc(x.title) + '" loading="eager" referrerpolicy="no-referrer" ' +
        'onerror="this.style.display=\'none\';this.parentNode.classList.remove(\'nh-ext\')"></a>';
    } else {
      picA = '<a class="nh-pic" href="#/p/' + enc(x.path) + '" style="background-image:url(' + esc(fall) + ')"></a>';
    }
    var tags = (x.tags || []).slice(0, 3).map(function (t) {
      return '<a class="nh-tgp" href="#/t/' + enc(t) + '">' + esc(t) + "</a>";
    }).join("");
    return '<div class="nh-slide' + (i === NH.i ? " on" : "") + '">' +
      picA +
      '<div class="nh-tx"><p class="nh-k">' + esc(it.kind) + '<em> · ' + esc(it.domain.name) + "</em></p>" +
      '<h2 class="nh-t"><a href="#/p/' + enc(x.path) + '">' + esc(x.title) + "</a></h2>" +
      '<p class="nh-s">' + esc(x.summary || "这一篇没有写摘要。") + "</p>" +
      (tags ? '<div class="nh-tg">' + tags + "</div>" : "") +
      '<div class="nh-b"><span>' + esc(x.updated || "未标日期") + " · " + esc(it.chapter.name) + "</span>" +
      '<a class="nh-go" href="#/p/' + enc(x.path) + '">读这篇 →</a></div></div></div>';
  }

  function paint() {
    var box = document.getElementById("nhStage");
    if (!box) return;
    box.innerHTML = NH.items.map(function (it, i) {
      return slideHTML(it, i, it.color || COLORS[0]);
    }).join("");
    var dots = document.getElementById("nhDots");
    if (dots) dots.innerHTML = NH.items.map(function (it, i) {
      return '<button type="button" class="nh-dot' + (i === NH.i ? " on" : "") + '" data-i="' + i +
        '" aria-label="第 ' + (i + 1) + ' 篇"></button>';
    }).join("");
    var idx = document.getElementById("nhIdx");
    if (idx) idx.textContent = (NH.i + 1) + " / " + (NH.items.length || 1);
  }
  function go(i) {
    var n = NH.items.length;
    if (!n) return;
    NH.i = ((i % n) + n) % n;
    var box = document.getElementById("nhStage");
    if (box) {
      var sl = box.querySelectorAll(".nh-slide"), j;
      for (j = 0; j < sl.length; j++) sl[j].classList.toggle("on", j === NH.i);
    }
    var dots = document.querySelectorAll("#nhDots .nh-dot"), k;
    for (k = 0; k < dots.length; k++) dots[k].classList.toggle("on", k === NH.i);
    var idx = document.getElementById("nhIdx");
    if (idx) idx.textContent = (NH.i + 1) + " / " + n;
  }
  function start() {
    if (NH.timer) clearInterval(NH.timer);
    NH.timer = setInterval(function () {
      if (NH.pause || document.hidden) return;
      if (NH.items.length > 1) go(NH.i + 1);
    }, 5000);
  }
  function stop() {
    if (NH.timer) clearInterval(NH.timer);
    NH.timer = 0;
  }

  function build() {
    var view = document.getElementById("view");
    if (!view || BUSY) return;
    BUSY = true;
    Promise.all([
      MAN ? Promise.resolve(MAN) : get("manifest.json"),
      DEG ? Promise.resolve(DEG) : get("graph.json").catch(function () { return { nodes: [] }; })
    ]).then(function (res) {
      MAN = res[0]; DEG = res[1];
      var all = flat(MAN);
      var done = all.filter(function (f) { return f.doc.status === "done"; });
      var meta = /使用说明|关于|目录/;
      var idx = {};
      (MAN.domains || []).forEach(function (d, i) { idx[d.name] = i; });
      var real = done.filter(function (f) { return !meta.test(f.domain.name || ""); });

      var latest = done.slice().sort(byDate).slice(0, 3).map(function (f) {
        return { doc: f.doc, domain: f.domain, chapter: f.chapter, kind: "最新" };
      });
      var deg = {};
      (DEG.nodes || []).forEach(function (n) { deg[n.id] = n.degree || 0; });
      var hot = real.slice().sort(function (a, b) {
        return (deg[b.doc.path] || 0) - (deg[a.doc.path] || 0);
      }).slice(0, 3).map(function (f) {
        return { doc: f.doc, domain: f.domain, chapter: f.chapter, kind: "常被引用" };
      });

      /* 幻灯片随机抽：每次刷新都不一样，翻到哪篇读哪篇 */
      var pool = shuffle(real.slice()).slice(0, SLIDES);
      NH.items = pool.map(function (f) {
        return { doc: f.doc, domain: f.domain, chapter: f.chapter, kind: "随手翻",
                 color: COLORS[(idx[f.domain.name] || 0) % COLORS.length] };
      });
      NH.i = 0;

      function cnt(d) {
        var n = 0;
        (d.chapters || []).forEach(function (c) { n += (c.docs || []).length; });
        return n;
      }
      function chn(d) {
        var n = 0;
        (d.chapters || []).forEach(function (c) { if ((c.docs || []).length) n++; });
        return n;
      }
      function row(f) {
        return '<a class="nh-row" href="#/p/' + enc(f.doc.path) + '"><span class="nh-rt">' + esc(f.doc.title) +
          '</span><span class="nh-rm">' + esc(f.doc.updated || "未标日期") + " · " + esc(f.domain.name) + "</span></a>";
      }

      var h = "";
      h += '<section class="nh-top"><h1>半亩书阁</h1>' +
        '<p class="nh-lede">' + (MAN.stats.done || done.length) + " 篇定稿，从教材停下的地方接着写：术语、曲线、力、菜、房子。" +
        "一屏看完，幻灯片每五秒换一篇。" +
        '</p><p class="eyebrow">杨晓兵的书阁 · 一层一层写下来</p></section>';

      h += '<section class="nh-main">';
      h += '<div class="nh-box"><div id="nhStage"></div><div class="nh-ctl" id="nhCtl">' +
        '<button type="button" class="nh-ar" data-go="-1" aria-label="上一篇">‹</button>' +
        '<div class="nh-dots" id="nhDots"></div>' +
        '<button type="button" class="nh-ar" data-go="1" aria-label="下一篇">›</button>' +
        '<span class="nh-tip">随手翻</span><span class="nh-idx" id="nhIdx"></span></div></div>';

      h += '<aside class="nh-map"><div class="nh-maph"><h3>领域地图</h3>' +
        '<a href="graph.html">看关系图 →</a></div><div class="nh-dmgrid">';
      (MAN.domains || []).forEach(function (d, i) {
        var c = COLORS[i % COLORS.length];
        h += '<a class="nh-dm" href="#/d/' + enc(d.dir) + '"><div class="nh-dmtop">' +
          '<i class="nh-di" style="background:' + c + '"></i><span class="nh-dn">' + esc(d.name) + "</span></div>" +
          '<div class="nh-dmmeta"><strong>' + cnt(d) + " 篇</strong><span>" + chn(d) + " 章</span></div></a>";
      });
      h += "</div><p class=\"nh-mapf\">八块地：点一块，进这个领域。</p></aside></section>";

      h += '<section class="nh-mini">';
      h += '<div class="nh-col"><h3>最新三篇</h3>' + latest.map(row).join("") +
        '<a class="nh-more" href="#/a">按月归档 →</a></div>';
      h += '<div class="nh-col"><h3>常被引用</h3>' + (hot.length ? hot.map(row).join("") :
        '<p class="nh-wait">关系图没取到，稍后刷新。</p>') + '<a class="nh-more" href="graph.html">看关系图 →</a></div>';
      h += '<div class="nh-col"><h3>常翻的标签</h3><div class="nh-tags">' +
        (MAN.tags || []).slice(0, 8).map(function (t) {
          return '<a class="nh-tag" href="#/t/' + enc(t.name) + '">' + esc(t.name) + "</a>";
        }).join("") + '</div><a class="nh-more" href="#/t">全部标签 ' + (MAN.tags || []).length + ' 个 →</a></div>';
      h += "</section>";

      document.body.classList.add("nh-home");
      view.innerHTML = h;
      paint();
      start();

      var ctl = document.getElementById("nhCtl");
      if (ctl) ctl.onclick = function (ev) {
        var d = ev.target.closest(".nh-dot");
        if (d) { go(Number(d.getAttribute("data-i")) || 0); return; }
        var b = ev.target.closest(".nh-ar");
        if (b) go(NH.i + Number(b.getAttribute("data-go") || 1));
      };
      var box = document.querySelector(".nh-box");
      if (box) {
        box.addEventListener("mouseenter", function () { NH.pause = true; });
        box.addEventListener("mouseleave", function () { NH.pause = false; });
      }
      document.onkeydown = function (ev) {
        if (!NH.items.length) return;
        if (ev.key === "ArrowLeft") go(NH.i - 1);
        else if (ev.key === "ArrowRight") go(NH.i + 1);
      };
      var kd = "";
      done.forEach(function (f) {
        var u = String(f.doc.updated || "");
        if (u > kd) kd = u;
      });
      var kv = document.getElementById("kver");
      if (kv) {
        kv.innerHTML = "内核 <b>v" + (kd ? kd.replace(/-/g, ".") : "—") + "</b><em>|</em>" +
          (MAN.stats.done || done.length) + " 篇<em>|</em>" + (MAN.stats.chapters || 0) + " 章" +
          "<em>|</em>换皮不换号";
      }
      document.title = "半亩书阁 · 个人知识库";
      window.scrollTo(0, 0);
    }).catch(function () {
      /* 取数失败就让老首页留着，不挡路 */
    }).then(function () { BUSY = false; });
  }

  function watch() {
    var view = document.getElementById("view");
    if (!view) return;
    var obs = new MutationObserver(function () {
      /* 老首页每次重渲染都会带回 .hero，见到就替换；非首页（文章、标签、归档）不动 */
      var hero = view.querySelector(".hero");
      if (hero && !document.getElementById("nhStage")) build();
      if (!hero && !document.getElementById("nhStage")) { stop(); document.body.classList.remove("nh-home"); }
    });
    obs.observe(view, { childList: true });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", function () { setTimeout(watch, 0); });
  else setTimeout(watch, 0);
})();
