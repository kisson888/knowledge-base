/* 站点层：品牌文案 + 首页版式。site.js 只管数据与路由，这里管「叫什么」和「长什么样」。
   每次渲染后先对齐品牌（面包屑根、头部标识、浏览器标题），再把首页顶层节点排成头图 + 双栏。 */
(function () {
  var BUSY = false;
  var MANC = null;
  var BASE = location.pathname.replace(/[^\/]*$/, "");

  var BRAND = {
    name: "半亩书阁",
    sub: "杨晓兵的书阁 · 一层一层写下来",
    title: "半亩书阁 · 个人知识库",
    lede: "一个私人知识库，按领域分章。一个主题写透一篇，写完一章再进下一章。找东西靠两个入口：标签和日期。"
  };

  function pick(v, cls) {
    var out = [], i, n = v.children;
    for (i = 0; i < n.length; i++) {
      if (n[i].classList && n[i].classList.contains(cls)) out.push(n[i]);
    }
    return out;
  }

  function el(tag, cls, text) {
    var d = document.createElement(tag);
    if (cls) d.className = cls;
    if (text != null) d.textContent = text;
    return d;
  }

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c];
    });
  }

  /* 取 manifest：优先用站点已下载的那份缓存 */
  function manifest(cb) {
    if (MANC) return cb(MANC);
    fetch(BASE + "manifest.json", { cache: "force-cache" })
      .then(function (r) { return r.json(); })
      .then(function (j) { MANC = j; cb(j); })
      .catch(function () { cb(null); });
  }

  /* 头图选文：定稿优先，元信息类领域（使用说明）不进头图，
     同期取摘要更完整的一篇，再按标题稳定排序 */
  var META_DOMAIN = /使用说明|关于|目录/;

  function latest(j) {
    var all = [];
    ((j && j.domains) || []).forEach(function (d) {
      (d.chapters || []).forEach(function (c) {
        (c.docs || []).forEach(function (x) {
          all.push({ doc: x, domain: d, chapter: c });
        });
      });
    });
    var done = all.filter(function (x) { return x.doc.status === "done"; });
    var pick = done.filter(function (x) { return !META_DOMAIN.test(x.domain.name || ""); });
    if (!pick.length) pick = done.length ? done : all;
    pick.sort(function (a, b) {
      var d = String(b.doc.updated || "").localeCompare(String(a.doc.updated || ""));
      if (d) return d;
      var t = (b.doc.tags || []).length - (a.doc.tags || []).length;
      if (t) return t;
      var s = (b.doc.summary || "").length - (a.doc.summary || "").length;
      if (s) return s;
      return String(a.doc.title || "").localeCompare(String(b.doc.title || ""));
    });
    return pick[0] || null;
  }

  function featured(node, j, primary) {
    var top = latest(j);
    if (!top) return;
    var d = top.doc;
    node.innerHTML = "";
    node.appendChild(el("p", "feat-eye", "本期重点 · " + (top.domain.name || "")));
    var a = el("a", "feat-t", d.title || "");
    a.href = "#/p/" + encodeURIComponent(d.path);
    node.appendChild(a);
    if (d.summary) node.appendChild(el("p", "feat-s", d.summary));
    var meta = el("p", "feat-m",
      (d.updated || "") + " · " + (top.chapter.dir ? top.chapter.name + " · " : "") + "已定稿");
    node.appendChild(meta);
    var tg = (d.tags || []).slice(0, 3);
    if (tg.length) {
      var box = el("div", "feat-tags");
      tg.forEach(function (t) {
        var c = el("a", "chip", t);
        c.href = "#/t/" + encodeURIComponent(t);
        box.appendChild(c);
      });
      node.appendChild(box);
    }
    if (primary) {
      var tt = (d.title || "").split("：")[0];
      var narrow = window.matchMedia("(max-width:760px)").matches;
      if (narrow) primary.textContent = "读这篇 →";
      else primary.textContent = "读这篇：" + (tt.length > 10 ? tt.slice(0, 10) + "…" : tt) + " →";
      primary.href = "#/p/" + encodeURIComponent(d.path);
    }
    node.setAttribute("data-filled", "1");
  }

  /* 品牌对齐：面包屑根、头部标识、浏览器标题 */
  function brand() {
    var v = document.getElementById("view");
    if (v) {
      var c = v.querySelector('.crumb a[href="#/"]');
      if (c && c.textContent !== BRAND.name) c.textContent = BRAND.name;
    }
    var b = document.querySelector(".brand");
    if (b) {
      var last = b.lastChild;
      if (last && last.nodeType === 3 && last.nodeValue.trim() !== BRAND.name) last.nodeValue = BRAND.name;
    }
    var t = document.title || "";
    if (t.indexOf(BRAND.name) > -1) return;
    if (t.indexOf("知识库") > -1) {
      t = t.replace(/知识库/g, BRAND.name);
      document.title = (t === BRAND.name) ? BRAND.title : t;
    } else if (t && t.indexOf(BRAND.name) === -1) {
      document.title = t + " · " + BRAND.name;
    } else if (!t) {
      document.title = BRAND.title;
    }
  }

  function layout() {
    var v = document.getElementById("view");
    if (!v || BUSY) return;
    var hero = pick(v, "hero")[0];
    if (!hero || hero.getAttribute("data-laid")) return;

    var stats = pick(v, "stats")[0];
    var cards = pick(v, "cards")[0];
    var cloud = pick(v, "cloud")[0];
    var arch = pick(v, "archlist")[0];
    var rows = pick(v, "rows")[0];
    var heads = pick(v, "sechead");
    if (!cards) return;

    BUSY = true;
    try {
      /* 1. 头图：左标题 + 入口，右「本期重点」，底部一条细统计 */
      var hl = el("div", "hero-l");
      var old = [].slice.call(hero.children);
      old.forEach(function (node) {
        if (node.classList.contains("rule")) { node.remove(); return; }
        hl.appendChild(node);
      });
      hl.insertBefore(el("p", "eyebrow", BRAND.sub), hl.firstChild);
      var h1 = hl.querySelector("h1");
      if (h1) h1.textContent = BRAND.name;
      var led = hl.querySelector(".lede");
      if (led) led.textContent = BRAND.lede;

      var ctl = el("div", "hero-ctl");
      var first = rows ? rows.querySelector("a.row") : null;
      if (first) {
        var t = first.querySelector(".rt");
        var name = t ? t.textContent.trim() : "最新一篇";
        if (name.length > 14) name = name.slice(0, 14) + "…";
        var go = el("a", "btn-main", "最近更新：" + name + " →");
        go.href = first.getAttribute("href");
        ctl.appendChild(go);
      }
      var ar = el("a", "btn-ghost", "按日期归档");
      ar.href = "#/a";
      ctl.appendChild(ar);
      hl.appendChild(ctl);

      var hr = el("div", "hero-r");
      hero.innerHTML = "";
      hero.appendChild(hl);
      hero.appendChild(hr);
      hero.setAttribute("data-laid", "1");

      if (stats) {
        stats.className = "statline";
        hero.appendChild(stats);
      }
      manifest(function (j) { if (j) featured(hr, j, ctl.firstChild); });

      /* 2. 主体双栏：左领域、右最近更新 + 标签 + 归档 */
      var wrap = el("div", "home");
      var main = el("div", "hmain");
      var side = el("aside", "hside");
      function put(box, head, body) {
        if (head) box.appendChild(head);
        if (body) box.appendChild(body);
      }
      put(main, heads[0], cards);
      put(side, heads[3], rows);
      put(side, heads[1], cloud);
      put(side, heads[2], arch);

      wrap.appendChild(main);
      wrap.appendChild(side);

      v.innerHTML = "";
      v.appendChild(hero);
      v.appendChild(wrap);
    } finally {
      BUSY = false;
    }
  }

  function attach() {
    var v = document.getElementById("view");
    if (!v) return;
    if (v.getAttribute("data-home-watch")) return;
    v.setAttribute("data-home-watch", "1");
    var mo = new MutationObserver(function () { brand(); layout(); });
    mo.observe(v, { childList: true });
    /* 标题可能晚于内容赋值，单独盯 head，避免顺序依赖 */
    try {
      new MutationObserver(function () { brand(); })
        .observe(document.head, { childList: true, subtree: true, characterData: true });
    } catch (e) {}
    window.addEventListener("hashchange", function () {
      brand(); setTimeout(brand, 60); setTimeout(brand, 400);
    });
    brand();
    layout();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", function () { setTimeout(attach, 0); });
  } else {
    setTimeout(attach, 0);
  }
})();
