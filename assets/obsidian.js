/* 半亩书阁 · Obsidian Publish 式阅读
   左：站名 + 检索 + 库目录（领域 → 章 → 篇）
   中：笔记正文（相对 .md 链接按 vault 路径解析成本站路由，显示成 wikilink）
   右：局部图谱卡片 / 本页目录 / 反向链接 / 出链 / 相关
   手机：库目录收进抽屉，右侧内容落到正文之后。 */
(function () {
  "use strict";
  var BASE = location.pathname.replace(/[^\/]*$/, "");
  var manP = null, gP = null, ctxCache = {};
  var curPath = null, gridEl = null, treeEl = null, rightEl = null, tocEl = null;
  var gBox = null, lBox = null;
  var desktop = true;

  function $(s, r) { return (r || document).querySelector(s); }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function enc(s) { return encodeURIComponent(String(s)); }
  function el(tag, cls, txt) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (txt != null) e.textContent = txt;
    return e;
  }
  function svgEl(tag, attrs) {
    var e = document.createElementNS("http://www.w3.org/2000/svg", tag);
    for (var k in attrs) e.setAttribute(k, attrs[k]);
    return e;
  }
  function getJSON(p) {
    return fetch(BASE + p, { cache: "force-cache" }).then(function (r) {
      if (!r.ok) throw new Error(p + " HTTP " + r.status);
      return r.json();
    });
  }
  function manifest() { if (!manP) manP = getJSON("manifest.json"); return manP; }
  function graph() {
    if (window.KBGraph && typeof window.KBGraph.load === "function") {
      if (!gP) gP = new Promise(function (res) { window.KBGraph.load(res); });
      return gP;
    }
    if (!gP) gP = getJSON("graph.json");
    return gP;
  }
  function currentPath() {
    var h = location.hash || "";
    if (h.indexOf("#/p/") !== 0) return null;
    try { return decodeURIComponent(h.slice(4)); } catch (e) { return null; }
  }

  /* ---------- 路径与路由 ---------- */
  function resolve(href, basePath) {
    if (!href) return null;
    if (/^(?:[a-z]+:|\/\/|#|mailto:)/i.test(href)) return null;
    var cut = href.split("#"), anc = cut.length > 1 ? "#" + cut[1] : "";
    var raw = cut[0];
    try { raw = decodeURIComponent(raw); } catch (e) {}
    if (!/\.md$/i.test(raw)) return null;
    var dirs = basePath.split("/");
    dirs.pop();
    raw.split("/").forEach(function (seg) {
      if (!seg || seg === ".") return;
      if (seg === "..") { dirs.pop(); return; }
      dirs.push(seg);
    });
    if (!dirs.length) return null;
    return { path: dirs.join("/"), anchor: anc };
  }
  function route(p) {
    var a = String(p || "").split("/");
    if (a[a.length - 1] === "_index.md") {
      if (a.length === 3) return "#/d/" + enc(a[1]);
      if (a.length === 4) return "#/d/" + enc(a[1]) + "/" + enc(a[2]);
      return "#/";
    }
    return "#/p/" + enc(p);
  }

  /* ---------- 左栏：检索 + 库目录 ---------- */
  function buildTree(man, path) {
    var node = el("nav", "vault-tree");
    var total = 0;
    (man.domains || []).forEach(function (d) {
      (d.chapters || []).forEach(function (c) { total += (c.docs || []).length; });
    });

    var head = el("div", "vt-h");
    head.appendChild(el("span", null, "半亩书阁"));
    head.appendChild(el("em", null, total + " 篇"));
    node.appendChild(head);

    var q = el("div", "vt-q");
    var inp = el("input");
    inp.type = "search";
    inp.placeholder = "搜标题、标签…";
    inp.setAttribute("aria-label", "筛选库目录");
    q.appendChild(inp);
    node.appendChild(q);

    var list = el("div", "vt-list");
    (man.domains || []).forEach(function (d) {
      var n = 0, openD = path && path.indexOf("kb/" + d.dir + "/") === 0;
      (d.chapters || []).forEach(function (c) { n += (c.docs || []).length; });
      var det = el("details", "vt-d");
      if (openD) det.open = true;
      var sum = el("summary");
      sum.appendChild(el("span", "vt-sw"));
      sum.appendChild(el("span", "vt-nm", d.name));
      sum.appendChild(el("em", null, String(n)));
      det.appendChild(sum);

      (d.chapters || []).forEach(function (c) {
        var openC = openD && path && path.indexOf("kb/" + d.dir + "/" + (c.dir || "") + "/") === 0;
        var cd = el("details", "vt-c");
        if (openC) cd.open = true;
        var cs = el("summary");
        cs.appendChild(el("span", "vt-sw"));
        cs.appendChild(el("span", "vt-nm", c.name));
        cs.appendChild(el("em", null, String((c.docs || []).length)));
        cd.appendChild(cs);
        if (!(c.docs || []).length) {
          cd.appendChild(el("div", "vt-empty", "待写"));
        } else {
          (c.docs || []).forEach(function (x) {
            var a = el("a", "vt-p" + (x.path === path ? " on" : ""), x.title);
            a.href = "#/p/" + enc(x.path);
            a.setAttribute("data-t", (String(x.title) + " " + (x.tags || []).join(" ")).toLowerCase());
            if (x.path === path) a.setAttribute("aria-current", "page");
            cd.appendChild(a);
          });
        }
        det.appendChild(cd);
      });
      list.appendChild(det);
    });
    node.appendChild(list);

    inp.addEventListener("input", function () {
      var v = inp.value.trim().toLowerCase();
      var docs = list.querySelectorAll(".vt-p");
      for (var i = 0; i < docs.length; i++) {
        docs[i].style.display = (!v || docs[i].getAttribute("data-t").indexOf(v) >= 0) ? "" : "none";
      }
      var chs = list.querySelectorAll(".vt-c");
      for (var j = 0; j < chs.length; j++) {
        var vis = chs[j].querySelectorAll(".vt-p:not([style*='none'])").length;
        chs[j].style.display = (v && !vis) ? "none" : "";
        if (v) chs[j].open = true;
      }
      var doms = list.querySelectorAll(".vt-d");
      for (var k = 0; k < doms.length; k++) {
        var dv = doms[k].querySelectorAll(".vt-p:not([style*='none'])").length;
        doms[k].style.display = (v && !dv) ? "none" : "";
        if (v) doms[k].open = true;
      }
      var empty = list.querySelector(".vt-nores");
      if (!empty) { empty = el("div", "vt-empty vt-nores", "没找到，换个词"); list.appendChild(empty); }
      empty.style.display = (v && !list.querySelector(".vt-p:not([style*='none'])")) ? "" : "none";
    });
    return node;
  }

  /* ---------- 右栏：局部图谱 ---------- */
  function localGraph(g, path) {
    var nb = [], seen = {};
    g.edges.forEach(function (e) {
      var a = null;
      if (e.source === path) a = e.target;
      else if (e.target === path) a = e.source;
      if (!a || seen[a]) return;
      seen[a] = 1; nb.push(a);
    });
    var byId = {};
    (g.nodes || []).forEach(function (n) { byId[n.id] = n; });

    var box = el("div", "vr-g");
    var W = 208, H = 154, cx = W / 2, cy = 76, rx = 84, ry = 50;
    var svg = svgEl("svg", { viewBox: "0 0 " + W + " " + H, role: "img", "aria-label": "局部图谱" });

    var list = nb.slice(0, 7).map(function (id, i) {
      var a = (i / Math.max(1, Math.min(nb.length, 7))) * Math.PI * 2 - Math.PI / 2;
      return { id: id, x: cx + Math.cos(a) * rx, y: cy + Math.sin(a) * ry };
    });

    list.forEach(function (n) {
      svg.appendChild(svgEl("line", { x1: cx, y1: cy, x2: n.x, y2: n.y, "class": "vrg-e" }));
    });

    /* 标签按屏幕位置避让：都排在点的外侧，撞上就上下推开 */
    var labs = list.map(function (n) {
      var t = byId[n.id] ? byId[n.id].title : n.id;
      var s2 = String(t).split("：")[0];
      if (s2.length > 7) s2 = s2.slice(0, 7) + "…";
      var w = s2.length * 10.4;
      return {
        id: n.id, s: s2, w: w,
        x: Math.max(w / 2 + 2, Math.min(W - w / 2 - 2, n.x)),
        y: Math.max(12, Math.min(H - 6, n.y < cy ? n.y - 10 : n.y + 16))
      };
    });
    labs.sort(function (a, b) { return a.y - b.y; });
    for (var pass = 0; pass < 5; pass++) {
      for (var i2 = 0; i2 < labs.length; i2++) {
        for (var j2 = i2 + 1; j2 < labs.length; j2++) {
          var A = labs[i2], B = labs[j2];
          if (Math.abs(A.x - B.x) >= (A.w + B.w) / 2) continue;
          if (Math.abs(A.y - B.y) >= 11) continue;
          B.y = A.y + 11;
          if (B.y > H - 4) B.y = Math.max(11, A.y - 11);
        }
      }
    }

    list.forEach(function (n) {
      var t = byId[n.id] ? byId[n.id].title : n.id;
      var a = svgEl("a", { href: "#/p/" + enc(n.id) });
      var hit = svgEl("title"); hit.textContent = String(t); a.appendChild(hit);
      a.appendChild(svgEl("circle", { cx: n.x, cy: n.y, r: 3.4, "class": "vrg-n" }));
      svg.appendChild(a);
    });
    labs.forEach(function (l) {
      var a2 = svgEl("a", { href: "#/p/" + enc(l.id) });
      var tx = svgEl("text", { x: l.x.toFixed(1), y: l.y.toFixed(1), "text-anchor": "middle", "class": "vrg-l" });
      tx.textContent = l.s;
      a2.appendChild(tx);
      svg.appendChild(a2);
    });

    var ca = svgEl("a", { href: "#/p/" + enc(path) });
    ca.appendChild(svgEl("circle", { cx: cx, cy: cy, r: 9, "class": "vrg-cr" }));
    ca.appendChild(svgEl("circle", { cx: cx, cy: cy, r: 4.6, "class": "vrg-c" }));
    svg.appendChild(ca);
    box.appendChild(svg);
    return box;
  }

  /* ---------- 右栏：双链 ---------- */
  function cleanLine(s) {
    return String(s || "")
      .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
      .replace(/[*_`>]/g, "")
      .replace(/\s+/g, " ")
      .replace(/^[-–—\s]+/, "")
      .trim();
  }
  function snippet(srcPath, token) {
    var key = srcPath + "\u0000" + token;
    if (ctxCache[key]) return ctxCache[key];
    var p = fetch(BASE + encodeURI(srcPath), { cache: "force-cache" })
      .then(function (r) { return r.ok ? r.text() : ""; })
      .then(function (txt) {
        var body = txt.replace(/^---[\s\S]*?\n---[ \t]*\n?/, "");
        var lines = body.split(/\r?\n/);
        for (var i = 0; i < lines.length; i++) {
          if (lines[i].indexOf(token) < 0) continue;
          var c = cleanLine(lines[i]);
          if (!c) continue;
          ctxCache[key] = c.length > 92 ? c.slice(0, 92) + "…" : c;
          return ctxCache[key];
        }
        return "";
      })
      .catch(function () { return ""; });
    ctxCache[key] = p;
    return p;
  }

  function linkItem(id, byId, token) {
    var n = byId[id];
    var a = el("a", "vr-i");
    a.href = "#/p/" + enc(id);
    a.appendChild(el("b", null, n ? n.title : id));
    var ctx = el("span");
    a.appendChild(ctx);
    a.appendChild(el("em", null, n ? (n.domain + (n.chapter ? " · " + n.chapter : "")) : ""));
    Promise.resolve(snippet(id, token)).then(function (t) {
      if (!t) { ctx.remove(); return; }
      ctx.textContent = t;
    });
    return a;
  }

  function buildRight(g, path) {
    var byId = {};
    (g.nodes || []).forEach(function (n) { byId[n.id] = n; });
    var TYPE = (window.KBGraph && window.KBGraph.TYPE_NAME) || {
      series: "同章相邻", cite: "明确引用", tag: "共享标签",
      term: "概念共现", chapter: "同章他篇", domain: "同领域跨章"
    };
    var token = path.split("/").pop().replace(/\.md$/i, "");
    var inb = [], out = [], weak = [], seen = {};

    g.edges.forEach(function (e) {
      var types = e.types || [];
      var dir = null, other = null;
      if (e.cite_from && e.cite_to && e.cite_from.length && e.cite_to.length) {
        var isFrom = e.cite_from.indexOf(path) >= 0, isTo = e.cite_to.indexOf(path) >= 0;
        if (isFrom) { dir = "out"; other = e.target; }
        if (isTo) { dir = "in"; other = e.source; }
        if (isFrom && isTo) other = e.source === path ? e.target : e.source;
      }
      if (!dir && e.source === path) { dir = "out"; other = e.target; }
      else if (!dir && e.target === path) { dir = "in"; other = e.source; }
      if (!dir || !other || other === path) return;
      var isCite = types.indexOf("cite") >= 0;
      var key = (isCite ? "c" : "w") + other + (isCite ? "" : types.join(""));
      if (seen[key]) return;
      seen[key] = 1;
      if (isCite) { if (dir === "out") out.push(other); else inb.push(other); }
      else weak.push({ id: other, types: types });
    });

    /* 图谱卡片 */
    var gb = el("div", "vr-graph");
    var gh = el("div", "vr-h");
    gh.appendChild(el("span", null, "局部图谱"));
    var gl = el("a", "vr-h-r", "全图 →");
    gl.href = "graph.html?focus=" + enc(path);
    gh.appendChild(gl);
    gb.appendChild(gh);
    gb.appendChild(localGraph(g, path));

    /* 链接块 */
    var lb = el("div", "vr-links");
    function sec(title, count) {
      var h = el("div", "vr-h");
      h.appendChild(el("span", null, title));
      if (count != null) h.appendChild(el("i", null, String(count)));
      lb.appendChild(h);
    }

    sec("反向链接", inb.length);
    if (!inb.length) lb.appendChild(el("div", "vr-none", "还没有别的篇明确引到本篇"));
    else {
      inb.slice(0, 8).forEach(function (id) { lb.appendChild(linkItem(id, byId, token)); });
      if (inb.length > 8) lb.appendChild(el("div", "vr-none", "另有 " + (inb.length - 8) + " 篇"));
    }

    sec("出链", out.length);
    if (!out.length) lb.appendChild(el("div", "vr-none", "本篇正文没链到别的篇"));
    else {
      out.slice(0, 8).forEach(function (id) {
        var a = el("a", "vr-i");
        a.href = "#/p/" + enc(id);
        a.appendChild(el("b", null, byId[id] ? byId[id].title : id));
        a.appendChild(el("em", null, byId[id] ? (byId[id].domain + (byId[id].chapter ? " · " + byId[id].chapter : "")) : ""));
        lb.appendChild(a);
      });
      if (out.length > 8) lb.appendChild(el("div", "vr-none", "另有 " + (out.length - 8) + " 篇"));
    }

    if (weak.length) {
      sec("相关", weak.length);
      weak.slice(0, 4).forEach(function (w) {
        var a2 = el("a", "vr-i");
        a2.href = "#/p/" + enc(w.id);
        a2.appendChild(el("b", null, byId[w.id] ? byId[w.id].title : w.id));
        var tags = (w.types || []).filter(function (t) { return t !== "cite"; }).map(function (t) { return TYPE[t] || t; });
        a2.appendChild(el("em", null, tags.join(" · ")));
        lb.appendChild(a2);
      });
      if (weak.length > 4) lb.appendChild(el("div", "vr-none", "另有 " + (weak.length - 4) + " 条弱关系"));
    }
    return { g: gb, l: lb };
  }

  /* ---------- 正文内链改写 ---------- */
  function rewriteLinks(art, base) {
    var anchors = art.querySelectorAll(".md a[href]");
    for (var i = 0; i < anchors.length; i++) {
      var a = anchors[i], href = a.getAttribute("href");
      var r = resolve(href, base);
      if (!r) continue;
      a.setAttribute("href", route(r.path) + r.anchor);
      a.className = a.className ? a.className + " wl" : "wl";
      a.setAttribute("data-vault", r.path);
    }
  }

  /* ---------- 三栏摆放 ---------- */
  function place() {
    desktop = !window.matchMedia("(max-width:980px)").matches;
    var q = $("#q");
    if (q) q.placeholder = desktop ? "搜标题、标签、摘要；#标签 精确筛" : "搜标题、标签";
    if (!gridEl || !tocEl) return;
    if (desktop) {
      if (rightEl.parentNode !== gridEl) gridEl.appendChild(rightEl);
      if (gBox && gBox.parentNode !== rightEl) rightEl.appendChild(gBox);
      if (lBox && (tocEl.parentNode !== rightEl || tocEl.nextSibling !== lBox)) {
        rightEl.insertBefore(tocEl, lBox);
      }
      if (lBox && lBox.parentNode !== rightEl) rightEl.appendChild(lBox);
      if (treeEl) treeEl.classList.remove("on");
      var back = $(".vt-back");
      if (back) back.classList.remove("on");
    } else {
      if (tocEl.parentNode !== gridEl) gridEl.insertBefore(tocEl, gridEl.firstChild);
      if (rightEl.parentNode !== gridEl) gridEl.appendChild(rightEl);
      if (gBox && gBox.parentNode !== rightEl) rightEl.insertBefore(gBox, rightEl.firstChild);
      if (lBox && lBox.parentNode !== rightEl) rightEl.appendChild(lBox);
    }
  }

  function drawer() {
    if (!treeEl) return;
    var on = treeEl.classList.contains("on");
    treeEl.classList.toggle("on", !on);
    var back = $(".vt-back");
    if (back) back.classList.toggle("on", !on);
  }

  /* ---------- 组装 ---------- */
  function decorate() {
    var art = document.getElementById("art");
    if (!art) return;
    var path = currentPath();
    if (!path) return;
    if (path === curPath && art.getAttribute("data-obs") === "1") return;
    var grid = art.parentNode;
    if (!grid || !grid.classList || !grid.classList.contains("docgrid")) return;

    curPath = path;
    art.setAttribute("data-obs", "1");
    gridEl = grid;
    grid.classList.add("obs");
    tocEl = document.getElementById("tocwrap");
    rewriteLinks(art, path);

    treeEl = el("nav", "vault-tree");
    rightEl = el("aside", "vault-right");
    if (!grid.querySelector(".vault-tree")) grid.insertBefore(treeEl, grid.firstChild);

    var back = $(".vt-back");
    if (!back) {
      back = el("div", "vt-back");
      document.body.appendChild(back);
      back.addEventListener("click", function () {
        if (treeEl) treeEl.classList.remove("on");
        back.classList.remove("on");
      });
    }

    if (!$(".vault-toggle")) {
      var top = $(".top .in");
      if (top) {
        var b = el("button", "vault-toggle", "☰");
        b.type = "button";
        b.setAttribute("aria-label", "库目录");
        b.addEventListener("click", drawer);
        var sb = $(".searchbox", top);
        if (sb) top.insertBefore(b, sb); else top.appendChild(b);
      }
    }

    place();
    render();
  }

  function render() {
    var path = curPath;
    var wasOn = treeEl && treeEl.classList.contains("on");

    manifest().then(function (man) {
      if (!treeEl || curPath !== path) return;
      var built = buildTree(man, path);
      treeEl.className = "vault-tree" + (wasOn ? " on" : "");
      treeEl.innerHTML = "";
      while (built.firstChild) treeEl.appendChild(built.firstChild);
    }).catch(function () {});

    graph().then(function (g) {
      if (!g || !g.edges || !rightEl || curPath !== path) return;
      var parts = buildRight(g, path);
      gBox = parts.g;
      lBox = parts.l;
      if (gBox.parentNode === rightEl) rightEl.removeChild(gBox);
      if (lBox.parentNode === rightEl) rightEl.removeChild(lBox);
      rightEl.insertBefore(gBox, rightEl.firstChild);
      rightEl.appendChild(lBox);
      place();
    }).catch(function () {});
  }

  function schedule() { setTimeout(decorate, 220); }

  function boot() {
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", schedule);
    else schedule();
    window.addEventListener("hashchange", function () { curPath = null; setTimeout(decorate, 320); });
    var view = document.getElementById("view");
    if (view && window.MutationObserver) {
      var t = null;
      new MutationObserver(function () {
        clearTimeout(t);
        t = setTimeout(function () {
          if (!document.getElementById("art")) curPath = null;
          decorate();
        }, 200);
      }).observe(view, { childList: true });
    }
    var mq = window.matchMedia("(max-width:980px)");
    var onChange = function () { place(); };
    if (mq.addEventListener) mq.addEventListener("change", onChange);
    else if (mq.addListener) mq.addListener(onChange);
    window.addEventListener("resize", function () {
      clearTimeout(window.__obsR);
      window.__obsR = setTimeout(place, 160);
    });
  }

  boot();
})();
