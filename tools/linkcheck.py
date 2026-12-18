#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""死链检查。分两层：

1) 内链层（默认跑）：扫 kb/**/*.md 与 index.html / graph.html 里的相对路径引用，
   检查目标文件是否真的在仓库里存在。站内用哈希路由，路径由 site.js 拼，
   所以只有对仓库文件系统校验才靠得住。
2) 外链层（--external）：对 http(s) 链接发 GET，看状态码。
   403 / 405 / 429 视为“活着但拒绍脚本”，不算死链，单独列出。

用法：
  python3 tools/linkcheck.py                 # 内链全量
  python3 tools/linkcheck.py --external      # 内链 + 外链全量
  python3 tools/linkcheck.py --external --only kb/时空与力   # 只查某个目录（含外链）
  python3 tools/linkcheck.py --md linkreport.md              # 另存报告

退出码：发现死内链 → 1；只有外链问题 → 2；全绿 → 0。5xx 与超时记「不稳定」，不当死链。
"""

from __future__ import annotations

import argparse
import re
import ssl
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

LINK_RE = re.compile(r"(!?)\[[^\]]*\]\(([^)\s]+)(?:\s+\"[^\"]*\")?\)")
HTML_ATTR_RE = re.compile(r'(?:src|href)="([^"]+)"')
CODE_FENCE_RE = re.compile(r"```.*?```", re.S)

SOFT_STATUS = {403, 405, 418, 429, 999}


def strip_fences(text: str) -> str:
    return CODE_FENCE_RE.sub("", text)


def is_external(t: str) -> bool:
    return t.startswith(("http://", "https://"))


def collect(root: Path, only: str | None):
    """返回 [(来源文件, 链接原文, 类型, 目标)]；类型 internal / external。"""
    out = []
    md_files = [p for p in sorted(root.glob("kb/**/*.md")) if p.name != "_template.md"]
    if only:
        md_files = [p for p in md_files if str(p.relative_to(root)).startswith(only)]
    for f in md_files:
        text = strip_fences(f.read_text(encoding="utf-8"))
        for m in LINK_RE.finditer(text):
            t = m.group(2).strip()
            if not t or t.startswith(("#", "mailto:")):
                continue
            out.append((f, t, "external" if is_external(t) else "internal", t))
    for html in (root / "index.html", root / "graph.html"):
        if not html.exists():
            continue
        text = html.read_text(encoding="utf-8")
        for m in HTML_ATTR_RE.finditer(text):
            t = m.group(1).strip()
            if not t or t.startswith(("#", "mailto:", "data:")):
                continue
            out.append((html, t, "external" if is_external(t) else "internal", t))
    return out


def check_internal(root: Path, items):
    dead, ok = [], 0
    for src, raw, _kind, _t in items:
        target = raw.split("#")[0].split("?")[0]
        if not target:
            continue
        base = root if src.suffix == ".html" else src.parent
        p = (base / target).resolve()
        # 站点根路径写法（/assets/...）按仓库根解析
        if raw.startswith("/"):
            p = (root / target.lstrip("/")).resolve()
        if p.exists():
            ok += 1
        else:
            dead.append((src, raw, p))
    return ok, dead


def fetch(url: str, timeout: float, _retry: bool = True):
    req = urllib.request.Request(
        url,
        headers={
            "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) "
            "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0 Safari/537.36",
            "Accept": "text/html,application/xhtml+xml,application/pdf,*/*",
            "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8",
        },
    )
    ctx = ssl.create_default_context()
    ctx.check_hostname = False
    ctx.verify_mode = ssl.CERT_NONE
    try:
        with urllib.request.urlopen(req, timeout=timeout, context=ctx) as r:
            r.read(2048)
            return r.status, ""
    except urllib.error.HTTPError as e:
        # 5xx 多为服务器瞬时忙，隔 3 秒再给一次；仍失败记「不稳定」，不当死链
        if e.code >= 500 and _retry:
            time.sleep(3)
            return fetch(url, timeout, False)
        return e.code, str(e.reason)
    except Exception as e:  # 网络层失败：慢站给一次加时重试
        if _retry:
            try:
                with urllib.request.urlopen(req, timeout=timeout * 2.5, context=ctx) as r:
                    r.read(2048)
                    return r.status, ""
            except urllib.error.HTTPError as e2:
                return e2.code, str(e2.reason)
            except Exception:
                return 0, type(e).__name__
        return 0, type(e).__name__


def check_external(items, timeout: float):
    seen = {}
    for _src, raw, kind, _t in items:
        if kind != "external":
            continue
        if raw in seen:
            continue
        seen[raw] = fetch(raw, timeout)
    return seen


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--root", default=".")
    ap.add_argument("--only", default=None, help="只查该前缀的 md，例如 kb/时空与力")
    ap.add_argument("--external", action="store_true")
    ap.add_argument("--timeout", type=float, default=15.0)
    ap.add_argument("--md", default=None, help="把报告写到这个文件")
    a = ap.parse_args()

    root = Path(a.root).resolve()
    items = collect(root, a.only)
    internal = [x for x in items if x[2] == "internal"]
    ok, dead = check_internal(root, internal)

    lines = ["# 死链检查", ""]
    lines.append(f"- 仓库：`{root}`")
    lines.append(f"- 扫描范围：{a.only or 'kb/** 全量 + index.html/graph.html'}")
    lines.append(f"- 内链：{len(internal)} 条，通过 {ok}，死链 {len(dead)}")
    if dead:
        lines += ["", "## 死内链", ""]
        for src, raw, p in dead:
            lines.append(f"- `{src.relative_to(root)}` → `{raw}`（解析到 `{p}` 不存在）")

    rc = 1 if dead else 0
    if a.external:
        ext = check_external(items, a.timeout)
        deadx = {u: s for u, s in ext.items() if isinstance(s, tuple) and 400 <= s[0] < 500 and s[0] not in SOFT_STATUS}
        flaky = {u: s for u, s in ext.items() if isinstance(s, tuple) and (s[0] == 0 or s[0] >= 500)}
        soft = {u: s for u, s in ext.items() if isinstance(s, tuple) and s[0] in SOFT_STATUS}
        lines += ["", f"- 外链：{len(ext)} 条，死链 {len(deadx)}，不稳定 {len(flaky)}，拒绍脚本 {len(soft)}"]
        if deadx:
            lines += ["", "## 死外链", ""]
            for u in sorted(deadx):
                lines.append(f"- {u} — HTTP {deadx[u][0]}")
        if flaky:
            lines += ["", "## 不稳定（超时或服务器 5xx，重试仍失败；不算死链，下次再验）", ""]
            for u in sorted(flaky):
                st = flaky[u]
                lines.append(f"- {u} — {'超时/网络失败: ' + st[1] if st[0] == 0 else 'HTTP ' + str(st[0])}")
        if soft:
            lines += ["", "## 拒绍脚本（浏览器能开，不算死链）", ""]
            for u in sorted(soft):
                lines.append(f"- {u} — HTTP {soft[u][0]}")
        if (deadx or flaky) and rc == 0:
            rc = 2

    text = "\n".join(lines) + "\n"
    print(text)
    if a.md:
        Path(a.md).write_text(text, encoding="utf-8")
    return rc


if __name__ == "__main__":
    sys.exit(main())
