(function () {
  "use strict";
  var BASE = location.pathname.replace(/[^\/]*$/, "");
  var MAN = { generated: "", stats: {}, domains: [], tags: [], archive: [] };
  var FLAT = [];
  var view, qInput, curQ = "";

  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function enc(s) { return encodeURIComponent(String(s)); }
  function up(v) { return String(v == null ? "" : v); }
  function byDate(a, b) {
    var x = a.doc ? a.doc.updated : a.updated, y = b.doc ? b.doc.updated : b.updated;
    return up(y).localeCompare(up(x));
  }
  function meta(p) { for (var i = 0; i < FLAT.length; i++) if (FLAT[i].doc.path === p) return FLAT[i]; return null; }
  function monthOf(d) { return /^\d{4}-\d{2}/.test(d || "") ? up(d).slice(0, 7) : "未标注"; }
  function monthLabel(m) {
    if (/^\d{4}-\d{2}$/.test(m)) return m.slice(0, 4) + " 年 " + parseInt(m.slice(5, 7), 10) + " 月";
    return "未标注日期";
  }
  function pill(s) {
    var map = { done: ["done", "已定稿"], draft: ["draft", "草稿"], todo: ["todo", "待写"] };
    var x = map[s] || map.todo;
    return '<span class="pill ' + x[0] + '">' + x[1] + '</span>';
  }
  function chips(tags, n) {
    var a = (tags || []).slice(0, n || 99);
    if (!a.length) return "";
    return '<span class="chips">' + a.map(function (t) {
      return '<a class="chip" href="#/t/' + enc(t) + '">' + esc(t) + '</a>';
    }).join("") + '</span>';
  }
  function chipsFlat(tags, n) {
    var a = (tags || []).slice(0, n || 99);
    if (!a.length) return "";
    return '<div class="chips" style="margin-top:5px">' + a.map(function (t) {
      return '<span class="chip">' + esc(t) + '</span>';
    }).join("") + '</div>';
  }
  function crumb(parts) {
    return '<nav class="crumb">' + parts.map(function (p) {
      return p[1] == null ? '<span>' + esc(p[0]) + '</span>' : '<a href="' + p[1] + '">' + esc(p[0]) + '</a>';
    }).join('<b>/</b>') + '</nav>';
  }
  function sbox(v, label) {
    return '<div class="stat"><b>' + (v || 0) + '</b><span>' + label + '</span></div>';
  }
  function notFound(msg) {
    view.innerHTML = crumb([["知识库", "#/"], [msg, null]]) + '<div class="empty">' + esc(msg) + '</div>';
    window.scrollTo(0, 0);
  }
  function docRows(list) {
    if (!list.length) return '<div class="empty">还没有内容</div>';
    return '<div class="rows">' + list.map(function (f) {
      return '<a class="row" href="#/p/' + enc(f.doc.path) + '"><span class="rt">' + esc(f.doc.title) +
        '</span><span class="rm">' + esc(f.domain.name) + ' · ' + esc(f.doc.updated || "") + '</span></a>';
    }).join("") + '</div>';
  }
  function dateRows(list) {
    if (!list.length) return '<div class="empty">还没有内容</div>';
    return '<div class="rows">' + list.map(function (f) {
      return '<a class="row" href="#/p/' + enc(f.doc.path) + '"><span class="rt">' + esc(f.doc.title) +
        '</span><span class="rm">' + esc(f.doc.updated || "未标日期") + ' · ' + esc(f.domain.name) + (f.chapter.dir ? ' / ' + esc(f.chapter.name) : '') + '</span></a>';
    }).join("") + '</div>';
  }

  function home() {
    var st = MAN.stats || {}, ds = MAN.domains || [], i;
    var h = '<section class="hero"><h1>知识库</h1><p class="lede">按领域拆章、逐篇写深的结构化专题库。结构轴是领域 → 章 → 篇，横切轴是标签与日期。</p><div class="rule"></div></section>';
    h += '<div class="stats">' + sbox(st.domains, "领域") + sbox(st.chapters, "章节") + sbox(st.docs, "文档") + sbox(st.tags, "标签") + '</div>';
    h += '<div class="sechead"><h2>领域</h2><a href="#/t">按标签看 →</a></div><div class="cards">';
    for (i = 0; i < ds.length; i++) {
      var d = ds[i], n = 0, done = 0, chs = [];
      (d.chapters || []).forEach(function (c) {
        n += (c.docs || []).length;
        (c.docs || []).forEach(function (x) { if (x.status === "done") done++; });
        chs.push(c.name);
      });
      var pct = n ? Math.round(done / n * 100) : 0;
      h += '<a class="dcard" href="#/d/' + enc(d.dir) + '"><div class="dname">' + esc(d.name) + '</div>' +
        '<div class="dmeta">' + (d.chapters || []).length + ' 章 · ' + n + ' 篇 · 已定稿 ' + done + '</div>' +
        '<div class="bar"><i style="width:' + pct + '%"></i></div>' +
        '<div class="chs">' + esc(chs.slice(0, 3).join(" · ") || "待建章") + '</div></a>';
    }
    h += '</div>';
    h += '<div class="sechead"><h2>标签</h2><a href="#/t">全部 ' + (MAN.tags || []).length + ' 个 →</a></div>';
    h += '<div class="cloud">' + (MAN.tags || []).slice(0, 24).map(function (t) {
      return '<a class="t" href="#/t/' + enc(t.name) + '">' + esc(t.name) + '<b>' + t.count + '</b></a>';
    }).join("") + '</div>';
    h += '<div class="sechead"><h2>归档</h2><a href="#/a">按月归档 →</a></div><div class="archlist">';
    if (!(MAN.archive || []).length) h += '<div class="arow">暂无</div>';
    (MAN.archive || []).slice(0, 5).forEach(function (m) {
      h += '<a class="arow" href="#/a/' + enc(m.month) + '">' + monthLabel(m.month) + '<em>' + m.count + ' 篇</em></a>';
    });
    h += '</div>';
    h += '<div class="sechead"><h2>最近更新</h2><span>' + esc(MAN.generated || "") + '</span></div>';
    h += docRows(FLAT.slice().sort(byDate).slice(0, 8));
    view.innerHTML = h;
    document.title = "知识库";
    window.scrollTo(0, 0);
  }

  function domain(dir, chapDir) {
    var d = null;
    (MAN.domains || []).forEach(function (x) { if (x.dir === dir) d = x; });
    if (!d) return notFound("没有这个领域");
    var n = 0, chs = d.chapters || [];
    chs.forEach(function (c) { n += (c.docs || []).length; });
    var h = crumb([["知识库", "#/"], [d.name, null]]);
    h += '<section class="pagehead"><h1>' + esc(d.name) + '</h1><p class="lede">' + chs.length + ' 章 · ' + n + ' 篇</p></section>';
    if (chs.length > 1) {
      h += '<nav class="toc toc-inline"><div class="toctitle">章节目录</div><ul>' + chs.map(function (c) {
        return '<li><button type="button" class="toclink" data-id="ch-' + esc(c.dir) + '">' + esc(c.name) + '（' + (c.docs || []).length + '）</button></li>';
      }).join("") + '</ul></nav>';
    }
    chs.forEach(function (c) {
      h += '<section class="chap" id="ch-' + esc(c.dir) + '">';
      h += '<div class="sechead"><h2>' + esc(c.name) + '</h2><span>' + (c.docs || []).length + ' 篇</span></div>';
      h += '<div class="rows">' + (c.docs || []).map(function (x) {
        var st = x.status === "done" ? "已定稿" : x.status === "draft" ? "草稿" : "待写";
        return '<a class="row" href="#/p/' + enc(x.path) + '"><span class="rt">' + esc(x.title) +
          '</span><span class="rm">' + esc(x.updated || "") + ' · ' + st + '</span></a>';
      }).join("") + '</div>';
      h += '</section>';
    });
    view.innerHTML = h;
    document.title = d.name + " · 知识库";
    if (chapDir) {
      var t = document.getElementById("ch-" + chapDir);
      if (t) { t.scrollIntoView(); return; }
    }
    window.scrollTo(0, 0);
  }

  function buildToc() {
    var art = $("#art"), box = $("#tocwrap");
    if (!art || !box) return;
    var hs = $$("h2", art), i;
    if (hs.length < 2) { box.style.display = "none"; return; }
    var ul = document.createElement("ul");
    for (i = 0; i < hs.length; i++) {
      var h = hs[i];
      h.id = "s" + (i + 1);
      var li = document.createElement("li");
      var b = document.createElement("button");
      b.type = "button";
      b.className = "toclink";
      b.setAttribute("data-id", h.id);
      b.textContent = String(h.textContent || "").replace(/\s+/g, " ").trim();
      li.appendChild(b);
      ul.appendChild(li);
    }
    var nav = document.createElement("nav");
    nav.className = "toc";
    var ti = document.createElement("div");
    ti.className = "toctitle";
    ti.textContent = "本页目录";
    nav.appendChild(ti);
    nav.appendChild(ul);
    box.innerHTML = "";
    box.appendChild(nav);
    if ("IntersectionObserver" in window) {
      var links = $$(".toclink", box);
      var io = new IntersectionObserver(function (es) {
        es.forEach(function (e) {
          if (!e.isIntersecting) return;
          links.forEach(function (l) {
            l.classList.toggle("active", l.getAttribute("data-id") === e.target.id);
          });
        });
      }, { rootMargin: "-120px 0px -62% 0px", threshold: 0 });
      for (i = 0; i < hs.length; i++) io.observe(hs[i]);
    }
  }

  function doc(path) {
    var m = meta(path);
    if (!m) return notFound("没有这篇文档");
    view.innerHTML = '<div class="empty">读取正文…</div>';
    fetch(BASE + encodeURI(path) + "?t=" + Date.now(), { cache: "no-cache" }).then(function (r) {
      if (!r.ok) throw new Error("HTTP " + r.status);
      return r.text();
    }).then(function (text) {
      var body = text.replace(/^---[\s\S]*?\n---[ \t]*\n?/, "");
      var html = (window.marked && typeof marked.parse === "function") ? marked.parse(body) : "<pre>" + esc(body) + "</pre>";
      var d = m.domain, c = m.chapter, x = m.doc;
      var sibs = (c.docs || []), idx = -1, i;
      for (i = 0; i < sibs.length; i++) if (sibs[i].path === x.path) idx = i;
      var prev = idx > 0 ? sibs[idx - 1] : null;
      var next = idx >= 0 && idx < sibs.length - 1 ? sibs[idx + 1] : null;

      var h = crumb([["知识库", "#/"], [d.name, "#/d/" + enc(d.dir)], [c.name, "#/d/" + enc(d.dir) + "/" + enc(c.dir)], [x.title, null]]);
      h += '<div class="docgrid"><aside class="tocwrap" id="tocwrap"></aside><article class="art" id="art">';
      h += '<div class="artmeta">' + pill(x.status) + '<a class="date" href="#/a/' + enc(monthOf(x.updated)) + '">' + esc(x.updated || "未标日期") + '</a>' + chips(x.tags, 6) + '</div>';
      h += '<div class="md">' + html + '</div>';
      h += '<div class="pager">';
      h += prev ? '<a class="pg" href="#/p/' + enc(prev.path) + '"><span>← 上一篇</span>' + esc(prev.title) + '</a>' : '<span class="pg" style="visibility:hidden"></span>';
      h += next ? '<a class="pg next" href="#/p/' + enc(next.path) + '"><span>下一篇 →</span>' + esc(next.title) + '</a>' : '<span class="pg" style="visibility:hidden"></span>';
      h += '</div>';
      h += '<div class="artend"><a class="btn" href="#/d/' + enc(d.dir) + "/" + enc(c.dir) + '">↑ 回本章</a>';
      h += '<a class="btn" href="#/d/' + enc(d.dir) + '">回' + esc(d.name) + '</a>';
      h += '<a class="btn" href="#/t">按标签找</a>';
      h += '<a class="btn" href="#/">回首页</a></div>';
      h += '</article></div>';
      view.innerHTML = h;
      buildToc();
      document.title = x.title + " · 知识库";
      window.scrollTo(0, 0);
    }).catch(function (e) {
      view.innerHTML = '<div class="empty">正文读取失败：' + esc(e.message) + '</div>';
    });
  }

  function search(qRaw) {
    var q = (qRaw || "").trim();
    var isTag = q.charAt(0) === "#";
    var tv = isTag ? q.slice(1).trim() : "";
    var res = [];
    FLAT.forEach(function (f) {
      var d = f.doc;
      if (isTag) { if ((d.tags || []).indexOf(tv) >= 0) res.push(f); return; }
      var hay = [d.title, d.summary, f.domain.name, f.chapter.name, (d.tags || []).join(" ")].join(" ").toLowerCase();
      if (hay.indexOf(q.toLowerCase()) >= 0) res.push(f);
    });
    res.sort(byDate);
    var h = crumb([["知识库", "#/"], [isTag ? "标签检索" : "搜索结果", null]]);
    h += '<section class="pagehead"><h1>' + (isTag ? "标签：" + esc(tv) : "搜索：" + esc(q)) + '</h1><p class="lede">' + res.length + ' 条结果</p></section>';
    h += res.length ? dateRows(res) : '<div class="empty">没有匹配，换个词试试；查标签可以输 #标签</div>';
    view.innerHTML = h;
    document.title = (isTag ? tv : q) + " · 搜索";
    window.scrollTo(0, 0);
  }

  function tags() {
    var ts = MAN.tags || [];
    var h = crumb([["知识库", "#/"], ["标签", null]]);
    h += '<section class="pagehead"><h1>标签</h1><p class="lede">' + ts.length + ' 个标签，' + ((MAN.stats || {}).docs || 0) + ' 篇文档。标签横切领域与章节，用来找跨章的同一条线。</p></section>';
    h += '<div class="cloud big">' + ts.map(function (t) {
      var fz = 13 + Math.min(t.count, 8) * 1.4;
      return '<a class="t" href="#/t/' + enc(t.name) + '" style="font-size:' + fz.toFixed(1) + 'px">' + esc(t.name) + '<b>' + t.count + '</b></a>';
    }).join("") + '</div>';
    h += '<div class="sechead"><h2>标签清单</h2><span>按篇数排序</span></div>';
    h += '<table class="tb"><thead><tr><th>标签</th><th>篇数</th><th>涉及领域</th></tr></thead><tbody>';
    ts.forEach(function (t) {
      var ds = [];
      (t.docs || []).forEach(function (p) {
        var mm = meta(p);
        if (mm && ds.indexOf(mm.domain.name) < 0) ds.push(mm.domain.name);
      });
      h += '<tr><td><a href="#/t/' + enc(t.name) + '">' + esc(t.name) + '</a></td><td>' + t.count + '</td><td>' + esc(ds.join("、")) + '</td></tr>';
    });
    h += '</tbody></table>';
    view.innerHTML = h;
    document.title = "标签 · 知识库";
    window.scrollTo(0, 0);
  }

  function tag(name) {
    var t = null;
    (MAN.tags || []).forEach(function (x) { if (x.name === name) t = x; });
    if (!t) return notFound("没有这个标签");
    var list = (t.docs || []).map(meta).filter(Boolean).sort(byDate);
    var h = crumb([["知识库", "#/"], ["标签", "#/t"], [name, null]]);
    h += '<section class="pagehead"><h1>标签：' + esc(name) + '</h1><p class="lede">' + list.length + ' 篇 · 按更新日期倒序</p></section>';
    h += '<div class="rows">' + list.map(function (f) {
      return '<a class="row" href="#/p/' + enc(f.doc.path) + '"><span class="rt">' + esc(f.doc.title) +
        chipsFlat((f.doc.tags || []).filter(function (y) { return y !== name; }), 4) +
        '</span><span class="rm">' + esc(f.domain.name) + (f.chapter.dir ? ' / ' + esc(f.chapter.name) : '') + '<br>' + esc(f.doc.updated || "") + '</span></a>';
    }).join("") + '</div>';
    view.innerHTML = h;
    document.title = "标签：" + name;
    window.scrollTo(0, 0);
  }

  function arch() {
    var ar = (MAN.archive || []).slice(), total = 0;
    ar.forEach(function (m) { total += m.count; });
    var h = crumb([["知识库", "#/"], ["归档", null]]);
    h += '<section class="pagehead"><h1>归档</h1><p class="lede">按更新日期归档，' + ar.length + ' 个月 · ' + total + ' 篇。月份可点进去看当月全部文档。</p></section>';
    var years = {}, order = [];
    ar.forEach(function (m) {
      var y = /^\d{4}/.test(m.month) ? m.month.slice(0, 4) : "未标注";
      if (!years[y]) { years[y] = []; order.push(y); }
      years[y].push(m);
    });
    order = order.filter(function (y) { return y !== "未标注"; }).sort().reverse();
    if (years["未标注"]) order.push("未标注");
    order.forEach(function (y) {
      h += '<div class="yname">' + esc(y === "未标注" ? y : y + " 年") + '</div><div class="archlist">';
      years[y].forEach(function (m) {
        h += '<a class="arow" href="#/a/' + enc(m.month) + '">' + monthLabel(m.month) + '<em>' + m.count + ' 篇</em></a>';
      });
      h += '</div>';
    });
    if (!ar.length) h += '<div class="empty">还没有可归档的文档</div>';
    var all = FLAT.slice().sort(byDate);
    h += '<div class="sechead"><h2>全部文档</h2><span>' + all.length + ' 篇 · 按日期倒序</span></div>';
    h += dateRows(all);
    view.innerHTML = h;
    document.title = "归档 · 知识库";
    window.scrollTo(0, 0);
  }

  function archMonth(m) {
    var g = null;
    (MAN.archive || []).forEach(function (x) { if (x.month === m) g = x; });
    var list = g ? (g.docs || []).map(meta).filter(Boolean).sort(byDate) : [];
    var h = crumb([["知识库", "#/"], ["归档", "#/a"], [monthLabel(m), null]]);
    h += '<section class="pagehead"><h1>' + monthLabel(m) + '</h1><p class="lede">' + list.length + ' 篇</p></section>';
    h += list.length ? '<div class="rows">' + list.map(function (f) {
      return '<a class="row" href="#/p/' + enc(f.doc.path) + '"><span class="rt">' + esc(f.doc.title) + chipsFlat(f.doc.tags, 4) +
        '</span><span class="rm">' + esc(f.domain.name) + (f.chapter.dir ? ' / ' + esc(f.chapter.name) : '') + '<br>' + esc(f.doc.updated || "") + '</span></a>';
    }).join("") + '</div>' : '<div class="empty">这个月没有文档</div>';
    view.innerHTML = h;
    document.title = monthLabel(m) + " · 归档";
    window.scrollTo(0, 0);
  }

  function markNav() {
    var h = location.hash.replace(/^#/, "") || "/";
    var k = (h === "/t" || h.indexOf("/t/") === 0) ? "t" : ((h === "/a" || h.indexOf("/a/") === 0) ? "a" : "home");
    $$(".subnav a").forEach(function (a) {
      a.classList.toggle("on", a.getAttribute("data-k") === k);
    });
  }

  function render() {
    markNav();
    var h = location.hash.replace(/^#/, "");
    if (!h || h === "/") return home();
    if (h.indexOf("/d/") === 0) {
      var seg = h.slice(3).split("/");
      return domain(decodeURIComponent(seg[0]), seg[1] ? decodeURIComponent(seg[1]) : "");
    }
    if (h.indexOf("/p/") === 0) return doc(decodeURIComponent(h.slice(3)));
    if (h === "/t") return tags();
    if (h.indexOf("/t/") === 0) return tag(decodeURIComponent(h.slice(3)));
    if (h === "/a") return arch();
    if (h.indexOf("/a/") === 0) return archMonth(decodeURIComponent(h.slice(3)));
    return home();
  }

  function boot() {
    view = $("#view");
    qInput = $("#q");
    var top = $(".top");
    if (top && !$(".subnav")) {
      var sub = document.createElement("nav");
      sub.className = "subnav";
      sub.innerHTML = '<div class="in"><a href="#/" data-k="home">首页</a><a href="#/t" data-k="t">标签</a><a href="#/a" data-k="a">归档</a></div>';
      top.parentNode.insertBefore(sub, top.nextSibling);
    }
    try {
      var th = localStorage.getItem("kb-theme");
      if (th) document.documentElement.setAttribute("data-theme", th);
    } catch (e) {}
    $("#theme").addEventListener("click", function () {
      var cur = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
      document.documentElement.setAttribute("data-theme", cur);
      try { localStorage.setItem("kb-theme", cur); } catch (e) {}
    });
    var timer = null;
    qInput.addEventListener("input", function () {
      curQ = qInput.value;
      if (timer) clearTimeout(timer);
      timer = setTimeout(function () {
        if (!curQ.trim()) { render(); return; }
        search(curQ);
      }, 220);
    });
    $("#clearq").addEventListener("click", function () {
      qInput.value = ""; curQ = ""; render();
    });
    document.addEventListener("click", function (e) {
      var b = e.target.closest ? e.target.closest(".toclink") : null;
      if (!b) return;
      var id = b.getAttribute("data-id");
      if (!id) return;
      var t = document.getElementById(id);
      if (t) { e.preventDefault(); t.scrollIntoView({ behavior: "smooth", block: "start" }); }
    });
    window.addEventListener("hashchange", function () {
      if (qInput.value) { qInput.value = ""; curQ = ""; }
      render();
    });
    fetch(BASE + "manifest.json?t=" + Date.now(), { cache: "no-cache" }).then(function (r) {
      if (!r.ok) throw new Error("HTTP " + r.status);
      return r.json();
    }).then(function (j) {
      MAN = j || MAN;
      FLAT = [];
      (MAN.domains || []).forEach(function (d) {
        (d.chapters || []).forEach(function (c) {
          (c.docs || []).forEach(function (x) { FLAT.push({ doc: x, domain: d, chapter: c }); });
        });
      });
      var fg = $("#fgen");
      if (fg) fg.textContent = "索引生成于 " + (MAN.generated || "—");
      render();
    }).catch(function (e) {
      view.innerHTML = '<div class="empty">索引读取失败：' + esc(e.message) + '</div>';
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
