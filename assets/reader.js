/* 听读：用浏览器自带 speechSynthesis，无后端、零成本。
 * 逐段朗读（p / li / h2 / h3 / blockquote），当前段高亮并自动跟滚。
 * 从当前屏第一段开始，长句拆短，避开部分浏览器长文本截断。 */
(function () {
  "use strict";
  if (!("speechSynthesis" in window) || !("SpeechSynthesisUtterance" in window)) return;

  var synth = window.speechSynthesis;
  var RATES = [0.8, 1, 1.2, 1.5];
  var ri = 1;
  try {
    var saved = parseFloat(localStorage.getItem("kb-rate"));
    for (var k = 0; k < RATES.length; k++) if (RATES[k] === saved) ri = k;
  } catch (e) {}

  var box = null, playBtn = null, lbl = null, spBtn = null;
  var blocks = [], bi = 0, chunks = [], ci = 0;
  var state = "idle";
  var voice = null;

  function pickVoice() {
    var vs = synth.getVoices() || [], zh = [], i;
    for (i = 0; i < vs.length; i++) {
      var v = vs[i];
      if (/^zh/i.test(v.lang || "") || /中文|普通话|Chinese/i.test(v.name || "")) zh.push(v);
    }
    if (!zh.length) return null;
    var pref = ["Google 普通话", "Tingting", "Ting-Ting", "婷婷", "Meijia", "Yating", "Xiaoxiao", "Huihui", "Yaoyao"];
    for (var p = 0; p < pref.length; p++)
      for (var j = 0; j < zh.length; j++)
        if ((zh[j].name || "").indexOf(pref[p]) >= 0) return zh[j];
    return zh[0];
  }
  function syncVoice() { voice = pickVoice(); }
  if (synth.addEventListener) synth.addEventListener("voiceschanged", syncVoice);
  syncVoice();

  function split(text) {
    var parts = (text || "").replace(/\s+/g, " ").match(/[^。！？；!?;]+[。！？；!?;]?/g) || [text];
    var out = [], buf = "";
    for (var i = 0; i < parts.length; i++) {
      if ((buf + parts[i]).length > 120 && buf) { out.push(buf); buf = parts[i]; }
      else buf += parts[i];
    }
    if (buf.trim()) out.push(buf);
    return out;
  }

  function collect() {
    var md = document.querySelector("#art .md");
    if (!md) return false;
    blocks = Array.prototype.slice.call(md.querySelectorAll("p, li, h2, h3, blockquote, figcaption")).filter(function (el) {
      if (el.querySelector("p, li")) return false;
      return (el.textContent || "").trim().length > 1;
    });
    return blocks.length > 0;
  }

  function clearMarks() {
    var olds = document.querySelectorAll(".md .reading");
    for (var i = 0; i < olds.length; i++) olds[i].classList.remove("reading");
  }

  function mark(el) {
    clearMarks();
    if (!el) return;
    el.classList.add("reading");
    var r = el.getBoundingClientRect();
    if (r.top < 130 || r.bottom > window.innerHeight - 130) el.scrollIntoView({ block: "center" });
  }

  function startIdx() {
    for (var i = 0; i < blocks.length; i++) {
      if (blocks[i].getBoundingClientRect().bottom > 140) return i;
    }
    return 0;
  }

  function speakChunk() {
    if (state !== "playing") return;
    if (ci >= chunks.length) { speakBlock(bi + 1); return; }
    var u = new SpeechSynthesisUtterance(chunks[ci]);
    u.lang = "zh-CN";
    u.rate = RATES[ri];
    u.pitch = 1;
    if (voice) u.voice = voice;
    u.onend = function () {
      if (state !== "playing") return;
      ci++;
      speakChunk();
    };
    u.onerror = function (ev) {
      if (ev && (ev.error === "interrupted" || ev.error === "canceled")) return;
      stop();
    };
    synth.speak(u);
  }

  function speakBlock(i) {
    if (state !== "playing") return;
    if (i >= blocks.length) { stop(); return; }
    bi = i;
    mark(blocks[i]);
    var txt = (blocks[i].textContent || "").replace(/\s+/g, " ").trim();
    if (!txt) { speakBlock(i + 1); return; }
    chunks = split(txt);
    ci = 0;
    speakChunk();
  }

  function ui() {
    if (!box) return;
    box.classList.toggle("open", state !== "idle");
    playBtn.textContent = state === "playing" ? "❚❚" : "▶";
    playBtn.setAttribute("aria-label", state === "playing" ? "暂停" : "朗读");
    spBtn.style.display = state === "idle" ? "none" : "";
    spBtn.textContent = RATES[ri] + "×";
    lbl.textContent = state === "playing" ? "朗读中" : (state === "paused" ? "已暂停" : "听读这篇");
  }

  function play() {
    if (state === "paused") { synth.resume(); state = "playing"; ui(); return; }
    if (!collect()) return;
    if (!voice) { lbl.textContent = "此浏览器无中文语音"; return; }
    state = "playing";
    synth.cancel();
    ui();
    speakBlock(startIdx());
  }

  function pause() {
    if (state === "playing") { synth.pause(); state = "paused"; ui(); }
  }

  function stop() {
    state = "idle";
    synth.cancel();
    clearMarks();
    chunks = [];
    if (box) ui();
  }

  function build() {
    if (box || document.getElementById("kb-reader")) return;
    box = document.createElement("div");
    box.className = "reader";
    box.id = "kb-reader";
    box.innerHTML = '<div class="bar2">' +
      '<button class="play" type="button" aria-label="朗读">▶</button>' +
      '<span class="lbl">听读这篇</span>' +
      '<button class="sp" type="button">1×</button>' +
      '<button class="hide" type="button" aria-label="收起">×</button></div>';
    document.body.appendChild(box);
    playBtn = box.querySelector(".play");
    lbl = box.querySelector(".lbl");
    spBtn = box.querySelector(".sp");
    playBtn.addEventListener("click", function () { if (state === "playing") pause(); else play(); });
    lbl.addEventListener("click", function () { if (state === "playing") pause(); else play(); });
    spBtn.addEventListener("click", function () {
      ri = (ri + 1) % RATES.length;
      try { localStorage.setItem("kb-rate", String(RATES[ri])); } catch (e) {}
      if (state === "playing") { synth.cancel(); speakBlock(bi); }
      ui();
    });
    box.querySelector(".hide").addEventListener("click", function () {
      stop();
      if (box && box.parentNode) box.parentNode.removeChild(box);
      box = null;
    });
    ui();
  }

  function refresh() {
    if (!document.getElementById("art")) {
      if (box) { stop(); if (box.parentNode) box.parentNode.removeChild(box); box = null; }
      return;
    }
    if (!box) build();
  }

  window.addEventListener("hashchange", function () {
    stop();
    if (box && box.parentNode) box.parentNode.removeChild(box);
    box = null;
    setTimeout(refresh, 600);
  });

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", refresh);
  else refresh();
  setInterval(refresh, 1000);
})();
