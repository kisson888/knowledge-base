/* 子路径部署（如 /knowledge-base/）下，正文里的相对图路径 ../../../assets/…
   会解析到域名根而 404。这里在每次渲染后按站点根重算，只保留 assets/ 之后的部分。 */
(function () {
  "use strict";
  var BASE = location.pathname.replace(/[^\/]*$/, "");

  function fix() {
    var box = document.getElementById("view");
    if (!box) return;
    var imgs = box.querySelectorAll("img[src]");
    for (var i = 0; i < imgs.length; i++) {
      var s = imgs[i].getAttribute("src") || "";
      if (!s || /^(https?:|data:|\/)/.test(s)) continue;
      var k = s.lastIndexOf("assets/");
      if (k < 0) continue;
      var want = BASE + s.slice(k);
      if (imgs[i].getAttribute("src") !== want) imgs[i].src = want;
    }
  }

  function watch() {
    var box = document.getElementById("view");
    if (!box) { setTimeout(watch, 200); return; }
    if (window.MutationObserver) new MutationObserver(fix).observe(box, { childList: true, subtree: true });
    window.addEventListener("hashchange", function () { setTimeout(fix, 300); });
    fix();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", watch);
  else watch();
})();
