/* 首页 v3.3（2026-12-27）：右下角标签块改成和左边两栏一样的行式列表；
   站里不再露出真实姓名。不动 home2.js / site-ui.js，渲染后再收一遍。 */
(function () {

  /* 落款里如果还带着姓名，换成站名 */
  function scrub() {
    var ebs = document.querySelectorAll(".nh-top .eyebrow");
    for (var i = 0; i < ebs.length; i++) {
      if (ebs[i].textContent.indexOf("杨晓兵") > -1) ebs[i].textContent = "半亩书阁 · 一层一层写下来";
    }
  }

  function run() {
    scrub();
    var col = document.querySelector(".nh-mini .nh-col:nth-child(3)");
    if (!col || col.getAttribute("data-tr")) return;
    var box = col.querySelector(".nh-tags");
    if (!box) return;
    var links = [].slice.call(box.querySelectorAll(".nh-tag")).slice(0, 5);
    if (!links.length) return;
    col.setAttribute("data-tr", "1");
    fetch("manifest.json", { cache: "no-cache" }).then(function (r) { return r.json(); }).then(function (m) {
      var cnt = {};
      (m.tags || []).forEach(function (t) { cnt[t.name] = t.count || 0; });
      box.outerHTML = links.map(function (a) {
        var n = a.textContent.trim();
        return '<a class="nh-row nh-tr" href="' + a.getAttribute("href") + '">' +
          '<span class="nh-rt">' + n + '</span><span class="nh-rm">' + (cnt[n] || 0) + ' 篇</span></a>';
      }).join("");
    }).catch(function () { col.removeAttribute("data-tr"); });
  }
  if (document.readyState !== "loading") run();
  document.addEventListener("DOMContentLoaded", run);
  var mo = new MutationObserver(run);
  mo.observe(document.body, { childList: true, subtree: true });
})();
