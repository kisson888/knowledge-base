#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""扫描 kb/ 目录生成 manifest.json（知识库索引）。

用法：
    python3 tools/generate-manifest.py            # 写入 manifest.json
    python3 tools/generate-manifest.py --check     # 只打印统计，不写文件

排序规则：领域和章节的顺序取各自 _index.md frontmatter 的 order 字段，
没有该字段时按目录名排。目录名带不带序号都能用（向后兼容）。
"""
import datetime
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
KB = os.path.join(ROOT, 'kb')
OUT = os.path.join(ROOT, 'manifest.json')
SKIP_DIRS = {'.git', '.github', 'node_modules', '__pycache__', 'tools', 'assets'}


def strip_num(name):
    """容错：若目录名仍带 01- 这类前缀，显示时去掉。"""
    return re.sub(r'^\d+[-_.\s]*', '', name).strip()


def parse_front(text):
    if not text.startswith('---'):
        return {}, text
    end = text.find('\n---', 3)
    if end == -1:
        return {}, text
    head, body = text[3:end], text[end + 4:].lstrip('\n')
    meta = {}
    for line in head.splitlines():
        if ':' not in line:
            continue
        k, v = line.split(':', 1)
        k, v = k.strip(), v.strip().strip('"').strip("'")
        if k == 'tags':
            v = [t.strip().strip('"').strip("'") for t in re.split(r'[,，]', v.strip('[]')) if t.strip()]
        elif k == 'order':
            try:
                v = int(v)
            except ValueError:
                continue
        if v != '':
            meta[k] = v
    return meta, body


def index_meta(path):
    """读 _index.md 的 frontmatter，取 order / title。"""
    idx = os.path.join(path, '_index.md')
    if not os.path.isfile(idx):
        return {}
    try:
        with open(idx, encoding='utf-8') as fh:
            meta, _ = parse_front(fh.read())
        return meta
    except OSError:
        return {}


def first_h1(body):
    m = re.search(r'^#\s+(.+)$', body, re.M)
    return m.group(1).strip() if m else ''


def read_docs(path):
    docs = []
    for f in sorted(os.listdir(path)):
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
        docs.append({
            'title': meta.get('title') or first_h1(body) or f[:-3],
            'path': os.path.relpath(fp, ROOT).replace(os.sep, '/'),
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
        ds = index_meta(dpath)
        chapters = []
        for c in sorted(os.listdir(dpath)):
            cpath = os.path.join(dpath, c)
            if not os.path.isdir(cpath) or c.startswith(('.', '_')):
                continue
            docs = read_docs(cpath)
            if not docs:
                continue
            cm = index_meta(cpath)
            chapters.append({
                'name': cm.get('title') or strip_num(c),
                'dir': c,
                'order': cm.get('order', 999),
                'docs': docs,
            })
        root_docs = read_docs(dpath)
        if root_docs:
            chapters.insert(0, {'name': '总览', 'dir': '', 'order': -1, 'docs': root_docs})
        if not chapters:
            continue
        chapters.sort(key=lambda x: (x['order'], x['name']))
        domains.append({
            'name': ds.get('title') or strip_num(d),
            'dir': d,
            'order': ds.get('order', 999),
            'chapters': chapters,
        })
    domains.sort(key=lambda x: (x['order'], x['name']))
    for dom in domains:
        dom.pop('order')
        for ch in dom['chapters']:
            ch.pop('order')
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
