/* 深流 · 正文底部「关系链」块
 * 渲染完成后从 graph.json 找当前篇的邻居，按类型分组列出。
 * 只用 div / a，不引入 h2 与 li，避免污染页内目录与听读器。
 */
(function () {
  'use strict';

  if (!window.KBGraph) return;

  var lastPath = null;
  var timer = null;

  function currentPath() {
    var h = location.hash || '';
    if (h.indexOf('#/p/') !== 0) return null;
    return decodeURIComponent(h.slice(4));
  }

  function build(g, path) {
    var node = null;
    g.nodes.forEach(function (n) { if (n.id === path) node = n; });
    if (!node) return null;

    var series = [], cites = [], cited = [], weak = [];
    g.edges.forEach(function (e) {
      var other = e.source === path ? e.target : (e.target === path ? e.source : null);
      if (!other) return;
      var item = { id: other, types: e.types };
      if (e.types.indexOf('series') >= 0) series.push(item);
      if (e.types.indexOf('cite') >= 0) (e.source === path ? cites : cited).push(item);
      else if (e.types.indexOf('tag') >= 0 || e.types.indexOf('term') >= 0) weak.push(item);
    });

    var byId = {};
    g.nodes.forEach(function (n) { byId[n.id] = n; });
    function title(id) { return byId[id] ? byId[id].title : id; }
    function link(id) {
      return '<a href="#/p/' + encodeURIComponent(id) + '">' + title(id) + '</a>';
    }
    function typeLabel(types) {
      var out = [];
      ['series', 'cite', 'tag', 'term', 'chapter', 'domain'].forEach(function (t) {
        if (types.indexOf(t) >= 0 && KBGraph.TYPE_NAME[t]) out.push(KBGraph.TYPE_NAME[t]);
      });
      return out.join(' · ');
    }

    var html = '<div class="rt">关系链 · 这篇在网里的位置</div>';

    if (series.length) {
      html += '<div class="rrow"><span class="rk">同章相邻</span><span>' +
        series.map(function (s) { return link(s.id); }).join('<span class="rmeta">／</span>') +
        '</span></div>';
    }
    if (cites.length) {
      html += '<div class="rrow"><span class="rk">本篇引用</span><span>' +
        cites.map(function (s) {
          return link(s.id) + '<span class="rmeta">（' + typeLabel(s.types) + '）</span>';
        }).join('　') + '</span></div>';
    }
    if (cited.length) {
      html += '<div class="rrow"><span class="rk">被引用</span><span>' +
        cited.map(function (s) { return link(s.id); }).join('　') + '</span></div>';
    }
    if (weak.length) {
      html += '<div class="rrow"><span class="rk">概念相关</span><span>' +
        weak.map(function (s) {
          return link(s.id) + '<span class="rmeta">（' + typeLabel(s.types) + '）</span>';
        }).join('　') + '</span></div>';
    }
    html += '<a class="rgo" href="graph.html?focus=' + encodeURIComponent(path) + '">在关系图里看这篇 →</a>';
    return html;
  }

  function run() {
    var path = currentPath();
    var art = document.getElementById('art');
    if (!art || !path) return;
    if (path === lastPath && art.querySelector('.relblock')) return;
    lastPath = path;

    KBGraph.load(function (g) {
      if (!g) return;
      var html = build(g, path);
      if (!html) return;
      var old = art.querySelector('.relblock');
      if (old) old.remove();
      var box = document.createElement('div');
      box.className = 'relblock';
      box.innerHTML = html;
      art.appendChild(box);
    });
  }

  function schedule() {
    clearTimeout(timer);
    timer = setTimeout(run, 260);
  }

  document.addEventListener('DOMContentLoaded', function () {
    // 观察 #view 而非 #art：站点切换文章时可能整个重写 #view
    var view = document.getElementById('view') || document.body;
    new MutationObserver(schedule).observe(view, { childList: true, subtree: true });
    window.addEventListener('hashchange', function () { lastPath = null; schedule(); });
    schedule();
    setTimeout(schedule, 1200);
  });
})();
