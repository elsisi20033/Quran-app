"""Build data/similar.json: for each ayah, the ayahs that closely resemble it (المتشابهات).

Usage: python3 tools/build_similar.py [data dir]

Reads the word text of the 1405H page data (data/1405/pages), normalizes it (no diacritics,
one form of alef/ya/ta marbuta), and pairs ayahs that share word bigrams when either
  - their word sequences are at least 66% alike (difflib ratio), or
  - they share a run of 6+ words, or of 5+ words covering 60% of the shorter one.
Output: {"v": 1, "s": [[g, similar g, ...], ...]} with at most 8 matches per ayah, best first.
"""
import json, os, re, sys
from collections import defaultdict
from difflib import SequenceMatcher

DATA = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(__file__), '..', 'data')
MAX = 8
DIAC = re.compile('[ً-ٰٟۖ-ۭـࣰ-ࣿ]')


def norm(w):
    w = DIAC.sub('', w)
    w = re.sub('[ٱأإآ]', 'ا', w).replace('ى', 'ي').replace('ة', 'ه').replace('ؤ', 'و').replace('ئ', 'ي')
    return re.sub('[^ء-ي]', '', w)


words = defaultdict(list)
for p in range(1, 605):
    page = json.load(open(os.path.join(DATA, '1405', 'pages', f'{p}.json'), encoding='utf-8'))
    for line in page['l']:
        for tk in line.get('t', []):
            if tk[1] == 'w':
                words[tk[0]].append(norm(tk[2]))

index = defaultdict(set)
for g, ws in words.items():
    if len(ws) >= 3:
        for i in range(len(ws) - 1):
            index[(ws[i], ws[i + 1])].add(g)
shared = defaultdict(int)
for gs in index.values():
    if len(gs) > 400:  # too common to tell ayahs apart
        continue
    gs = sorted(gs)
    for i, a in enumerate(gs):
        for b in gs[i + 1:]:
            shared[(a, b)] += 1

sim = defaultdict(list)
for (a, b), n in shared.items():
    if n < 2:
        continue
    x, y = words[a], words[b]
    sm = SequenceMatcher(None, x, y, autojunk=False)
    r = sm.ratio()
    run = max(m.size for m in sm.get_matching_blocks())
    if r >= 0.66 or run >= 6 or (run >= 5 and run >= 0.6 * min(len(x), len(y))):
        score = r + run / 100
        sim[a].append((score, b))
        sim[b].append((score, a))

out = [[g] + [b for _, b in sorted(v, key=lambda t: (-t[0], t[1]))[:MAX]] for g, v in sorted(sim.items())]
with open(os.path.join(DATA, 'similar.json'), 'w', encoding='utf-8') as f:
    json.dump({'v': 1, 's': out}, f, separators=(',', ':'))
print(len(out), 'ayahs with similar ayahs')
