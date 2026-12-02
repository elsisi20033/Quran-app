"""Build compact Mushaf data for the web app.

Usage: python3 tools/build_data.py <quran-qcf4 package dir> <quran-meta HafsLists js> <out dir>

Sources (both MIT-licensed data):
  - quran-qcf4 (page/line/word glyph layout of the Madinah 1441H Mushaf)
  - quran-meta (juz / hizb-quarter boundaries)
The QCF4 font files themselves are NOT copied; the app loads them from the npm CDN.
"""
import json, os, re, sys

src, metajs, out = sys.argv[1], sys.argv[2], sys.argv[3]
os.makedirs(os.path.join(out, 'pages'), exist_ok=True)

index = json.load(open(os.path.join(src, 'index.json'), encoding='utf-8'))
chapters = index['chapters']
offsets = [0]
for c in chapters:
    offsets.append(offsets[-1] + c['verses_count'])
TOTAL = offsets[-1]

def gid(key):
    s, a = key.split(':')
    return offsets[int(s) - 1] + int(a)

ayah_page = [0] * (TOTAL + 1)
ayah_weight = [0.0] * (TOTAL + 1)
ayah_words = [0] * (TOTAL + 1)

def fontnum(f):
    return int(f.rsplit('_', 1)[1]) if f.startswith('QCF4_Hafs_') else 0

for p in range(1, 605):
    d = json.load(open(os.path.join(src, 'pages', '%03d.json' % p), encoding='utf-8'))
    pf = fontnum(d['font'])
    lines = []
    for l in d['lines']:
        ws = l['words']
        if len(ws) == 1 and ws[0]['type'] == 'surah_header':
            lines.append({'n': l['line'], 'h': ws[0]['sura'], 'c': ws[0]['code']})
            continue
        if len(ws) == 1 and ws[0]['type'] == 'bismillah':
            lines.append({'n': l['line'], 'b': ws[0]['code'], 'f': fontnum(ws[0]['font'])})
            continue
        codes, ayahs, types = [], [], ''
        real = [w for w in ws if w['type'] in ('word', 'end')]
        for w in ws:
            assert fontnum(w['font']) == pf, (p, w)
            g = gid(w['verse_key'])
            codes.append(w['code'] - 0xF000)
            ayahs.append(g)
            types += {'word': 'w', 'end': 'e', 'quarter': 'q'}[w['type']]
            if w['type'] in ('word', 'end'):
                if not ayah_page[g]:
                    ayah_page[g] = p
                ayah_weight[g] += 1.0 / 15 / len(real)
            if w['type'] == 'word':
                ayah_words[g] += 1
        # delta-encode ayah ids for compactness
        base = ayahs[0]
        lines.append({'n': l['line'], 'a': base, 'd': [a - base for a in ayahs], 'c': codes, 't': types})
    with open(os.path.join(out, 'pages', '%d.json' % p), 'w', encoding='utf-8') as f:
        json.dump({'p': p, 'f': pf, 'l': lines}, f, ensure_ascii=False, separators=(',', ':'))

assert all(ayah_page[1:]), 'missing ayah page'

js = open(metajs, encoding='utf-8').read()
def lst(name):
    m = re.search(name + r':\s*\[([^\]]*)\]', js)
    return [int(x) for x in re.findall(r'-?\d+', m.group(1))]
juz = lst('JuzList')[1:]           # 31 entries: start gid of juz 1..30 + sentinel
quarters = lst('HizbQuarterList')[1:]  # 241 entries

meta = {
    'surahs': [{'n': c['name_arabic'], 'c': c['verses_count'], 'm': 1 if c['revelation_place'] == 'makkah' else 0} for c in chapters],
    'offsets': offsets,
    'ayahPage': ayah_page[1:],
    'ayahWeight': [round(w, 4) for w in ayah_weight[1:]],
    'ayahWords': ayah_words[1:],
    'juz': juz,
    'quarters': quarters,
}
with open(os.path.join(out, 'meta.json'), 'w', encoding='utf-8') as f:
    json.dump(meta, f, ensure_ascii=False, separators=(',', ':'))
print('ok', TOTAL, round(sum(ayah_weight), 2))
