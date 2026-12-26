#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""扫描 kb/ 生成 graph.json（文档关系图）。

用法：
    python3 tools/generate-graph.py

连线规则（六类，权重见 WEIGHTS）：
    series  同章相邻篇目（阅读主线，无向）
    cite    正文里显式引用另一篇（.md 链接，有向）
    tag     共享标签（余弦相似度 × 系数）
    term    概念词共现（TF-IDF 余弦 × 系数）
    chapter 同章不同篇且不相邻
    domain  同领域不同章
节点属性全部来自 frontmatter 与 manifest.json，不手写。

cite 的方向存在边的 cite_from / cite_to 两个字段里：
    cite_from 里的篇，正文里链到了 cite_to 里的篇。
    两篇互相引用时两个字段都包含两篇，前端按“互引”处理。

rule v3：从「八、关联文档」每条链接后的词里取语义关系（semantic），
供前端按同源/因果/对照/递进/反例/换算六类分色；同时把 stage 写进节点。
"""
import datetime
import json
import math
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
KB = os.path.join(ROOT, 'kb')
MANIFEST = os.path.join(ROOT, 'manifest.json')
OUT = os.path.join(ROOT, 'graph.json')

WEIGHTS = {
    'series': 2.0,
    'cite': 3.0,
    'tag': 1.4,
    'term': 1.6,
    'chapter': 0.4,
    'domain': 0.2,
}
TERM_MIN = 0.10      # 概念相似度门槛
TAG_MIN = 0.20       # 标签相似度门槛
EDGE_CAP = 6.0       # 一对节点总强度上限

# 语义关系：写在「八、关联文档」每条链接后的词，决定边的语义类型与配色
REL_TYPES = ['同源', '因果', '对照', '递进', '反例', '换算']

# 概念词表：只收能跨篇复用的名词，不收形容词与泛词
CONCEPTS = [
    '菜系', '物产', '海拔', '气候', '坝子', '土壤', '猪种',
    '发酵', '腌腊', '火腿', '酸笋', '乳扇', '蘸水',
    '盐分', '水分', '亚硝酸盐', '乳酸', '菌', 'pH',
    '移民', '民族', '会馆', '非遗', '地理标志',
    '判据', '机制', '风味', '产区', '工艺', '标准',
    '产业', '供应链', '餐饮', '冷链',
]


def load_meta(path):
    text = open(path, encoding='utf-8').read()
    if not text.startswith('---'):
        return {}, text
    end = text.find('\n---', 3)
    if end == -1:
        return {}, text
    head, body = text[3:end], text[end + 4:]
    meta = {}
    for line in head.splitlines():
        if ':' not in line:
            continue
        k, v = line.split(':', 1)
        k, v = k.strip(), v.strip().strip('"').strip("'")
        if k == 'tags':
            v = [t.strip().strip('"').strip("'") for t in re.split(r'[,，]', v.strip('[]')) if t.strip()]
        elif k == 'order' and v.isdigit():
            v = int(v)
        if v != '':
            meta[k] = v
    return meta, body


def rel_targets(body, doc_path):
    """抽出正文里的站内 .md 引用，分成「关联文档」与「正文提及」两档。

    关联文档段的引用是作者明确指定的上下游，权重高；正文里的顺带一提权重低。
    关联文档段每条链接后写的语义词（同源/因果/对照/递进/反例/换算）一并取出，
    供 graph.json 的 semantic 字段与前端分色使用。
    """
    base = os.path.dirname(doc_path)
    parts = re.split(r'^##\s+(.+?)\s*$', body, flags=re.M)
    sections = {}
    for i in range(1, len(parts) - 1, 2):
        sections[parts[i].strip()] = parts[i + 1]
    out, sem = {}, {}
    for name, seg in sections.items():
        weight = 3.0 if name.startswith('八、') else 1.2
        is_rel = name.startswith('八、')
        for line in seg.splitlines():
            m = re.search(r'\]\(([^)\s]+\.md)\)', line)
            if not m:
                continue
            tgt = m.group(1)
            p = os.path.normpath(os.path.join(base, tgt)).replace(os.sep, '/')
            out[p] = max(out.get(p, 0), weight)
            if is_rel:
                for t in REL_TYPES:
                    if t in line:
                        sem.setdefault(p, t)
                        break
    return out, sem


def norm_order(v):
    """order 可能是数字也可能是字符串，统一成整数再排，避免 10 排到 2 前面。"""
    try:
        return int(str(v).strip())
    except ValueError:
        return 9999


def cosine(a, b):
    if not a or not b:
        return 0.0
    inter = set(a) & set(b)
    if not inter:
        return 0.0
    num = sum(a[k] * b[k] for k in inter)
    da = math.sqrt(sum(v * v for v in a.values()))
    db = math.sqrt(sum(v * v for v in b.values()))
    return num / (da * db) if da and db else 0.0


def main():
    manifest = json.load(open(MANIFEST, encoding='utf-8'))
    docs = []
    for d in manifest['domains']:
        for c in d['chapters']:
            for doc in c['docs']:
                docs.append({
                    'path': doc['path'],
                    'title': doc['title'],
                    'domain': d['name'],
                    'chapter': c['name'],
                    'order': doc.get('order', 9999),
                    'tags': doc.get('tags', []),
                    'updated': doc.get('updated', ''),
                })

    # 读正文：标签集合、概念词频、显式引用
    for doc in docs:
        meta, body = load_meta(os.path.join(ROOT, doc['path']))
        doc['tags'] = meta.get('tags', doc['tags']) or doc['tags']
        doc['order'] = meta.get('order', doc['order'])
        doc['stage'] = meta.get('stage', '')
        cnt = {t: body.count(t) for t in CONCEPTS}
        total = sum(cnt.values()) or 1
        doc['tf'] = {k: v / total for k, v in cnt.items() if v}
        doc['cites'], doc['sem'] = rel_targets(body, doc['path'])

    # TF-IDF
    n = len(docs)
    df = {}
    for doc in docs:
        for k in doc['tf']:
            df[k] = df.get(k, 0) + 1
    for doc in docs:
        doc['vec'] = {k: v * math.log(1 + n / df[k]) for k, v in doc['tf'].items()}

    by_path = {d['path']: d for d in docs}
    pair = {}
    # cite 的方向单独记一份：pair 的 key 是排序后的路径对，方向在这里保住
    cite_dir = {}

    def add(a, b, typ, w, sem=None):
        if a == b:
            return
        key = tuple(sorted([a, b]))
        item = pair.setdefault(key, {'types': {}, 'total': 0.0, 'sem': set()})
        item['types'][typ] = max(item['types'].get(typ, 0), round(w, 2))
        item['total'] = min(EDGE_CAP, item['total'] + w)
        if sem:
            item['sem'].add(sem)

    chapters = {}
    for doc in docs:
        chapters.setdefault((doc['domain'], doc['chapter']), []).append(doc)

    for key, group in chapters.items():
        group.sort(key=lambda x: (norm_order(x['order']), x['title']))
        for i, a in enumerate(group):
            for j, b in enumerate(group):
                if i == j:
                    continue
                if abs(i - j) == 1 and i < j:
                    add(a['path'], b['path'], 'series', WEIGHTS['series'])
                elif abs(i - j) > 1:
                    add(a['path'], b['path'], 'chapter', WEIGHTS['chapter'])

    for doc in docs:
        for tgt, w in doc['cites'].items():
            if tgt in by_path:
                add(doc['path'], tgt, 'cite', w, doc['sem'].get(tgt))
                d = cite_dir.setdefault(tuple(sorted([doc['path'], tgt])),
                                        {'from': set(), 'to': set()})
                d['from'].add(doc['path'])
                d['to'].add(tgt)

    for i, a in enumerate(docs):
        for b in docs[i + 1:]:
            if a['domain'] == b['domain'] and a['chapter'] != b['chapter']:
                add(a['path'], b['path'], 'domain', WEIGHTS['domain'])
            tag_cos = cosine({t: 1 for t in a['tags']}, {t: 1 for t in b['tags']})
            if tag_cos >= TAG_MIN:
                add(a['path'], b['path'], 'tag', WEIGHTS['tag'] * tag_cos)
            term_cos = cosine(a['vec'], b['vec'])
            if term_cos >= TERM_MIN:
                add(a['path'], b['path'], 'term', WEIGHTS['term'] * term_cos)

    # 剪枝：弱边不留；每个节点最多留 5 条，series 主线必留
    keep = []
    for (a, b), item in sorted(pair.items(), key=lambda kv: -kv[1]['total']):
        if item['total'] < 1.0:
            continue
        if 'series' in item['types'] or 'cite' in item['types']:
            keep.append((a, b, item))
            continue
        cnt_a = sum(1 for x in keep if a in x[:2])
        cnt_b = sum(1 for x in keep if b in x[:2])
        if cnt_a < 5 and cnt_b < 5:
            keep.append((a, b, item))

    edges = []
    deg = {d['path']: 0 for d in docs}
    for (a, b, item) in keep:
        strength = max(1, min(100, round(item['total'] / EDGE_CAP * 100)))
        e = {
            'source': a, 'target': b,
            'types': sorted(item['types'].keys()),
            'semantic': sorted(item['sem']),
            'total': round(item['total'], 2),
            'strength': strength,
        }
        d = cite_dir.get((a, b))
        if d:
            # 有向：cite_from 里的篇在正文里链到了 cite_to 里的篇
            e['cite_from'] = sorted(d['from'])
            e['cite_to'] = sorted(d['to'])
        edges.append(e)
        deg[a] += 1
        deg[b] += 1

    edges.sort(key=lambda e: -e['total'])
    nodes = [{
        'id': d['path'], 'title': d['title'], 'domain': d['domain'],
        'chapter': d['chapter'], 'order': d['order'], 'tags': d['tags'],
        'stage': d.get('stage', ''),
        'updated': d['updated'], 'degree': deg[d['path']],
    } for d in docs]

    graph = {
        'generated': datetime.datetime.now().strftime('%Y-%m-%d %H:%M'),
        'rule_version': 'v3',
        'weights': WEIGHTS,
        'nodes': nodes,
        'edges': edges,
    }
    json.dump(graph, open(OUT, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print('graph.json ok: %d nodes, %d edges' % (len(nodes), len(edges)))
    for e in edges[:8]:
        print('  %.2f %s <- %s' % (e['total'], e['types'], os.path.basename(e['source'])))
    return 0


if __name__ == '__main__':
    sys.exit(main())
