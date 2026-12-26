/* 首页 v3.4（2026-12-27）：领域地图改成「领域星图」。
   八个领域当星点（点旁带名字与篇数），跨领域的双链当连线，线越粗咬合越紧。
   点星点、或点名字，都进那个领域。数据全从页面已有的八个入口和 graph.json 来。 */
(function () {
  "use strict";

  var BUSY = false;

  function num(s) {
    var m = String(s || "").match(/\d+/);
    return m ? +m[0] : 0;
  }

  function build() {
    var map = document.querySelector(".nh-map");
    if (BUSY || !map || map.getAttribute("data-star")) return;
    var grid = map.querySelector(".nh-dmgrid");
    if (!grid) return;
    var items = [].map.call(grid.querySelectorAll(".nh-dm"), function (a) {
      var dot = a.querySelector(".nh-di"), nm = a.querySelector(".nh-dn"), meta = a.querySelector(".nh-dmmeta");
      var st = meta && meta.querySelector("strong"), sp = meta && meta.querySelector("span");
      return {
        href: a.getAttribute("href") || "#",
        name: nm ? nm.textContent.trim() : "",
        n: st ? num(st.textContent) : 0,
        ch: sp ? num(sp.textContent) : 0,
        color: (dot && dot.style && dot.style.background) || "#8a7a5e"
      };
    });
    if (items.length < 3) return;
    map.setAttribute("data-star", "1");
    BUSY = true;

    fetch("graph.json", { cache: "no-cache" }).then(function (r) { return r.json(); }).then(function (g) {
      var dom = {};
      (g.nodes || []).forEach(function (n) { dom[n.id] = n.domain || ""; });
      var pair = {};
      (g.edges || []).forEach(function (e) {
        var a = dom[e.source], b = dom[e.target];
        if (!a || !b || a === b) return;
        var k = a < b ? a + "|" + b : b + "|" + a;
        pair[k] = (pair[k] || 0) + 1;
      });
      paint(map, grid, items, pair);
    }).catch(function () {
      paint(map, grid, items, {});
    }).then(function () { BUSY = false; });
  }

  function paint(map, grid, items, pair) {
    var W = 245, H = 214, cx = 122.5, cy = 106, rx = 84, ry = 72;
    var P = items.map(function (it, i) {
      var a = -Math.PI / 2 + i * (2 * Math.PI / items.length);
      return { x: cx + rx * Math.cos(a), y: cy + ry * Math.sin(a), a: a };
    });
    var at = {};
    items.forEach(function (it, i) { at[it.name] = i; });

    var max = 1;
    for (var k in pair) if (pair[k] > max) max = pair[k];

    var lines = "";
    for (var k in pair) {
      var s = k.split("|"), i = at[s[0]], j = at[s[1]];
      if (i == null || j == null || i > j) continue;
      var w = pair[k];
      lines += '<line x1="' + P[i].x.toFixed(1) + '" y1="' + P[i].y.toFixed(1) +
        '" x2="' + P[j].x.toFixed(1) + '" y2="' + P[j].y.toFixed(1) +
        '" stroke="#a08a6b" stroke-width="' + (0.9 + 1.7 * (w / max)).toFixed(2) +
        '" stroke-opacity="' + (0.16 + 0.44 * (w / max)).toFixed(2) + '"/>';
    }

    /* 名字先顺着圆心向外放；放不下就改放到点的上、下、左、右，再不行就往上挪一格。
       既不许压到别的名字，也不许压到自己的圆点。 */
    var dots = P.map(function (p, i) {
      var r = 4.2 + Math.min(items[i].n, 9) * 0.5;
      return { x0: p.x - r, x1: p.x + r, y0: p.y - r, y1: p.y + r };
    });
    var boxes = [];

    function hit(b, self) {
      var q;
      for (q = 0; q < boxes.length; q++) {
        var o = boxes[q];
        if (b.x0 < o.x1 && b.x1 > o.x0 && b.y0 < o.y1 && b.y1 > o.y0) return true;
      }
      for (q = 0; q < dots.length; q++) {
        var d = dots[q];
        if (b.x0 - 3 < d.x1 && b.x1 + 3 > d.x0 && b.y0 - 3 < d.y1 && b.y1 + 3 > d.y0) return true;
      }
      return false;
    }

    var nodes = items.map(function (it, i) {
      var p = P[i], r = 4.2 + Math.min(it.n, 9) * 0.5;
      var dx = Math.cos(p.a), dy = Math.sin(p.a);
      var w = it.name.length * 10.2 + 14, h = 13;
      var gap = r + 10;
      var tries = [
        [dx * gap, dy * gap],
        [0, -(gap + 2)],
        [0, gap + 2],
        [gap + 2, 0],
        [-(gap + 2), 0]
      ];
      var tx = p.x, ty = p.y, k, box, ok = false;
      for (k = 0; k < tries.length && !ok; k++) {
        tx = p.x + tries[k][0];
        ty = p.y + tries[k][1];
        tx = Math.max(w / 2 + 3, Math.min(W - w / 2 - 3, tx));
        box = { x0: tx - w / 2, x1: tx + w / 2, y0: ty - h / 2, y1: ty + h / 2 };
        if (!hit(box, i)) ok = true;
      }
      if (!ok) {
        for (k = 1; k <= 6 && !ok; k++) {
          ty = p.y - (gap + 2) - k * 13;
          tx = Math.max(w / 2 + 3, Math.min(W - w / 2 - 3, p.x));
          box = { x0: tx - w / 2, x1: tx + w / 2, y0: ty - h / 2, y1: ty + h / 2 };
          if (!hit(box, i)) ok = true;
        }
      }
      box.y0 = Math.max(3, box.y0);
      box.y1 = box.y0 + h;
      ty = box.y0 + h / 2;
      boxes.push(box);
      return '<a class="nh-node" href="' + it.href + '" data-i="' + i + '" aria-label="' +
        it.name + '，' + it.n + ' 篇">' +
        '<circle cx="' + p.x.toFixed(1) + '" cy="' + p.y.toFixed(1) + '" r="' + (r * 2).toFixed(1) +
        '" fill="' + it.color + '" fill-opacity="0.10"/>' +
        '<circle cx="' + p.x.toFixed(1) + '" cy="' + p.y.toFixed(1) + '" r="' + r.toFixed(1) +
        '" fill="' + it.color + '" fill-opacity="0.92"/>' +
        '<text class="nh-nl" x="' + tx.toFixed(1) + '" y="' + (ty + 3.5).toFixed(1) + '" text-anchor="middle">' +
        it.name + '<tspan class="nh-nn" dx="3">' + it.n + '</tspan></text></a>';
    }).join("");

    grid.outerHTML = '<div class="nh-star"><svg viewBox="0 0 ' + W + ' ' + H +
      '" role="img" aria-label="领域关系星图">' + lines + nodes + '</svg></div>';

    var h3 = map.querySelector("h3");
    if (h3) h3.textContent = "领域星图";
    var a2 = map.querySelector(".nh-maph a");
    if (a2) a2.textContent = "看大图 →";
    var foot = map.querySelector(".nh-mapf");
    if (foot) {
      foot.textContent = "八个领域，线越粗咬合越紧。点星点或名字，进这个领域。";
      var base = foot.textContent;
      var svg = map.querySelector(".nh-star svg");
      [].forEach.call(svg.querySelectorAll(".nh-node"), function (a) {
        var it = items[+a.getAttribute("data-i")];
        a.addEventListener("mouseenter", function () {
          foot.textContent = it.name + " · " + it.n + " 篇 · " + it.ch + " 章";
        });
        a.addEventListener("mouseleave", function () { foot.textContent = base; });
      });
    }
  }

  function run() {
    if (!document.getElementById("nhStage")) return;
    build();
  }

  if (document.readyState !== "loading") setTimeout(run, 0);
  else document.addEventListener("DOMContentLoaded", function () { setTimeout(run, 0); });
  var mo = new MutationObserver(function () { setTimeout(run, 0); });
  if (document.body) mo.observe(document.body, { childList: true, subtree: true });
})();
