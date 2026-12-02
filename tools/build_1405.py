"""Build the Madinah 1405H page data for the app.

Usage: python3 tools/build_1405.py <quran-madina-html package dir> <out dir>

Source: quran-madina-html (Tarek Eldeeb) assets/db/v2/Madina-1405H.json — 1405H line breaks
and per-word stretch features for the DigitalKhatt-based "QMH Old Madina" font.
Data and font are under the Waqf General Public License 2.0 / OFL 1.1 (see data/1405/LICENSE.md).
"""
import json, os, re, shutil, sys

pkg, out = sys.argv[1], sys.argv[2]
db = json.load(open(os.path.join(pkg, 'assets/db/v2/Madina-1405H.json'), encoding='utf-8'))
DATA = os.path.dirname(os.path.normpath(out))
meta = json.load(open(os.path.join(DATA, 'meta.json'), encoding='utf-8'))
offsets = meta['offsets']
os.makedirs(os.path.join(out, 'pages'), exist_ok=True)

LETTER = re.compile('[ء-يٱ-ۓۺ-ۼؠٮٯ]')
pages = {}  # page -> line no -> list of tokens
TOTAL = offsets[-1]
ayah_page = [0] * (TOTAL + 1)
ayah_words = [0] * (TOTAL + 1)

for si, sura in enumerate(db['suras']):
    s = si + 1
    for ai, aya in enumerate(sura['ayas']):
        p = aya['p']
        if ai >= 2:
            g = offsets[s - 1] + ai - 1
            kind = 'a'
        else:
            g = 0
            kind = None
        for part in aya['r']:
            toks = part['t'].split(' ') if part['t'] else []
            f = part.get('f') or []
            gg = part.get('g') or []
            line = pages.setdefault(p, {}).setdefault(part['l'], [])
            for j, tok in enumerate(toks):
                if tok == '':
                    continue
                feat = f[j] if j < len(f) else ''
                plain = gg[j] if j < len(gg) and gg[j] is not None else None
                if kind == 'a':
                    if '۝' in tok:
                        t = 'e'
                    elif LETTER.search(tok):
                        t = 'w'
                        ayah_words[g] += 1
                    else:
                        t = 'q'
                    if not ayah_page[g]:
                        ayah_page[g] = p
                else:
                    t = 'h' if ai == 0 or (s == 1 and ai == 1) else 'b'
                tk = [g, t, tok, feat or '']
                if plain is not None:
                    tk.append(plain)
                line.append(tk)

assert all(ayah_page[1:]), [i for i, v in enumerate(ayah_page) if not v][:5]

for p in range(1, 605):
    rows = db['lines'][p - 1]
    lines = []
    for n, row in enumerate(rows, start=1):
        toks = pages.get(p, {}).get(n, [])
        L = {'n': n, 'k': row['k'], 'w': row['w']}
        for key in ('z', 's', 'c', 'x'):
            if key in row:
                L[key] = row[key]
        L['t'] = toks
        lines.append(L)
    with open(os.path.join(out, 'pages', '%d.json' % p), 'w', encoding='utf-8') as fh:
        json.dump({'p': p, 'l': lines}, fh, ensure_ascii=False, separators=(',', ':'))

with open(os.path.join(out, 'meta.json'), 'w', encoding='utf-8') as fh:
    json.dump({'ayahPage': ayah_page[1:], 'ayahWords': ayah_words[1:]}, fh, separators=(',', ':'))

FONTS = os.path.join(os.path.dirname(DATA) or '.', 'fonts')
os.makedirs(FONTS, exist_ok=True)
shutil.copy(os.path.join(pkg, 'assets/db/v2/oldmadina-qmh.woff2'), os.path.join(FONTS, 'oldmadina-qmh.woff2'))
print('ok', sum(ayah_words), 'pages', len(pages))
