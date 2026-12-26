/* 首页 v2：一屏看完，靠轮换不靠往下翻（2026-12-26）
   做法：site.js 仍按老结构渲染首页，这一层在渲染后整体换成新首页，
   不动 site.js 的正文、搜索与路由；换过一次就记号，不重复叠加。 */
(function () {
  "use strict";
  var BASE = location.pathname.replace(/[^\/]*$/, "");
  var MAN = null, DEG = null, BUSY = false, SIG = "";
  var NH = { items: [], i: 0, timer: 0, pause: false };

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function enc(s) { return encodeURIComponent(String(s)); }
  function get(p) {
    return fetch(BASE + p, { cache: "force-cache" }).then(function (r) {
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

  function row(f) {
    return '<a class="nh-row" href="#/p/' + enc(f.doc.path) + '"><span class="nh-rt">' + esc(f.doc.title) +
      '</span><span class="nh-rm">' + esc(f.doc.updated || "未标日期") + ' · ' + esc(f.domain.name) + '</span></a>';
  }
  function slideHTML(it, i) {
    var x = it.doc;
    return '<div class="nh-slide' + (i === NH.i ? ' on' : '') + '">' +
      '<p class="nh-k">' + esc(it.kind) + '<em> · ' + esc(it.domain.name) + '</em></p>' +
      '<h2 class="nh-t"><a href="#/p/' + enc(x.path) + '">' + esc(x.title) + '</a></h2>' +
      '<p class="nh-s">' + esc(x.summary || "这一篇没有写摘要。") + '</p>' +
      '<div class="nh-b"><span>' + esc(x.updated || "未标日期") + ' · ' + esc(it.chapter.name) + '</span>' +
      '<a class="nh-go" href="#/p/' + enc(x.path) + '">读这篇 →</a></div></div>';
  }
  function paint() {
    var box = document.getElementById("nhStage");
    if (!box) return;
    box.innerHTML = NH.items.map(slideHTML).join("");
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
    }, 6500);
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
      var latest = done.slice().sort(byDate).slice(0, 3).map(function (f) {
        return { doc: f.doc, domain: f.domain, chapter: f.chapter, kind: "最新" };
      });
      var deg = {};
      (DEG.nodes || []).forEach(function (n) { deg[n.id] = n.degree || 0; });
      var meta = /使用说明|关于|目录/;
      var hot = done.filter(function (f) { return !meta.test(f.domain.name || ""); })
        .slice().sort(function (a, b) { return (deg[b.doc.path] || 0) - (deg[a.doc.path] || 0); })
        .slice(0, 3);

      NH.items = latest.slice();
      var have = {};
      NH.items.forEach(function (it) { have[it.doc.path] = 1; });
      hot.forEach(function (f) {
        if (have[f.doc.path]) return;
        have[f.doc.path] = 1;
        NH.items.push({ doc: f.doc, domain: f.domain, chapter: f.chapter, kind: "常被引用" });
      });
      NH.i = 0;

      function cnt(d) {
        var n = 0;
        (d.chapters || []).forEach(function (c) { n += (c.docs || []).length; });
        return n + " 篇";
      }
      var Nd = (MAN.domains || []).length;
      var NdCn = "一二三四五六七八九十".charAt(Nd - 1) || String(Nd);
      var h = "";
      h += '<section class="nh-top"><p class="eyebrow">杨晓兵的书阁 · 一层一层写下来</p><h1>半亩书阁</h1>' +
        '<p class="nh-lede">' + NdCn + '个领域，一章一章往下写。不按目录堆，按关系读：翻到哪一篇，它都连着别处。</p></section>';
      h += '<section class="nh-box"><div class="nh-stage" id="nhStage"></div><div class="nh-ctl" id="nhCtl">' +
        '<button type="button" class="nh-ar" data-go="-1" aria-label="上一篇">‹</button>' +
        '<div class="nh-dots" id="nhDots"></div>' +
        '<button type="button" class="nh-ar" data-go="1" aria-label="下一篇">›</button>' +
        '<span class="nh-idx" id="nhIdx"></span></div></section>';
      h += '<section class="nh-mini">';
      h += '<div class="nh-col"><h3>最新三篇</h3>' + latest.map(row).join("") +
        '<a class="nh-more" href="#/a">按月归档 →</a></div>';
      h += '<div class="nh-col"><h3>常被引用</h3>' + (hot.length ? hot.map(row).join("") :
        '<p class="nh-wait">关系图没取到，稍后刷新。</p>') + '<a class="nh-more" href="graph.html">看关系图 →</a></div>';
      h += '<div class="nh-col"><h3>按领域</h3><div class="nh-doms">' + (MAN.domains || []).map(function (d) {
        return '<a class="nh-dom" href="#/d/' + enc(d.dir) + '">' + esc(d.name) + '<em>' + cnt(d) + '</em></a>';
      }).join("") + '</div><a class="nh-more" href="#/t">全部标签 ' + (MAN.tags || []).length + ' 个 →</a></div>';
      h += '</section>';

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
      if (hero && !document.getElementById("nhStage")) { SIG = ""; build(); }
      if (!hero) stop();
    });
    obs.observe(view, { childList: true });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", function () { setTimeout(watch, 0); });
  else setTimeout(watch, 0);
})();
