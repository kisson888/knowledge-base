/* 关系图页：力导向图 + 双链面板。
   数据全部来自 manifest.json 与 graph.json，前端不手写节点。
   cite 边带 cite_from / cite_to 时按方向算入链出链，没带就当方向未知。 */
(function () {
  "use strict";
  var BASE = location.pathname.replace(/[^\/]*$/, "");
  var COLORS = ["#b4471f", "#2f5540", "#3b5f8a", "#8a6a2f", "#6d4c7d", "#2f6f6f"];
  /* 语义关系配色：八、关联文档里标的六类词，边按类型分色 */
  var RELC = { "同源": "#6d4c7d", "因果": "#b4471f", "对照": "#2f6f6f", "递进": "#2f5540", "反例": "#8a6a2f", "换算": "#3b5f8a" };
  var relFilter = "all";
  var NS = "http://www.w3.org/2000/svg";

  var stage = document.getElementById("stage");
  var svg = document.getElementById("svg");
  var tip = document.getElementById("tip");
  var panel = document.getElementById("panel");
  var legend = document.getElementById("legend");
  var shelf = document.getElementById("shelf");
  var allsum = document.getElementById("allsum");
  var hint = document.getElementById("hint");

  var nodes = [], edges = [], byId = {}, domainColor = {};
  var W = 0, H = 0;
  var view = { x: 0, y: 0, k: 1 };
  var selId = null, hoverId = null, labelsOn = true, localMode = false;
  var nodeScale = 1;   // 与 view.k 成反比，保证放大时字号和圆点不被吹大
  var gRoot, gEdge, gNode;

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c];
    });
  }
  /* 手机上画布窄，标签留几个字排得开 */
  function nameLimit() { return W < 620 ? 7 : 10; }
  /* 窄屏画布只有桌面的三分之一宽，同一套力参数会把人挤成一团 */
  function narrow() { return W < 620; }
  function short(t) {
    var s = String(t || "").split("：")[0];
    /* 篇名长的截一下，密集处标签才不会叠成一团 */
    var L = nameLimit();
    return s.length > L ? s.slice(0, L) + "…" : s;
  }
  function get(p) {
    return fetch(BASE + p, { cache: "force-cache" }).then(function (r) {
      if (!r.ok) throw new Error(p + " HTTP " + r.status);
      return r.json();
    });
  }
  function el(name, attrs, parent) {
    var e = document.createElementNS(NS, name);
    for (var k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }

  /* ---------- 布局 ---------- */
  function seedPosition() {
    var doms = [];
    nodes.forEach(function (n) { if (!n.hidden && doms.indexOf(n.domain) < 0) doms.push(n.domain); });
    if (!doms.length) return;
    var R = Math.min(W, H) * (narrow() ? 0.34 : 0.17);
    doms.forEach(function (d, di) {
      var cx = W / 2 + Math.cos(di / doms.length * Math.PI * 2 - Math.PI / 2) * R;
      var cy = H / 2 + Math.sin(di / doms.length * Math.PI * 2 - Math.PI / 2) * R;
      var group = nodes.filter(function (n) { return !n.hidden && n.domain === d; });
      group.forEach(function (n, k) {
        var a = k / group.length * Math.PI * 2;
        var r = group.length > 1 ? (narrow() ? 72 + k * 11 : 26 + k * 4) : 0;
        n.x = cx + Math.cos(a) * r;
        n.y = cy + Math.sin(a) * r;
        n.vx = 0; n.vy = 0; n.fixed = false;
      });
    });
  }

  function layout(iters, strength) {
    var pool = nodes.filter(function (n) { return !n.hidden; });
    if (!pool.length) return;
    var st = strength || 1;
    /* 斥力别一味加码：窄屏加狠了，点会一起撞到画布边上排成一列。
       先把大体摆开，再用一遍 relax 把挨得太近的点按最小间距推开。 */
    var rep = (narrow() ? 4200 : 13200) * st;
    var hardD = narrow() ? 92 : 150;
    var hardK = narrow() ? 0.3 : 1.1;
    var gs = Math.sqrt(st);
    var cx = W / 2, cy = H / 2;
    /* 横向斥力按画布宽高比给：宽屏拉横铺满，接近方的画布就别拉，免得上下一大片空 */
    var ax = Math.max(1, Math.min(2.3, (W / H) * 0.82));
    var i, j, a, b, dx, dy, d, f;

    for (var it = 0; it < iters; it++) {
      for (i = 0; i < pool.length; i++) { pool[i].fx = 0; pool[i].fy = 0; }

      for (i = 0; i < pool.length; i++) {
        a = pool[i];
        for (j = i + 1; j < pool.length; j++) {
          b = pool[j];
          dx = a.x - b.x; dy = a.y - b.y;
          d = Math.sqrt(dx * dx + dy * dy) || 0.01;
          f = rep / (d * d + 900);
          /* 近处再补一道硬斥力：互相全连的那一小簇，点与点之间也要留出放标签的空 */
          if (d < hardD) f += (hardD - d) * hardK * st;
          /* 画布是横长条，横向斥力给足，图才会铺开，不至于在中间缩成一团 */
          a.fx += dx / d * f * ax; a.fy += dy / d * f;
          b.fx -= dx / d * f * ax; b.fy -= dy / d * f;
        }
      }

      for (i = 0; i < edges.length; i++) {
        var e = edges[i];
        a = byId[e.source]; b = byId[e.target];
        if (!a || !b || a.hidden || b.hidden) continue;
        dx = a.x - b.x; dy = a.y - b.y;
        d = Math.sqrt(dx * dx + dy * dy) || 0.01;
        var L = 64 + (100 - (e.strength || 50)) * 0.45;
        f = (d - L) * 0.06 * (0.65 + (e.strength || 50) / 100);
        a.fx -= dx / d * f; a.fy -= dy / d * f;
        b.fx += dx / d * f; b.fy += dy / d * f;
      }

      for (i = 0; i < pool.length; i++) {
        a = pool[i];
        var cen = narrow() ? 0.055 : 0.019;
        a.fx += (cx - a.x) * cen / gs;
        a.fy += (cy - a.y) * cen / gs;
        if (a.fixed) { a.vx = 0; a.vy = 0; continue; }
        a.vx = (a.vx + a.fx) * 0.78;
        a.vy = (a.vy + a.fy) * 0.78;
        var sp = Math.sqrt(a.vx * a.vx + a.vy * a.vy);
        if (sp > 16) { a.vx = a.vx / sp * 16; a.vy = a.vy / sp * 16; }
        a.x += a.vx; a.y += a.vy;
      }
    }

    pool.forEach(function (n) {
      var cm = narrow() ? 18 : 46, cmy = narrow() ? 18 : 40;
      n.x = Math.max(cm, Math.min(W - cm, n.x));
      n.y = Math.max(cmy, Math.min(H - cmy, n.y));
    });
  }

  /* 最小间距约束：力导向收尾常有两个点落在几乎同一处，手机屏上就成了一个黑疙瘩。
     这里只做几何推挤，不参与力学，推开到 minD 为止，各让一半，谁也别把谁顶出画布。 */
  function relax(minD, iters) {
    var pool = nodes.filter(function (n) { return !n.hidden; });
    var cm = narrow() ? 18 : 46, cmy = narrow() ? 18 : 40;
    for (var it = 0; it < (iters || 80); it++) {
      var moved = false;
      for (var i = 0; i < pool.length; i++) {
        for (var j = i + 1; j < pool.length; j++) {
          var a = pool[i], b = pool[j];
          var dx = b.x - a.x, dy = b.y - a.y;
          var d = Math.sqrt(dx * dx + dy * dy);
          if (d >= minD) continue;
          if (d < 0.001) { var ang = ((i * 7 + j * 13) % 360) / 180 * Math.PI; dx = Math.cos(ang); dy = Math.sin(ang); d = 1; }
          var s2 = (minD - d) * 0.5 * 0.94;
          var px = dx / d * s2, py = dy / d * s2;
          a.x = Math.max(cm, Math.min(W - cm, a.x - px)); a.y = Math.max(cmy, Math.min(H - cmy, a.y - py));
          b.x = Math.max(cm, Math.min(W - cm, b.x + px)); b.y = Math.max(cmy, Math.min(H - cmy, b.y + py));
          moved = true;
        }
      }
      if (!moved) break;
    }
  }

  /* 量真的字宽，比按字数乘系数准，边上就不会被长标题顶出去 */
  function textHalf(n) {
    var w = 0;
    try { w = n.elT.getComputedTextLength(); } catch (e) { w = 0; }
    return w > 0 ? w / 2 : Math.max(12, n.elT.textContent.length * 5.6 * nodeScale);
  }

  function fitView(pad) {
    var pool = nodes.filter(function (n) { return !n.hidden; });
    if (!pool.length) return;
    pad = pad || 30;
    /* 字号由 nodeScale 决定，nodeScale 又由 k 决定，
       所以量两遍包围盒，第二遍按新字号量，边上就不会被字顶出去 */
    for (var pass = 0; pass < 2; pass++) {
      var x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      pool.forEach(function (n) {
        var half = textHalf(n) + 2;
        var ly = labelY(n);
        x0 = Math.min(x0, n.x - half); x1 = Math.max(x1, n.x + half);
        y0 = Math.min(y0, n.y - 14 * nodeScale, ly - 13 * nodeScale);
        y1 = Math.max(y1, n.y + 14 * nodeScale, ly + 13 * nodeScale);
      });
      var w = Math.max(x1 - x0, 90), h = Math.max(y1 - y0, 90);
      /* 上面有工具条、下面有图例，两头都多留一点，首行字才不会被压住。
         局部图点少、四周本来就松，两头只留够避让的就行，别把图往中间挤 */
      var padT = pad + (narrow() ? 8 : localMode ? 10 : 18);
      var padB = pad + (narrow() ? 10 : localMode ? 12 : 26);
      view.k = Math.max(narrow() ? 0.55 : 0.42, Math.min((W - pad * 2) / w, (H - padT - padB) / h, 2.6));
      view.x = W / 2 - (x0 + x1) / 2 * view.k;
      view.y = padT + (H - padT - padB) / 2 - (y0 + y1) / 2 * view.k;
      rescale();
    }
    applyView();
  }
  /* view.k 变大时把圆点半径和字号按比例收回去，
     屏幕上看到的大小基本恒定，放大相当于把版面拉开，而不是把字吹大。 */
  function rescale() {
    /* 字号要抵掉 view.k 的放大缩小，屏幕上看到的大小才恒定。
       k 小的时候（手机上常见）要放得更大，不然字缩成一片 */
    /* 全局图只往下补，不往上吹，不然字一大包围盒就大，越补越小；
       局部图点少，允许把字撑到 1.9，手机上才看得清；窄屏允许到 1.4 */
    var cap = narrow() ? 1.4 : localMode ? 1.9 : 1.0;
    nodeScale = Math.max(0.42, Math.min(cap, 1 / view.k));
    /* 局部图里点少，圆点和字样整体放一点，不至于满屏留白配几个小点 */
    var extra = localMode ? 1.95 : 1;
    nodes.forEach(function (n) {
      if (!n.elC) return;
      var base = 3.4 + (n.degree || 0) * 0.95;
      n.elC.setAttribute("r", (base * nodeScale * extra).toFixed(2));
      if (n.elHalo) n.elHalo.setAttribute("r", (base * nodeScale * extra * 2.1).toFixed(2));
      n.elT.style.fontSize = (12 * nodeScale * (localMode ? 1.1 : 1)).toFixed(2) + "px";
      /* 局部图里线从中间四处发散，字上难免有线过，背景描边加厚，字就压得住 */
      n.elT.style.strokeWidth = localMode ? "4.6px" : "3px";
    });
  }
  function applyView() {
    if (!gRoot) return;
    rescale();
    gRoot.setAttribute("transform",
      "translate(" + view.x.toFixed(2) + "," + view.y.toFixed(2) + ") scale(" + view.k.toFixed(3) + ")");
  }

  /* 窄屏是竖长画布，力导向收出来常是横着一条：纵向还有大片空着，点却挤在中间。
     这里只在纵向把点拉开（等比缩放不动，横竖比例不歪），最多拉到 1.7 倍。 */
  function fillBox() {
    if (!narrow()) return;
    var pool = nodes.filter(function (n) { return !n.hidden; });
    if (pool.length < 2) return;
    var y0 = Infinity, y1 = -Infinity, x0 = Infinity, x1 = -Infinity;
    pool.forEach(function (n) {
      y0 = Math.min(y0, n.y); y1 = Math.max(y1, n.y);
      x0 = Math.min(x0, n.x); x1 = Math.max(x1, n.x);
    });
    var cm = 18, cmy = 18;
    var bh = Math.max(1, y1 - y0), bw = Math.max(1, x1 - x0);
    var roomY = H - cmy * 2, roomX = W - cm * 2;
    var sy = Math.min(roomY / bh / (roomX / bw), 1.7);
    if (!(sy > 1.02)) return;
    var cy = (y0 + y1) / 2;
    pool.forEach(function (n) {
      n.y = Math.max(cmy, Math.min(H - cmy, cy + (n.y - cy) * sy));
    });
  }

  /* ---------- 绘制 ---------- */
  function draw() {
    svg.innerHTML = "";
    gRoot = el("g", {}, svg);
    gEdge = el("g", {}, gRoot);
    gNode = el("g", {}, gRoot);

    edges.forEach(function (e) {
      var hasCite = (e.types || []).indexOf("cite") >= 0;
      var str = e.strength || 40;
      var sem = (e.semantic && e.semantic[0]) || "";
      e.bw = 0.7 + str / 100 * 1.6;
      e.bop = 0.42 + str / 100 * 0.5;
      e.el = el("line", {
        "class": "ge" + (hasCite ? " cite" : ""),
        "stroke-width": e.bw.toFixed(2),
        "stroke-dasharray": hasCite ? "0" : "3 3",
        "opacity": e.bop.toFixed(2)
      }, gEdge);
      /* 有语义的边按六类分色，没标语义的仍是浅灰虚线的结构边 */
      if (sem && RELC[sem]) {
        e.el.style.stroke = RELC[sem];
        e.el.style.strokeDasharray = "0";
        e.el.setAttribute("data-rel", sem);
      }
    });

    nodes.forEach(function (n) {
      var r = 3.4 + (n.degree || 0) * 0.95;
      var g = el("g", { "class": "gn" }, gNode);
      n.elG = g;
      /* 中心那篇外套一个细环，一眼看出是「本篇」，不是普通邻居 */
      n.elHalo = el("circle", { r: (r * 2.1).toFixed(2) }, g);
      n.elHalo.style.fill = "none";
      n.elHalo.style.stroke = domainColor[n.domain] || "#888";
      n.elHalo.style.strokeWidth = "1.6";
      n.elHalo.style.opacity = 0;
      n.elC = el("circle", { r: r.toFixed(2) }, g);
      n.elC.style.fill = domainColor[n.domain] || "#888";
      n.elT = el("text", { "text-anchor": "middle" }, g);
      n.elT.textContent = short(n.title);
      bindNode(n);
    });
    applyRel();
  }

  /* 按关系类型筛：选中一类只留这类语义边，其余收起，节点无关的压暗 */
  function applyRel() {
    var on = {};
    edges.forEach(function (e) {
      var sem = (e.semantic && e.semantic[0]) || "";
      var pass = relFilter === "all" || sem === relFilter;
      if (e.el) e.el.style.display = pass ? "" : "none";
      if (pass) { on[e.source] = 1; on[e.target] = 1; }
    });
    nodes.forEach(function (n) {
      if (n.elG) n.elG.style.opacity = (relFilter !== "all" && !on[n.id]) ? "0.26" : "";
    });
  }

  /* 标签默认挂在点下方；局部图里点分散在一圈上，上半圈的点改成挂在上方，
     连线只到点为止，就不会从字上穿过去 */
  function labelY(n) {
    var r0 = (n.elC && Number(n.elC.getAttribute("r"))) || 4;
    var c0 = (localMode && selId) ? byId[selId] : null;
    if (c0 && n.id !== c0.id && n.y < c0.y - 6) return n.y - r0 - 9 * nodeScale;
    return n.y + r0 + 16 * nodeScale;
  }

  function paint() {
    var chips = nodes.slice().sort(function (a, b) { return a.y - b.y; });
    chips.forEach(function (n) {
      n.ly = labelY(n);
    });
    chips.forEach(function (n, i) {
      var push = 0;
      for (var j = 0; j < i; j++) {
        var o = chips[j];
        var wsum = textHalf(n) + textHalf(o) + 8;
        if (Math.abs(n.x - o.x) < wsum && Math.abs(n.ly - o.ly) < 14 * nodeScale) {
          n.ly = o.ly + 14 * nodeScale;
          push++;
        }
      }
      /* 一直被往下推，说明这块地方密，改写到点的上方，免得推出画布 */
      if (push > 1) n.ly = n.y - Number(n.elC.getAttribute("r")) - 8 * nodeScale;
    });
    /* 标签去重：按屏上包围盒判，被压住就整条收起，
       点中或选中的那篇永远保留，密的地方也不至于叠成一团 */
    var placed = [];
    var order = chips.slice().sort(function (a, b) { return (b.degree || 0) - (a.degree || 0); });
    var focus0 = hoverId || selId;
    order.forEach(function (n) {
      var hw = (textHalf(n) + 3) * view.k, hh = 7.5 * nodeScale * view.k;
      var cxs = n.x * view.k + view.x, cys = n.ly * view.k + view.y;
      var kept = true;
      if (n.id !== selId && n.id !== focus0) {
        for (var q = 0; q < placed.length; q++) {
          var o = placed[q];
          if (Math.abs(cxs - o.x) < hw + o.hw && Math.abs(cys - o.y) < hh + o.hh) { kept = false; break; }
        }
      }
      if (kept) placed.push({ x: cxs, y: cys, hw: hw, hh: hh });
      n.elT.style.display = kept ? "" : "none";
    });
    nodes.forEach(function (n) {
      n.elG.setAttribute("transform", "translate(" + n.x.toFixed(2) + "," + n.y.toFixed(2) + ")");
      n.elT.setAttribute("y", (n.ly - n.y).toFixed(1));
      var focus = hoverId || selId;
      var hot = focus === n.id;
      var near = focus ? isNear(focus, n.id) : false;
      n.elG.classList.toggle("sel", selId === n.id);
      n.elG.classList.toggle("dim", !!(focus && !hot && !near));
      if (n.elHalo) n.elHalo.style.opacity = (selId === n.id ? 0.5 : 0);
    });
    edges.forEach(function (e) {
      var a = byId[e.source], b = byId[e.target];
      if (!a || !b || !e.el) return;
      e.el.setAttribute("x1", a.x.toFixed(2)); e.el.setAttribute("y1", a.y.toFixed(2));
      e.el.setAttribute("x2", b.x.toFixed(2)); e.el.setAttribute("y2", b.y.toFixed(2));
      var focus = hoverId || selId;
      var on = focus && (e.source === focus || e.target === focus);
      e.el.classList.toggle("dim", !!(focus && !on));
    });
  }
  function isNear(a, b) {
    if (!a || !b || a === b) return false;
    for (var i = 0; i < edges.length; i++) {
      var e = edges[i];
      if ((e.source === a && e.target === b) || (e.source === b && e.target === a)) return true;
    }
    return false;
  }

  /* ---------- 交互 ---------- */
  function bindNode(n) {
    var g = n.elG;
    g.addEventListener("mouseenter", function (ev) {
      hoverId = n.id; paint();
      var L = linksOf(n.id);
      tip.innerHTML = "<b>" + esc(n.title) + "</b><br>" + esc(n.domain) + " · " + esc(n.chapter) +
        "<br>出 " + L.out.length + " · 入 " + L.in.length;
      tip.style.opacity = 1;
      moveTip(ev);
    });
    g.addEventListener("mousemove", moveTip);
    g.addEventListener("mouseleave", function () { hoverId = null; tip.style.opacity = 0; paint(); });
    g.addEventListener("click", function (ev) { ev.stopPropagation(); select(n.id); });
    g.addEventListener("dblclick", function (ev) {
      ev.stopPropagation();
      location.href = "index.html#/p/" + encodeURIComponent(n.id);
    });
    g.addEventListener("pointerdown", function (ev) {
      if (ev.button) return;
      ev.stopPropagation(); ev.preventDefault();
      var start = { x: ev.clientX, y: ev.clientY, nx: n.x, ny: n.y };
      n.fixed = true;
      try { g.setPointerCapture(ev.pointerId); } catch (e) {}
      function mv(e2) {
        n.x = start.nx + (e2.clientX - start.x) / view.k;
        n.y = start.ny + (e2.clientY - start.y) / view.k;
        n.dx = 0; n.dy = 0;
        layout(24, 0.7);
        paint();
      }
      function up() {
        n.fixed = false;
        g.removeEventListener("pointermove", mv);
        g.removeEventListener("pointerup", up);
        g.removeEventListener("pointercancel", up);
        layout(120);
        paint();
      }
      g.addEventListener("pointermove", mv);
      g.addEventListener("pointerup", up);
      g.addEventListener("pointercancel", up);
    });
  }
  function moveTip(ev) {
    tip.style.left = Math.min(ev.clientX + 14, window.innerWidth - 268) + "px";
    tip.style.top = (ev.clientY + 16) + "px";
  }

  function linksOf(id) {
    var out = [], inn = [], mutual = [];
    edges.forEach(function (e) {
      var f = e.cite_from, t = e.cite_to;
      if (!f || !t) return;
      var fromMe = f.indexOf(id) >= 0, toMe = t.indexOf(id) >= 0;
      if (!fromMe && !toMe) return;
      var pool = fromMe ? t : f;
      var other = pool.filter(function (x) { return x !== id; })[0];
      if (!other || !byId[other]) return;
      if (fromMe && toMe) mutual.push({ id: other, strength: e.strength });
      else if (fromMe) out.push({ id: other, strength: e.strength });
      else inn.push({ id: other, strength: e.strength });
    });
    return { out: out, in: inn, mutual: mutual };
  }

  /* 局部子图的手工摆位：按引用方向分方位。
     右半是本篇引了谁，左半是谁引了本篇，互引的放上边，其余放底下。
     局部不跑力导向，摆好就直接取景，形状稳定，也容易读。 */
  function mutualFirst(m) { return m.map(function (x) { return x.id; }); }

  function seedLocal(id) {
    var c = byId[id];
    if (!c) return;
    var cx = W / 2, cy = H / 2;
    /* 环形的长宽比跟着画布走：宽屏拉横，手机这种接近方的画布就摆成圆的 */
    var rad = Math.min(W * 0.40, H * 0.70);
    var rx = rad;
    var ry = rad / Math.max(0.80, Math.min(2.25, (W / H) * 1.10));
    c.x = cx; c.y = cy; c.vx = 0; c.vy = 0; c.fixed = false;
    var seen = {};
    seen[id] = 1;
    var L = linksOf(id);

    function place(list, a0, a1) {
      list = list.filter(function (x) { return byId[x] && !seen[x]; });
      var span = a1 - a0;
      list.forEach(function (x, i) {
        seen[x] = 1;
        /* 跨度大于三百度就是整圈，按点数等分，首尾不会叠在同一个角上 */
        var deg = span > 300
          ? a0 + span * i / list.length
          : (list.length === 1 ? (a0 + a1) / 2 : a0 + span * i / (list.length - 1));
        var a = deg * Math.PI / 180;
        var n = byId[x];
        n.x = cx + Math.cos(a) * rx;
        n.y = cy + Math.sin(a) * ry;
        n.vx = 0; n.vy = 0; n.fixed = false;
      });
    }
    var outs = L.out.map(function (x) { return x.id; });
    var ins = L.in.map(function (x) { return x.id; });
    if (outs.length >= 2 && ins.length >= 2) {
      /* 两边都够多时才分左右：右边是本篇引了谁，左边是谁引了本篇 */
      place(outs, -74, 74);
      place(ins, 106, 254);
    } else {
      /* 只有一边、或者一边只有一个，分左右会排成一条横线，索性绕成一圈 */
      place(outs.concat(ins).concat(mutualFirst(L.mutual)), -62, 268);
    }
    /* 剩下只有标签或同章关系的邻居，一并挂到圈上 */
    var rest = nodes.filter(function (n) { return !n.hidden && !seen[n.id]; })
      .map(function (n) { return n.id; });
    place(rest, -62, 268);
  }

  /* 局部视角：只留选中篇和它一跳的邻居。
     隐藏节点不参与布局，也不进取景框，所以子图会自己铺满画布。 */
  function applyLocal(relayout) {
    var keep = null;
    if (localMode && selId) {
      keep = {};
      keep[selId] = 1;
      edges.forEach(function (e) {
        if (e.source === selId) keep[e.target] = 1;
        if (e.target === selId) keep[e.source] = 1;
      });
    }
    nodes.forEach(function (n) {
      n.hidden = !!(keep && !keep[n.id]);
      if (n.elG) n.elG.style.display = n.hidden ? "none" : "";
    });
    edges.forEach(function (e) {
      e.hidden = !!(keep && (!keep[e.source] || !keep[e.target]));
      if (e.el) {
        e.el.style.display = e.hidden ? "none" : "";
        /* 局部只剩几步，线细就看不清走向；放大后线条跟着实一点 */
        e.el.style.strokeWidth = localMode && e.bw ? (e.bw * 1.45).toFixed(2) + "px" : "";
        e.el.style.opacity = localMode && e.bop ? Math.min(1, e.bop + 0.14).toFixed(2) : "";
      }
    });
    if (relayout !== false) {
      if (keep) {
        seedLocal(selId);
      } else {
        seedPosition();
        layout(420);
        relax(narrow() ? 74 : 92, 90);
        fillBox();
      }
      fitView();
      paint();
    }
  }

  function select(id) {
    selId = id;
    hoverId = null;
    hint.classList.add("off");
    paint();
    renderPanel(id);
    if (localMode) applyLocal();
  }

  function item(x, tag) {
    var o = byId[x.id];
    return '<button type="button" class="gf-link" data-go="' + esc(x.id) + '"><i></i><span>' +
      esc(o.title) + '</span><em>' + esc(tag || x.strength) + '</em></button>';
  }

  function renderPanel(id) {
    if (!id) {
      panel.innerHTML = '<div class="gf-ph">还没选点。点上面任意一个圆点，这里会列出它的双链：本篇引了谁，谁引了本篇。</div>';
      return;
    }
    var n = byId[id];
    if (!n) return;
    var L = linksOf(id);
    var hasDir = L.out.length + L.in.length + L.mutual.length > 0;

    panel.innerHTML =
      '<h2 class="gf-ptitle">' + esc(n.title) + '</h2>' +
      '<p class="gf-pmeta">' + esc(n.domain) + ' · ' + esc(n.chapter) + ' · ' + esc(n.updated || "未标日期") +
      ' · 连 ' + (n.degree || 0) + ' 条</p>' +
      ((n.tags || []).length ? '<div class="gf-ptags">' + n.tags.map(function (t) {
        return "<span>#" + esc(t) + "</span>";
      }).join("") + '</div>' : '') +
      '<a class="gf-popen" href="index.html#/p/' + encodeURIComponent(n.id) + '">打开正文 →</a>' +
      '<div class="gf-links">' +
        '<div class="gf-col' + (L.out.length ? '' : ' slim') + '"><h4>本篇引了<b>' + L.out.length + '</b></h4>' +
          (L.out.length ? L.out.map(function (x) { return item(x); }).join("")
            : '<div class="gf-none">正文里没链到别的篇</div>') + '</div>' +
        '<div class="gf-col' + (L.in.length ? '' : ' slim') + '"><h4>引了本篇<b>' + L.in.length + '</b></h4>' +
          (L.in.length ? L.in.map(function (x) { return item(x); }).join("")
            : '<div class="gf-none">还没有别的篇链过来</div>') + '</div>' +
      '</div>' +
      (L.mutual.length ? '<div class="gf-col" style="margin-top:13px"><h4>互引<b>' + L.mutual.length + '</b></h4>' +
        L.mutual.map(function (x) { return item(x, "互引"); }).join("") + '</div>' : '') +
      (hasDir ? '' : '<p class="gf-none" style="margin-top:10px">索引里这篇还没有引用方向，等重建完再看。</p>');

    Array.prototype.forEach.call(panel.querySelectorAll("[data-go]"), function (b) {
      b.addEventListener("click", function () { select(b.getAttribute("data-go")); });
    });
  }

  function drawShelf(doms) {
    var total = 0;
    doms.forEach(function (d) { (d.chapters || []).forEach(function (c) { total += (c.docs || []).length; }); });
    allsum.textContent = "全部篇目（" + total + "）";
    shelf.innerHTML = doms.map(function (d) {
      var chapters = (d.chapters || []).map(function (c) {
        var docs = (c.docs || []).map(function (x) {
          return '<a href="index.html#/p/' + encodeURIComponent(x.path) + '">' + esc(x.title) +
            '<span>' + esc(x.updated || "未标日期") + '</span></a>';
        }).join("");
        return '<div class="cn">' + esc(c.name) + '</div>' +
          (docs || '<div class="gf-none" style="padding:2px 5px 6px">待写</div>');
      }).join("");
      return '<div class="col"><div class="ch"><i style="background:' + d.color + '"></i>' + esc(d.name) +
        '<em>' + (d.chapters || []).length + ' 章</em></div>' + chapters + '</div>';
    }).join("");
    legend.innerHTML = doms.map(function (d) {
      return '<span><i style="background:' + d.color + '"></i>' + esc(d.name) + '</span>';
    }).join("");
    legend.innerHTML += '<span class="relsep">关系</span>' + Object.keys(RELC).map(function (k) {
      return '<span><i style="border-top-color:' + RELC[k] + '"></i>' + k + '</span>';
    }).join("") + '<span><i style="border-top-color:#c8c2b8"></i>结构</span>';
  }

  function bindStage() {
    var relsel = document.getElementById("relsel");
    if (relsel) {
      relsel.addEventListener("change", function () {
        relFilter = relsel.value || "all";
        applyRel();
      });
    }
    var drag = null, movedFar = false;
    svg.addEventListener("pointerdown", function (ev) {
      if (ev.target.closest && ev.target.closest(".gn")) return;
      drag = { x: ev.clientX, y: ev.clientY, vx: view.x, vy: view.y };
      movedFar = false;
      stage.classList.add("dragging");
      try { svg.setPointerCapture(ev.pointerId); } catch (e) {}
    });
    svg.addEventListener("pointermove", function (ev) {
      if (!drag) return;
      if (Math.abs(ev.clientX - drag.x) + Math.abs(ev.clientY - drag.y) > 4) movedFar = true;
      view.x = drag.vx + (ev.clientX - drag.x);
      view.y = drag.vy + (ev.clientY - drag.y);
      applyView();
    });
    function stop() { drag = null; stage.classList.remove("dragging"); }
    svg.addEventListener("pointerup", stop);
    svg.addEventListener("pointercancel", stop);
    svg.addEventListener("click", function () {
      if (movedFar) { movedFar = false; return; }
      selId = null;
      if (localMode) {
        localMode = false;
        var lb = document.querySelector('.gf-tools [data-act="local"]');
        if (lb) lb.classList.remove("on");
        applyLocal();
      }
      paint(); renderPanel(null);
    });

    svg.addEventListener("wheel", function (ev) {
      ev.preventDefault();
      var rect = svg.getBoundingClientRect();
      var mx = ev.clientX - rect.left, my = ev.clientY - rect.top;
      var k2 = Math.max(0.35, Math.min(3.2, view.k * (ev.deltaY < 0 ? 1.12 : 1 / 1.12)));
      view.x = mx - (mx - view.x) * (k2 / view.k);
      view.y = my - (my - view.y) * (k2 / view.k);
      view.k = k2;
      applyView();
    }, { passive: false });

    document.querySelector(".gf-tools").addEventListener("click", function (ev) {
      var b = ev.target.closest("button");
      if (!b) return;
      var act = b.getAttribute("data-act");
      if (act === "reset") {
        applyLocal();
      } else if (act === "local") {
        if (!selId) {
          hint.textContent = "先点一个点，再切局部";
          hint.classList.remove("off");
          return;
        }
        localMode = !localMode;
        b.classList.toggle("on", localMode);
        hint.textContent = localMode ? "只看这一篇和它的邻居" : "点一个点看看";
        applyLocal();
      } else if (act === "labels") {
        labelsOn = !labelsOn;
        stage.classList.toggle("hidelabels", !labelsOn);
        b.classList.toggle("on", labelsOn);
      } else if (act === "in" || act === "out") {
        var k2 = Math.max(0.35, Math.min(3.2, view.k * (act === "in" ? 1.2 : 1 / 1.2)));
        view.x = W / 2 - (W / 2 - view.x) * (k2 / view.k);
        view.y = H / 2 - (H / 2 - view.y) * (k2 / view.k);
        view.k = k2; applyView();
      }
    });

    var rto;
    window.addEventListener("resize", function () {
      clearTimeout(rto);
      rto = setTimeout(function () {
        /* 宽窄变了，篇名截几个字也要跟着变，不然手机上仍按桌面长度排 */
        nodes.forEach(function (n) { if (n.elT) n.elT.textContent = short(n.title); });
        measure(); fitView(); paint();
      }, 180);
    });
  }

  function measure() {
    W = stage.clientWidth || 900;
    H = stage.clientHeight || 520;
    svg.setAttribute("viewBox", "0 0 " + W + " " + H);
  }

  Promise.all([get("manifest.json"), get("graph.json")]).then(function (res) {
    var man = res[0] || {}, g = res[1] || { edges: [] };
    var doms = man.domains || [];
    doms.forEach(function (d, i) { d.color = COLORS[i % COLORS.length]; domainColor[d.name] = d.color; });

    nodes = (g.nodes || []).slice();
    nodes.forEach(function (n) { n.degree = n.degree || 0; byId[n.id] = n; });
    edges = (g.edges || []).filter(function (e) { return byId[e.source] && byId[e.target]; });

    measure();
    seedPosition();
    draw();
    layout(420);
    relax(narrow() ? 74 : 92, 90);
    fillBox();
    fitView();
    paint();

    drawShelf(doms);
    bindStage();
    hint.classList.remove("off");
    stage.classList.add("noanim");
    setTimeout(function () { stage.classList.remove("noanim"); }, 60);
  }).catch(function (e) {
    panel.innerHTML = '<div class="gf-ph">关系图读取失败：' + esc(e.message) +
      '。数据来自 manifest.json 与 graph.json，稍后刷新试试。</div>';
  });
})();
