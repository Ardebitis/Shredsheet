"""Match pack/album rewards in data.js to tools/pack_tracklists.txt and report gaps."""
import json, re, subprocess, sys, unicodedata
src = open('data.js', encoding='utf-8').read()
DATA = json.loads(subprocess.run(['node', '-e', "global.window={};eval(require('fs').readFileSync('data.js','utf8').replace(/^const DATA/m,'global.DATA'));process.stdout.write(JSON.stringify(DATA))"], capture_output=True, text=True).stdout)
packs = {}
for line in open('tools/pack_tracklists.txt', encoding='utf-8'):
    line = line.strip()
    if not line or line.startswith('#'): continue
    name, songs = line.split(' :: ')
    packs[name] = [s.strip() for s in songs.split(' | ')]
def norm(s):
    s = re.sub('[\u2010-\u2015]', '-', s)
    s = unicodedata.normalize('NFKD', s).encode('ascii', 'ignore').decode().lower()
    s = s.replace('&', 'and')
    return re.sub(r'[^a-z0-9]+', ' ', s).strip()
ALIAS = {'Pearl Jam Ten Bonus Pack': 'Ten Bonus Pack', 'British Steel 30th Anniversary': 'Judas Priest British Steel 30th Anniversary', '2112': "Rush '2112'"}
idx = {norm(k): k for k in packs}
def key_for(reward):
    base = re.sub(r'\s*\((album|\d+-song pack|\d+-pack|\d+-song|2 singles)\)\s*$', '', reward).strip()
    base = base.split(' – ')[0].strip()
    base = ALIAS.get(base, base)
    return idx.get(norm(base)), base
def size_of(reward):
    m = re.search(r'\((\d+)-(?:song )?pack\)|\((\d+)-song pack\)', reward)
    return int(next(g for g in m.groups() if g)) if m else None
out, missing, bad = {}, [], []
for v in DATA['venues']:
    if v['type'] not in ('Pack', 'Album') or v['fame'] == 'Elite': continue
    r = v['reward']
    if r.startswith('"Down Under"'):
        out[r] = [{'t': 'Down Under', 'a': 'Men at Work'}, {'t': 'Overkill', 'a': 'Men at Work'}]; continue
    k, base = key_for(r)
    if not k: missing.append(r); continue
    n = size_of(r)
    if n and n != len(packs[k]): bad.append(f'{r}: wiki has {len(packs[k])}')
    songs = []
    for s in packs[k]:
        m = re.match(r'(.*?)\s*\[([^\]]+)\]$', s)
        t, a = (m.group(1), m.group(2)) if m and not m.group(2).startswith('Original') else (s, None)
        songs.append({'t': t, **({'a': a} if a else {})})
    out[r] = songs
print('matched', len(out), 'missing', len(missing), 'size mismatches', len(bad))
for x in missing: print('  MISSING', x)
for x in bad: print('  SIZE', x)
json.dump(out, open('tools/pack_songs.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=0)
