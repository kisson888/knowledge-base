/* 深流 · 文档关系图
 * 数据来自 graph.json（tools/generate-graph.py 生成），前端只做布局与绘制。
 * 布局：按领域分列、列内按章与 order 排序，确定性布局，刷新不跳动。
 */
(function () {
  'use strict';

  var TYPE_COLOR = {
    series: '#b4471f',
    cite: '#4a7c59',
    tag: '#9a938a',
    term: '#c9a227',
    chapter: '#cfc8bd',
    domain: '#e2ded6'
  };
  var TYPE_NAME = {
    series: '同章相邻', cite: '明确引用', tag: '共享标签',
    term: '概念共现', chapter: '同章他篇', domain: '同领域跨章'
  };
  var DOMAIN_COLOR = ['#2f5540', '#8a4f2a', '#5d6a58', '#7b6a9a', '#a8574a', '#3f6f8a'];

  var cache = null;

  function load(cb) {
    if (cache) { cb(cache); return; }
    fetch('graph.json?t=' + Date.now())
      .then(function (r) { return r.json(); })
      .then(function (g) { cache = g; cb(g); })
      .catch(function () { cb(null); });
  }

  function domainColor(name, names) {
    var i = names.indexOf(name);
    return DOMAIN_COLOR[(i < 0 ? 0 : i) % DOMAIN_COLOR.length];
  }

  function layout(g, w, h) {
    // 按领域分列、列内按章与 order 排：结构清楚，标签不打架。
    var names = [];
    g.nodes.forEach(function (n) { if (names.indexOf(n.domain) < 0) names.push(n.domain); });
    var cols = {};
    names.forEach(function (d) { cols[d] = []; });
    g.nodes.forEach(function (n) { cols[n.domain].push(n); });

    var padX = 110, top = 80, bottom = h - 90;
    var colW = names.length > 1 ? (w - padX * 2) / (names.length - 1) : 0;
    var maxW = 0;
    g.edges.forEach(function (e) { maxW = Math.max(maxW, e.total); });

    names.forEach(function (d, ci) {
      var list = cols[d].sort(function (a, b) {
        if (a.chapter !== b.chapter) return a.chapter < b.chapter ? -1 : 1;
        return (a.order || 0) - (b.order || 0);
      });
      var x = names.length > 1 ? padX + ci * colW : w / 2;
      var step = list.length > 1 ? Math.min(150, (bottom - top) / (list.length - 1)) : 0;
      var startY = (top + bottom) / 2 - (step * (list.length - 1)) / 2;
      list.forEach(function (n, i) {
        n.x = x;
        n.y = list.length > 1 ? startY + i * step : h / 2;
      });
    });

    return { names: names, maxW: maxW, cols: cols };
  }

  function render(host, g, opts) {
    opts = opts || {};
    var w = 1040, h = 620;
    var box = layout(g, w, h);
    var names = box.names;
    var focus = opts.focus || null;

    var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 ' + w + ' ' + h);
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', '文档关系图');

    var defs = document.createElementNS('http://www.w3.org/2000/svg', 'defs');
    defs.innerHTML = '<marker id="ar" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">' +
      '<path d="M0,0 L10,5 L0,10 z" fill="#4a7c59"/></marker>';
    svg.appendChild(defs);

    var gE = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    var gN = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    svg.appendChild(gE); svg.appendChild(gN);

    var idx = {};
    g.nodes.forEach(function (n) { idx[n.id] = n; });

    g.edges.forEach(function (e) {
      var a = idx[e.source], b = idx[e.target];
      if (!a || !b) return;
      var line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      var type = e.types.indexOf('series') >= 0 ? 'series'
        : e.types.indexOf('cite') >= 0 ? 'cite'
        : e.types.indexOf('tag') >= 0 ? 'tag'
        : e.types.indexOf('term') >= 0 ? 'term' : 'chapter';
      var dx0 = b.x - a.x, dy0 = b.y - a.y;
      var len0 = Math.max(1, Math.sqrt(dx0 * dx0 + dy0 * dy0));
      var ra = 9 + Math.min(9, a.degree * 1.15) + (a.degree > 3 ? 2 : 0) + 3;
      var rb = 9 + Math.min(9, b.degree * 1.15) + (b.degree > 3 ? 2 : 0) + 7;
      line.setAttribute('x1', a.x + (dx0 / len0) * ra); line.setAttribute('y1', a.y + (dy0 / len0) * ra);
      line.setAttribute('x2', b.x - (dx0 / len0) * rb); line.setAttribute('y2', b.y - (dy0 / len0) * rb);
      line.setAttribute('stroke', TYPE_COLOR[type]);
      line.setAttribute('stroke-width', (1 + (e.strength / 100) * 3).toFixed(2));
      line.setAttribute('stroke-opacity', type === 'chapter' ? 0.5 : 0.75);
      if (e.types.indexOf('cite') >= 0) line.setAttribute('marker-end', 'url(#ar)');
      if (type === 'tag' || type === 'term') line.setAttribute('stroke-dasharray', '5 4');
      line.setAttribute('class', 'gedge');
      line.dataset.source = e.source; line.dataset.target = e.target;
      line.dataset.type = type;
      var title = document.createElementNS('http://www.w3.org/2000/svg', 'title');
      title.textContent = e.types.map(function (t) { return TYPE_NAME[t]; }).join(' + ') +
        '｜强度 ' + e.strength;
      line.appendChild(title);
      gE.appendChild(line);
    });

    var tip = document.querySelector('.gtip');

    g.nodes.forEach(function (n) {
      var grp = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      grp.setAttribute('class', 'gnode');
      grp.dataset.id = n.id;
      var r = 9 + Math.min(9, n.degree * 1.15) + (n.degree > 3 ? 2 : 0);
      var c = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      c.setAttribute('cx', n.x); c.setAttribute('cy', n.y); c.setAttribute('r', r);
      c.setAttribute('fill', domainColor(n.domain, names));
      c.setAttribute('fill-opacity', '0.9');
      c.setAttribute('stroke', '#fdfcf9'); c.setAttribute('stroke-width', '2');
      grp.appendChild(c);

      if (n.tags && n.tags.length) {
        var ring = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
        ring.setAttribute('cx', n.x); ring.setAttribute('cy', n.y); ring.setAttribute('r', r + 4);
        ring.setAttribute('fill', 'none');
        ring.setAttribute('stroke', domainColor(n.domain, names));
        ring.setAttribute('stroke-opacity', '0.28');
        ring.setAttribute('stroke-dasharray', '2 3');
        grp.appendChild(ring);
      }

      var lines = wrapTitle(n.title);
      var label = document.createElementNS('http://www.w3.org/2000/svg', 'text');
      label.setAttribute('x', n.x); label.setAttribute('y', n.y + r + 15);
      label.setAttribute('text-anchor', 'middle');
      lines.forEach(function (ln, li) {
        var ts = document.createElementNS('http://www.w3.org/2000/svg', 'tspan');
        ts.setAttribute('x', n.x);
        if (li) ts.setAttribute('dy', '14');
        ts.textContent = ln;
        label.appendChild(ts);
      });
      grp.appendChild(label);

      grp.addEventListener('mouseenter', function () {
        highlight(svg, n.id);
        if (tip) {
          tip.innerHTML = '<b>' + n.title + '</b><br>' + n.domain + ' · ' + (n.chapter || '总览') +
            '<br>连接 ' + n.degree + ' 篇';
          tip.style.opacity = '1';
        }
      });
      grp.addEventListener('mousemove', function (ev) {
        if (!tip) return;
        var rect = host.getBoundingClientRect();
        tip.style.left = (ev.clientX - rect.left + 14) + 'px';
        tip.style.top = (ev.clientY - rect.top + 12) + 'px';
      });
      grp.addEventListener('mouseleave', function () {
        reset(svg);
        if (tip) tip.style.opacity = '0';
      });
      grp.addEventListener('click', function () {
        location.href = 'index.html#/p/' + encodeURIComponent(n.id);
      });
      gN.appendChild(grp);
    });

    host.appendChild(svg);
    if (focus) { highlight(svg, focus); }
  }

  function wrapTitle(title) {
    var t = title;
    if (t.length <= 10) return [t];
    var cut = -1;
    var colon = t.indexOf('：');
    if (colon >= 4 && colon <= 14) return [t.slice(0, colon + 1), t.slice(colon + 1)];
    for (var i = 8; i <= 11 && i < t.length; i++) {
      if ('：·，、 '.indexOf(t.charAt(i - 1)) >= 0) { cut = i; break; }
    }
    if (cut < 0) cut = Math.min(10, t.length);
    if (t.length - cut < 4) cut = Math.max(4, t.length - 4);
    var a = t.slice(0, cut).replace(/[：·，、\s]+$/, '');
    var b = t.slice(cut).replace(/^[：·，、\s]+/, '');
    if (b.length > 12) b = b.slice(0, 11) + '…';
    return [a, b];
  }

  function eachEdge(svg, fn) {
    svg.querySelectorAll('.gedge').forEach(fn);
  }

  function highlight(svg, id) {
    var keep = {};
    keep[id] = 1;
    eachEdge(svg, function (l) {
      if (l.dataset.source === id || l.dataset.target === id) {
        keep[l.dataset.target] = 1; keep[l.dataset.source] = 1;
        l.classList.remove('gdim');
      } else {
        l.classList.add('gdim');
      }
    });
    svg.querySelectorAll('.gnode').forEach(function (n) {
      n.classList.toggle('gdim', !keep[n.dataset.id]);
    });
  }

  function reset(svg) {
    eachEdge(svg, function (l) { l.classList.remove('gdim'); });
    svg.querySelectorAll('.gnode').forEach(function (n) { n.classList.remove('gdim'); });
  }

  function related(g, path, n) {
    var out = [];
    g.edges.forEach(function (e) {
      var other = null, dir = '';
      if (e.source === path) { other = e.target; dir = 'out'; }
      else if (e.target === path) { other = e.source; dir = 'in'; }
      if (!other) return;
      out.push({ id: other, total: e.total, types: e.types, dir: dir });
    });
    out.sort(function (a, b) { return b.total - a.total; });
    return out.slice(0, n || 6);
  }

  window.KBGraph = { load: load, render: render, related: related, TYPE_NAME: TYPE_NAME, TYPE_COLOR: TYPE_COLOR };
})();
