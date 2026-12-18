/* 返回顶部：挂在页内目录栏里。桌面常显，手机收进目录条右端，避免和听读按钮挤在一起。 */
(function () {
  "use strict";

  function make() {
    var box = document.getElementById("tocwrap");
    if (!box) return;
    if (box.querySelector(".backtop")) return;
    var b = document.createElement("button");
    b.type = "button";
    b.className = "backtop";
    b.setAttribute("aria-label", "回到顶部");
    b.innerHTML = '<span aria-hidden="true">↑</span><em>回到顶部</em>';
    b.addEventListener("click", function () {
      var top = document.getElementById("art") || document.body;
      try {
        window.scrollTo({ top: 0, behavior: "smooth" });
      } catch (e) {
        window.scrollTo(0, 0);
      }
      if (top && top.focus) { top.setAttribute("tabindex", "-1"); }
    });
    box.appendChild(b);
    sync(b);
  }

  function sync(b) {
    if (!b) b = document.querySelector(".backtop");
    if (!b) return;
    b.classList.toggle("on", window.scrollY > 420);
  }

  window.addEventListener("scroll", function () { sync(); }, { passive: true });

  function watch() {
    make();
    var view = document.getElementById("view");
    if (view && window.MutationObserver) {
      var t = null;
      new MutationObserver(function () {
        if (t) clearTimeout(t);
        t = setTimeout(make, 120);
      }).observe(view, { childList: true, subtree: false });
    }
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", watch);
  else watch();
})();
