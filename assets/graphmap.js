/* 关系图页：上半书架（领域 → 章 → 篇），下半弧线（跨篇关系）。
   数据来自 manifest.json 与 graph.json，前端不手写任何节点。 */
(function () {
  "use strict";
  var BASE = location.pathname.replace(/[^\/]*$/, "");
  var COLORS = ["#b4471f", "#2f5540", "#3b5f8a", "#8a6a2f", "#6d4c7d", "#2f6f6f"];
  var shelf = document.getElementById("gmshelf");
  var arcbox = document.getElementById("gmarc");
  var tip = document.getElementById("gmtip");

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c];
    });
  }
  function get(p) {
    return fetch(BASE + p, { cache: "force-cache" }).then(function (r) {
      if (!r.ok) throw new Error(p + " HTTP " + r.status);
      return r.json();
    });
  }
  function short(t) {
    var s = String(t || "").split("：")[0];
    return s.length > 10 ? s.slice(0, 10) + "…" : s;
  }

  /* 一、书架 */
  function drawShelf(domains) {
    shelf.style.setProperty("--cols", Math.min(Math.max(domains.length, 1), 6));
    shelf.innerHTML = domains.map(function (d) {
      var n = 0;
      (d.chapters || []).forEach(function (c) { n += (c.docs || []).length; });
      var body = (d.chapters || []).map(function (c) {
        if (!(c.docs || []).length) {
          return '<div class="gm-chap gmctodo"><div class="gm-chapname">' + esc(c.name) + '<em>待写</em></div></div>';
        }
        var docs = (c.docs || []).map(function (x) {
          return '<a class="gm-doc' + (x.status === "draft" ? " draft" : "") + '" href="index.html#/p/' +
            encodeURIComponent(x.path) + '">' + esc(x.title) + '<span>' + esc(x.updated || "未标日期") + '</span></a>';
        }).join("");
        return '<div class="gm-chap"><div class="gm-chapname">' + esc(c.name) + '</div>' + docs + '</div>';
      }).join("");
      return '<div class="gm-col"><div class="gm-colhead" style="--c:' + d.color + '"><i></i><b>' +
        esc(d.name) + '</b><em>' + (d.chapters || []).length + ' 章 · ' + n + ' 篇</em></div>' + body + '</div>';
    }).join("");
  }

  /* 二、弧线 */
  function drawArc(domains, g) {
    var seq = [], groups = [];
    domains.forEach(function (d) {
      var a = seq.length;
      (d.chapters || []).forEach(function (c) {
        (c.docs || []).forEach(function (x) { seq.push({ doc: x, domain: d }); });
      });
      if (seq.length > a) groups.push({ d: d, a: a, b: seq.length - 1 });
    });
    var n = seq.length;
    if (!n) return;

    var step = 72, gap = 34, padL = 96, padR = 44;
    var need = padL + (n - 1) * step + (groups.length - 1) * gap + padR;
    var avail = arcbox.clientWidth - 14;
    if (need < avail && n > 1) step += (avail - need) / (n - 1);

    var gidx = [];
    groups.forEach(function (gr, gi) { for (var k = gr.a; k <= gr.b; k++) gidx[k] = gi; });
    var x = [padL];
    for (var i = 1; i < n; i++) x.push(x[i - 1] + (gidx[i] !== gidx[i - 1] ? step + gap : step));

    var pos = {};
    seq.forEach(function (s, k) { pos[s.doc.path] = k; });

    var edges = (g.edges || []).filter(function (e) {
      return pos[e.source] != null && pos[e.target] != null && e.strength >= 40;
    });

    var maxH = 40;
    edges.forEach(function (e) {
      var d = Math.abs(x[pos[e.target]] - x[pos[e.source]]);
      maxH = Math.max(maxH, Math.min(240, 30 + d * 0.44));
    });
    var topPad = maxH + 26;
    var W = Math.ceil(x[n - 1] + padR);
    var H = topPad + 104;

    var arcs = edges.map(function (e) {
      var a = pos[e.source], b = pos[e.target];
      var wide = (e.types || []).indexOf("cite") >= 0;
      if (a > b) { var t = a; a = b; b = t; }
      var d = x[b] - x[a];
      var h = 2 * Math.min(240, 30 + d * 0.44);
      var mx = (x[a] + x[b]) / 2;
      return '<path class="gm-arc ' + (wide ? "cite" : "near") + '" data-s="' + pos[e.source] + '" data-t="' +
        pos[e.target] + '" d="M' + x[a].toFixed(1) + ',' + topPad + ' Q' + mx.toFixed(1) + ',' + (topPad - h).toFixed(1) +
        ' ' + x[b].toFixed(1) + ',' + topPad + '"/>';
    }).join("");

    var bands = groups.map(function (gr) {
      return '<rect class="gm-band" x="' + (x[gr.a] - 16).toFixed(1) + '" y="' + (topPad + 4) +
        '" width="' + (x[gr.b] - x[gr.a] + 32).toFixed(1) + '" height="3" rx="1.5" fill="' + gr.d.color + '"/>';
    }).join("");

    var degOf = {};
    edges.forEach(function (e) {
      degOf[e.source] = (degOf[e.source] || 0) + 1;
      degOf[e.target] = (degOf[e.target] || 0) + 1;
    });

    var nodes = seq.map(function (s, k) {
      var deg = degOf[s.doc.path] || 0;
      var r = deg >= 5 ? 5.8 : deg >= 4 ? 5 : 4.3;
      return '<g class="gm-node" data-i="' + k + '" data-p="' + esc(s.doc.path) + '">' +
        '<circle cx="' + x[k].toFixed(1) + '" cy="' + topPad + '" r="' + r + '" stroke="' + s.domain.color + '"/>' +
        '<text x="' + x[k].toFixed(1) + '" y="' + (topPad + 20) + '" text-anchor="end" transform="rotate(-40 ' +
        x[k].toFixed(1) + ' ' + (topPad + 20) + ')">' + esc(short(s.doc.title)) + '</text></g>';
    }).join("");

    arcbox.innerHTML = '<svg width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="文档关系弧线图">' +
      '<g>' + arcs + '</g>' +
      '<line class="gm-axis" x1="' + padL + '" y1="' + topPad + '" x2="' + (x[n - 1] + 18) + '" y2="' + topPad + '"/>' +
      bands + '<g>' + nodes + '</g></svg>';

    var arcEls = [].slice.call(arcbox.querySelectorAll(".gm-arc"));
    var nodeEls = [].slice.call(arcbox.querySelectorAll(".gm-node"));

    function highlight(i) {
      arcEls.forEach(function (a) {
        var on = (+a.getAttribute("data-s") === i || +a.getAttribute("data-t") === i);
        a.classList.toggle("hot", on);
        a.classList.toggle("dim", !on);
      });
      nodeEls.forEach(function (el, k) { el.classList.toggle("on", k === i); });
    }
    function clear() {
      arcEls.forEach(function (a) { a.classList.remove("hot", "dim"); });
      nodeEls.forEach(function (el) { el.classList.remove("on"); });
      tip.style.opacity = 0;
    }

    nodeEls.forEach(function (el, idx) {
      var i = idx;
      var s = seq[i];
      var n2 = degOf[s.doc.path] || 0;
      el.addEventListener("mouseenter", function () {
        highlight(i);
        tip.innerHTML = "<b>" + esc(s.doc.title) + "</b><br>" + esc(s.domain.name) + " · " + esc(s.doc.chapter || "") +
          "<br>连 " + n2 + " 篇 · " + esc(s.doc.updated || "");
        tip.style.opacity = 1;
      });
      el.addEventListener("mousemove", function (ev) {
        tip.style.left = Math.min(ev.clientX + 14, window.innerWidth - 300) + "px";
        tip.style.top = (ev.clientY + 16) + "px";
      });
      el.addEventListener("mouseleave", clear);
      el.addEventListener("click", function () {
        location.href = "index.html#/p/" + encodeURIComponent(s.doc.path);
      });
    });

    var f = new URLSearchParams(location.search).get("focus");
    if (f) {
      for (var q = 0; q < seq.length; q++) {
        if (seq[q].doc.path === f) { highlight(q); break; }
      }
    }
  }

  Promise.all([get("manifest.json"), get("graph.json")]).then(function (res) {
    var man = res[0] || {}, g = res[1] || { edges: [] };
    var domains = man.domains || [];
    domains.forEach(function (d, i) { d.color = COLORS[i % COLORS.length]; });
    drawShelf(domains);
    drawArc(domains, g);
  }).catch(function (e) {
    shelf.innerHTML = '<div class="empty">结构图读取失败：' + esc(e.message) + '</div>';
  });
})();
