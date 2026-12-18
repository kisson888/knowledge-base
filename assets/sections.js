/* 标题折叠：每个 h2 变成一个开关，点标题收起或展开本节。
   收起时把整节从 DOM 摘掉（不是 display:none），听读器就不会念看不见的段落；
   摘掉的节点留在内存，展开时原样放回，页面不重排、状态不丢。 */
(function () {
  "use strict";

  var sections = [];

  function findSec(h) {
    for (var i = 0; i < sections.length; i++) if (sections[i].h === h) return sections[i];
    return null;
  }

  function toggle(sec) {
    sec.open = !sec.open;
    sec.h.setAttribute("aria-expanded", sec.open ? "true" : "false");
    if (sec.open) {
      if (!sec.body.parentNode && sec.marker.parentNode) {
        sec.marker.parentNode.insertBefore(sec.body, sec.marker.nextSibling);
      }
    } else if (sec.body.parentNode) {
      sec.body.parentNode.removeChild(sec.body);
    }
    saveState();
  }

  function expandId(id) {
    var h = document.getElementById(id);
    if (!h) return;
    var sec = findSec(h);
    if (sec && !sec.open) toggle(sec);
  }

  function saveState() {
    try {
      var arr = sections.map(function (s) { return s.open ? 1 : 0; });
      sessionStorage.setItem("sec:" + location.hash, JSON.stringify(arr));
    } catch (e) { }
  }

  function restore() {
    try {
      var st = JSON.parse(sessionStorage.getItem("sec:" + location.hash) || "[]");
      for (var i = 0; i < st.length && i < sections.length; i++) {
        if (st[i] === 0 && sections[i].open) toggle(sections[i]);
      }
    } catch (e) { }
  }

  function build() {
    var art = document.getElementById("art");
    if (!art || art.getAttribute("data-sec-ready")) return;
    var md = art.querySelector(".md") || art;
    var hs = Array.prototype.slice.call(md.querySelectorAll("h2"));
    if (!hs.length) return;
    art.setAttribute("data-sec-ready", "1");
    sections = [];

    for (var i = 0; i < hs.length; i++) {
      var h = hs[i];
      if (h.parentNode && h.parentNode.classList && h.parentNode.classList.contains("sec")) continue;
      var body = document.createElement("section");
      body.className = "sec";
      var n = h.nextSibling;
      while (n) {
        var next = n.nextSibling;
        if (n.nodeType === 1 && n.tagName === "H2") break;
        body.appendChild(n);
        n = next;
      }
      var marker = document.createComment("sec" + i);
      h.parentNode.insertBefore(body, h.nextSibling);
      h.parentNode.insertBefore(marker, body.nextSibling);

      h.classList.add("sec-h");
      h.setAttribute("role", "button");
      h.setAttribute("tabindex", "0");
      h.setAttribute("aria-expanded", "true");
      h.setAttribute("title", "点击收起或展开本节");

      var sec = { h: h, body: body, marker: marker, open: true };
      sections.push(sec);
      (function (s) {
        s.h.addEventListener("click", function (e) {
          /* 只认标题本身的点击，标题里的链接不拦 */
          if (e.target && e.target.closest && e.target.closest("a")) return;
          toggle(s);
        });
        s.h.addEventListener("keydown", function (e) {
          if (e.key === "Enter" || e.key === " " || e.key === "Spacebar") {
            e.preventDefault();
            toggle(s);
          }
        });
      })(sec);
    }
    restore();
  }

  /* 点页内目录先展开那一节，再交给站点的滚动逻辑 */
  document.addEventListener("click", function (e) {
    var t = e.target;
    var b = t && t.closest ? t.closest(".toclink") : null;
    if (!b) return;
    var id = b.getAttribute("data-id");
    if (id) expandId(id);
  }, true);

  function watch() {
    build();
    var view = document.getElementById("view");
    if (view && window.MutationObserver) {
      var timer = null;
      new MutationObserver(function () {
        if (timer) clearTimeout(timer);
        timer = setTimeout(build, 90);
      }).observe(view, { childList: true, subtree: false });
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", watch);
  } else {
    watch();
  }
})();
