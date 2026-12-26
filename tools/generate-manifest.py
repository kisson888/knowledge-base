#!/usr/bin/env python3
"""扫描 kb/ 生成 manifest.json：领域 / 章节 / 文档 / 标签 / 归档。"""
import json
import os
import re
import sys
import time

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
KB = os.path.join(ROOT, "kb")
OUT = os.path.join(ROOT, "manifest.json")
SKIP = {".git", ".github", "assets", "tools", "node_modules"}


def front_matter(path):
    data = {}
    if not os.path.isfile(path):
        return data
    try:
        with open(path, encoding="utf-8") as f:
            text = f.read()
    except Exception:
        return data
    m = re.match(r"^---[ \t]*\n(.*?)\n---[ \t]*(\n|$)", text, re.S)
    if not m:
        return data
    for line in m.group(1).split("\n"):
        if ":" not in line or line.strip().startswith("#"):
            continue
        k, v = line.split(":", 1)
        k, v = k.strip(), v.strip()
        if v.startswith("[") and v.endswith("]"):
            v = [x.strip().strip("\"'") for x in v[1:-1].split(",") if x.strip()]
        else:
            v = v.strip("\"'")
        data[k] = v
    return data


def order_of(data):
    try:
        return float(data.get("order") or 9999)
    except (TypeError, ValueError):
        return 9999.0


def subdirs(path):
    out = []
    if not os.path.isdir(path):
        return out
    for name in sorted(os.listdir(path)):
        full = os.path.join(path, name)
        if os.path.isdir(full) and not name.startswith(".") and name not in SKIP:
            out.append(name)
    return out


def first_image(path, rel):
    """取正文第一张图，作为首页幻灯片的配图；取不到留空，前端自己画封面。"""
    try:
        with open(path, encoding="utf-8") as f:
            text = f.read()
    except Exception:
        return ""
    m = re.search(r"!\[[^\]]*\]\(([^)\s]+)", text)
    if not m:
        return ""
    u = m.group(1).strip()
    if u.startswith(("http://", "https://", "data:")):
        return ""
    if u.lstrip("/").startswith("assets/"):
        return u.lstrip("/")
    p = os.path.normpath(os.path.join(os.path.dirname(rel), u)).replace(os.sep, "/")
    return p if p.startswith("assets/") else ""


def doc_entry(folder, fn):
    fm = front_matter(os.path.join(folder, fn))
    rel = os.path.relpath(os.path.join(folder, fn), ROOT).replace(os.sep, "/")
    return {
        "title": fm.get("title") or fn[:-3],
        "path": rel,
        "file": fn,
        "status": fm.get("status") or "todo",
        "tags": fm.get("tags") or [],
        "updated": fm.get("updated") or "",
        "summary": fm.get("summary") or "",
        "order": order_of(fm),
        "cover": first_image(os.path.join(folder, fn), rel),
    }


def md_files(folder):
    if not os.path.isdir(folder):
        return []
    return sorted(fn for fn in os.listdir(folder)
                  if fn.endswith(".md") and not fn.startswith("_")
                  and os.path.isfile(os.path.join(folder, fn)))


def build():
    if not os.path.isdir(KB):
        print("kb/ 不存在，无法生成索引", file=sys.stderr)
        sys.exit(1)

    domains = []
    for dname in subdirs(KB):
        dpath = os.path.join(KB, dname)
        didx = front_matter(os.path.join(dpath, "_index.md"))
        chapters = []

        # 领域根目录下的文档，归入「总览」章（dir 为空）
        root_docs = [doc_entry(dpath, fn) for fn in md_files(dpath)]
        if root_docs:
            root_docs.sort(key=lambda x: (x["order"], x["title"]))
            chapters.append({"name": "总览", "dir": "", "order": 0, "docs": root_docs})

        for cname in subdirs(dpath):
            cpath = os.path.join(dpath, cname)
            cidx = front_matter(os.path.join(cpath, "_index.md"))
            docs = [doc_entry(cpath, fn) for fn in md_files(cpath)]
            docs.sort(key=lambda x: (x["order"], x["title"]))
            chapters.append({
                "name": cidx.get("title") or cname,
                "dir": cname,
                "order": order_of(cidx),
                "docs": docs,
            })
        chapters.sort(key=lambda x: (x["order"], x["name"]))
        domains.append({
            "name": didx.get("title") or dname,
            "dir": dname,
            "order": order_of(didx),
            "chapters": chapters,
        })
    domains.sort(key=lambda x: (x["order"], x["name"]))

    tags = {}
    months = {}
    stats = {"domains": len(domains), "chapters": 0, "docs": 0, "done": 0, "draft": 0, "todo": 0}
    for d in domains:
        stats["chapters"] += len(d["chapters"])
        for c in d["chapters"]:
            for doc in c["docs"]:
                stats["docs"] += 1
                st = doc["status"]
                if st in ("done", "draft", "todo"):
                    stats[st] += 1
                for t in doc["tags"]:
                    if isinstance(t, str) and t:
                        tags.setdefault(t, []).append(doc["path"])
                upd = doc["updated"]
                mo = upd[:7] if re.match(r"^\d{4}-\d{2}", upd or "") else "未标注"
                months.setdefault(mo, []).append(doc["path"])

    tag_list = [{"name": k, "count": len(v), "docs": v} for k, v in tags.items()]
    tag_list.sort(key=lambda x: (-x["count"], x["name"]))

    arch = [{"month": k, "count": len(v), "docs": v} for k, v in months.items()]
    real = sorted([m for m in arch if m["month"] != "未标注"], key=lambda x: x["month"], reverse=True)
    unknown = [m for m in arch if m["month"] == "未标注"]
    arch = real + unknown

    stats["tags"] = len(tag_list)
    stats["months"] = len(real)

    manifest = {
        "generated": time.strftime("%Y-%m-%d %H:%M"),
        "stats": stats,
        "domains": domains,
        "tags": tag_list,
        "archive": arch,
    }
    with open(OUT, "w", encoding="utf-8") as f:
        json.dump(manifest, f, ensure_ascii=False, indent=1)
        f.write("\n")

    print("领域 %d / 章节 %d / 文档 %d（已定稿 %d，草稿 %d，待写 %d）/ 标签 %d / 月 %d" % (
        stats["domains"], stats["chapters"], stats["docs"], stats["done"], stats["draft"], stats["todo"],
        stats["tags"], stats["months"]))
    print("已写入 %s" % os.path.relpath(OUT, ROOT))


if __name__ == "__main__":
    build()
