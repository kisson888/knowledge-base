#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""扫描 kb/ 目录生成 manifest.json（知识库索引）。

用法：
    python3 tools/generate-manifest.py            # 写入 manifest.json
    python3 tools/generate-manifest.py --check     # 只打印统计，不写文件

不依赖第三方库。frontmatter 用最小解析，支持 title/domain/chapter/status/
tags/updated/summary/order 七个字段。
"""
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
KB = os.path.join(ROOT, 'kb')
OUT = os.path.join(ROOT, 'manifest.json')
SKIP_DIRS = {'.git', '.github', 'node_modules', '__pycache__', 'tools', 'assets'}


def strip_num(name):
    """01-房地产运营 -> 房地产运营"""
    return re.sub(r'^\d+[-_.\s]*', '', name).strip()


def parse_front(text):
    """解析 --- 之间的 key: value，返回 (meta, body)。"""
    if not text.startswith('---'):
        return {}, text
    end = text.find('\n---', 3)
    if end == -1:
        return {}, text
    head = text[3:end]
    body = text[end + 4:].lstrip('\n')
    meta = {}
    for line in head.splitlines():
        if ':' not in line:
            continue
        k, v = line.split(':', 1)
        k, v = k.strip(), v.strip()
        v = v.strip().strip('"').strip("'")
        if k == 'tags':
            v = v.strip('[]')
            v = [t.strip().strip('"').strip("'") for t in re.split(r'[,，]', v) if t.strip()]
        elif k == 'order':
            try:
                v = int(v)
            except ValueError:
                continue
        if v != '':
            meta[k] = v
    return meta, body


def first_h1(body):
    m = re.search(r'^#\s+(.+)$', body, re.M)
    return m.group(1).strip() if m else ''


def read_docs(path, only=None):
    docs = []
    names = [only] if only else sorted(os.listdir(path))
    for f in names:
        if not f.endswith('.md') or f.startswith(('_', '.')):
            continue
        fp = os.path.join(path, f)
        if os.path.isdir(fp):
            continue
        try:
            with open(fp, encoding='utf-8') as fh:
                text = fh.read()
        except OSError:
            continue
        meta, body = parse_front(text)
        rel = os.path.relpath(fp, ROOT).replace(os.sep, '/')
        title = meta.get('title') or first_h1(body) or f[:-3]
        docs.append({
            'title': title,
            'path': rel,
            'file': f,
            'status': meta.get('status', 'draft'),
            'tags': meta.get('tags', []),
            'updated': meta.get('updated', ''),
            'summary': meta.get('summary', ''),
            'order': meta.get('order', 999),
        })
    docs.sort(key=lambda x: (x['order'], x['title']))
    return docs


def collect():
    domains = []
    if not os.path.isdir(KB):
        return domains
    for d in sorted(os.listdir(KB)):
        dpath = os.path.join(KB, d)
        if not os.path.isdir(dpath) or d in SKIP_DIRS or d.startswith(('.', '_')):
            continue
        chapters = []
        for c in sorted(os.listdir(dpath)):
            cpath = os.path.join(dpath, c)
            if os.path.isdir(cpath) and not c.startswith(('.', '_')):
                docs = read_docs(cpath)
                if docs:
                    chapters.append({'name': strip_num(c), 'dir': c, 'docs': docs})
        root_docs = read_docs(dpath)
        if root_docs:
            chapters.insert(0, {'name': '概览', 'dir': '', 'docs': root_docs})
        if chapters:
            domains.append({'name': strip_num(d), 'dir': d, 'chapters': chapters})
    return domains


def main():
    domains = collect()
    all_docs = [d for dom in domains for ch in dom['chapters'] for d in ch['docs']]
    stats = {
        'domains': len(domains),
        'chapters': sum(len(x['chapters']) for x in domains),
        'docs': len(all_docs),
        'done': sum(1 for d in all_docs if d['status'] == 'done'),
        'draft': sum(1 for d in all_docs if d['status'] == 'draft'),
        'todo': sum(1 for d in all_docs if d['status'] == 'todo'),
    }
    import datetime
    manifest = {
        'generated': datetime.datetime.now().strftime('%Y-%m-%d %H:%M'),
        'stats': stats,
        'domains': domains,
    }
    payload = json.dumps(manifest, ensure_ascii=False, indent=2)
    if '--check' in sys.argv:
        print(json.dumps(stats, ensure_ascii=False))
        return
    with open(OUT, 'w', encoding='utf-8') as fh:
        fh.write(payload + '\n')
    print('manifest.json ok:', json.dumps(stats, ensure_ascii=False))


if __name__ == '__main__':
    main()
