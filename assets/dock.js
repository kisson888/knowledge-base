/* 手机端文章页右侧浮钮（2026-12-27）：左上的目录条只跟正文一起滚，阅读时随时要看目录，
   就按右侧这颗。点开出三项：目录 / 关系 / 回顶；目录另开底部抽屉，直接用页面的 toclink。 */
(function () {
  "use strict";

  var box = null, open = false;

  function hasDoc() { return !!document.querySelector(".docgrid"); }

  function ensure() {
    if (box) return box;
    box = document.createElement("div");
    box.id = "mdock";
    box.className = "mdock";
    box.innerHTML =
      '<div class="mdk-stack">' +
        '<button type="button" class="mdk" data-a="toc">目录</button>' +
        '<a class="mdk" href="graph.html">关系</a>' +
        '<button type="button" class="mdk" data-a="top">回顶</button>' +
      '</div>' +
      '<button type="button" class="mdk mdk-main" data-a="menu" aria-expanded="false" aria-controls="mdkSheet">≡</button>' +
      '<div class="mdk-veil" data-a="close"></div>' +
      '<div class="mdk-sheet" id="mdkSheet" aria-hidden="true">' +
        '<div class="mdk-sh"><span>本页目录</span><button type="button" class="mdk-hc" data-a="close">收起</button></div>' +
        '<div class="mdk-sb"></div>' +
      '</div>';
    document.body.appendChild(box);
    box.addEventListener("click", onClick);
    return box;
  }

  function fillSheet() {
    var sb = box.querySelector(".mdk-sb");
    if (!sb) return;
    var links = document.querySelectorAll(".toc .toclink");
    if (!links.length) {
      sb.innerHTML = '<p class="mdk-none">这页没有小节标题，往上滚就行。</p>';
      return;
    }
    var frag = document.createDocumentFragment();
    [].forEach.call(links, function (b) {
      var c = document.createElement("button");
      c.type = "button";
      c.className = "mdk-row toclink";
      c.setAttribute("data-id", b.getAttribute("data-id"));
      c.textContent = b.textContent;
      frag.appendChild(c);
    });
    sb.innerHTML = "";
    sb.appendChild(frag);
    sb.scrollTop = 0;
  }

  function setOpen(v) {
    open = v;
    box.classList.toggle("on", v);
    var m = box.querySelector(".mdk-main");
    if (m) m.setAttribute("aria-expanded", v ? "true" : "false");
  }

  function onClick(e) {
    var t = e.target.closest ? e.target.closest("[data-a]") : null;
    if (!t) {
      if (e.target.closest && e.target.closest(".mdk-row")) {
        box.classList.remove("sheet");
        var sh = box.querySelector(".mdk-sheet");
        if (sh) sh.setAttribute("aria-hidden", "true");
      }
      return;
    }
    var a = t.getAttribute("data-a");
    if (a === "menu") { setOpen(!open); return; }
    if (a === "toc") {
      fillSheet();
      setOpen(false);
      box.classList.add("sheet");
      var s1 = box.querySelector(".mdk-sheet");
      if (s1) s1.setAttribute("aria-hidden", "false");
      return;
    }
    if (a === "top") {
      setOpen(false);
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    if (a === "close") {
      box.classList.remove("sheet");
      setOpen(false);
      var s2 = box.querySelector(".mdk-sheet");
      if (s2) s2.setAttribute("aria-hidden", "true");
      return;
    }
  }

  function sync() {
    var d = hasDoc();
    document.body.classList.toggle("mdock-on", d);
    if (!d) { if (box) { box.classList.remove("sheet"); setOpen(false); } return; }
    ensure();
    /* 小节折叠过、目录按钮会换；抽屉每次打开重填，这里只补一次兜底 */
    var sh = box.querySelector(".mdk-sheet");
    if (sh && sh.getAttribute("aria-hidden") === "false") fillSheet();
  }

  function start() {
    sync();
    var view = document.getElementById("view");
    if (view) new MutationObserver(sync).observe(view, { childList: true, subtree: true });
    window.addEventListener("hashchange", function () { setTimeout(sync, 60); });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape" && box) { box.classList.remove("sheet"); setOpen(false); } });
  }

  if (document.readyState !== "loading") setTimeout(start, 120);
  else document.addEventListener("DOMContentLoaded", function () { setTimeout(start, 120); });
})();
