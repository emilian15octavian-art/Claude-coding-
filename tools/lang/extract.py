#!/usr/bin/env python3
"""All visitor text of the site as lang TAB id TAB text, with names masked, for LtCheck.java. Usage: extract.py <out-dir> [lang ...]"""
import glob, json, os, re, sys
out, want = sys.argv[1], sys.argv[2:]
os.makedirs(out, exist_ok=True)
LANGS = 'en ro fr it es de nl pl ru el ar'.split()  # LanguageTool has no hu, bg, sr
NAMES = r"Bleeding [Dd]ebts 316|Mr\. ?D\.I\.P\.|Mr\. ?D\.O\.M\.|D\.O\.M\.|D'8ONE|Rush The Flow|RUSH|InsurREXion \(MANIA\)|Gray Gatz Be|Killer Maze|cornucopium|The Debt Collectors|Debt Collectors|Hall of Founders|SoundCloud|YouTube|TikTok|Bandcamp|Instagram|Facebook|Threads|Patreon|Linktree|Spotify|Ko-fi|Stripe|Cloudflare|Turnstile|Web3Forms|Brevo|orthobros?|https?://\S+|\S+@\S+|\{\w+\}"
rows = {l: [] for l in LANGS}
def add(l, k, v):
    if l in rows and v and re.search(r'\w', v):
        v = re.sub(NAMES, 'Maria', v)
        v = re.sub(r'\[([^\]]+)\]\([^)]+\)', r'\1', re.sub(r'<[^>]+>|\*\*|^#+ ', '', v, flags=re.M))
        rows[l].append((k, v.replace('\t', ' ').replace('\n', '\\n')))
def walk(o, p):
    if isinstance(o, dict):
        for k, v in o.items(): yield from walk(v, f'{p}.{k}')
    elif isinstance(o, list):
        for i, v in enumerate(o): yield from walk(v, f'{p}.{i}')
    elif isinstance(o, str): yield p, o
R = 'src/content/'
for l in LANGS:
    for base in ('i18n', 'live-i18n'):
        for k, v in walk({k: v for k, v in json.load(open(f'{R}{base}/{l}.json')).items() if k != '_meta'}, base): add(l, k, v)
    for f in glob.glob(f'{R}pages/{l}/*.md') + glob.glob(f'{R}guides/{l}/*.md'):
        text = re.sub(r'(?s)<blockquote class="lyric".*?</blockquote>', '', re.sub(r'(?s)^---.*?\n---\n', '', open(f).read()))
        for i, para in enumerate(text.split('\n\n')): add(l, f'{os.path.basename(f)}#{i}', para)
for f in glob.glob(R + '**/*.json', recursive=True):
    if '/i18n/' in f or 'live-i18n' in f or '/examples/' in f: continue
    def loc(o, p):
        if isinstance(o, dict):
            if isinstance(o.get('en'), str):
                for l, v in o.items(): add(l, f'{os.path.basename(f)}{p}', v)
            else:
                for k, v in o.items(): loc(v, f'{p}.{k}')
        elif isinstance(o, list):
            for i, v in enumerate(o): loc(v, f'{p}.{i}')
    loc(json.load(open(f)), '')
for l in want or LANGS:
    with open(f'{out}/{l}.tsv', 'w') as h:
        for k, v in rows[l]: h.write(f'{l}\t{k}\t{v}\n')
    print(l, len(rows[l]), 'texts')
