import openpyxl, json, re, collections
wb=openpyxl.load_workbook('shredsheet.xlsx',data_only=True)
TIERS=['None','Van','Bus','Plane']
def rows(ws, start=2):
    for r in ws.iter_rows(min_row=start, values_only=True):
        if not r[0]: continue
        yield r
# Cities list
cities=collections.defaultdict(list)
for st,city,*_ in rows(wb['Cities']):
    if st and city: cities[st].append(city)
# Regions
regions={}
for r in wb['Regions'].iter_rows(min_row=10, values_only=True):
    if r[1]: regions[r[1]]={'state':r[0],'bus':r[2],'van':r[3]}
def load(name, world):
    out=[]
    for r in rows(wb[name]):
        name_,loc,fame,length,req,reward,era,rtype,cap,notes=r[:10]
        if fame not in TIERS: continue
        out.append(dict(name=name_,loc=loc,fame=fame,len=int(length) if length else None,req=req,reward=reward,era=era,type=rtype,cap=int(cap) if isinstance(cap,(int,float)) else cap,notes=notes or '',world=world))
    return out
us=load('Venues(US)',False); world=load('Venues(World)',True)
def group(vs, world):
    groups=[]; cur=None; prev=None
    for v in vs:
        t=TIERS.index(v['fame'])
        if cur is None or t<prev:
            cur=[]; groups.append(cur)
        cur.append(v); prev=t
    out=[]
    for g in groups:
        if world:
            c=collections.Counter(v['loc'] for v in g).most_common(1)[0][0]
            name=c; states=[]
        else:
            listed=[]
            for v in g:
                city,st=v['loc'].rsplit(', ',1)
                for lc in cities.get(st,[]):
                    if city==lc or city.endswith(' '+lc):
                        listed.append(f"{lc}, {st}")
            cnt=collections.Counter(listed)
            names=sorted(cnt, key=lambda k:-cnt[k])
            sts=sorted({n.rsplit(', ',1)[1] for n in names})
            if len(sts)>1 and set(sts)=={'NH','VT'}:
                name=' & '.join(names)
            else:
                name=names[0] if names else g[0]['loc']
        out.append((name,g))
    return out
CONT={'Canada':'North America','Mexico':'North America','USA':'North America','UK':'Europe','Germany':'Europe','Ireland':'Europe','France':'Europe','Netherlands':'Europe','Sweden':'Europe','Norway':'Europe','Finland':'Europe','Iceland':'Europe','Italy':'Europe','Spain':'Europe','Japan':'Asia','Australia':'Oceania','New Zealand':'Oceania','Brazil':'South America','Argentina':'South America'}
venues=[]; cityList=[]
for world_flag, vs in ((False,us),(True,world)):
    for name,g in group(vs, world_flag):
        st=None if world_flag else name.split(' & ')[0].rsplit(', ',1)[1]
        country=name.rsplit(', ',1)[1] if world_flag else 'USA'
        cid=re.sub(r'[^a-z0-9]+','-',name.lower()).strip('-')
        cityList.append(dict(id=cid,name=name,state=st,country=country,world=world_flag,continent=CONT.get(country,'North America'),
            van=regions.get(st,{}).get('van') if st else None, bus=regions.get(st,{}).get('bus') if st else None))
        for v in g:
            vst=None if world_flag else v['loc'].rsplit(', ',1)[1]
            v['city']=cid; v['state']=vst
            v['van']=regions.get(vst,{}).get('van') if vst else None
            v['bus']=regions.get(vst,{}).get('bus') if vst else None
            v['id']=re.sub(r'[^a-z0-9]+','-',(v['name']+' '+v['loc']).lower()).strip('-')
            venues.append(v)
# classes / challenges / tiers
classes=[]
for r in wb['Classes'].iter_rows(min_row=3, values_only=True):
    if not r[0] or not r[1]: break
    classes.append(dict(name=r[0],player=r[1],standin=r[2],notes=r[3] or ''))
challenges=[]
for r in wb['Challenges'].iter_rows(min_row=4, values_only=True):
    if not r[0] or not r[3]: break
    challenges.append(dict(name=r[0],type=r[1],unlock=r[2],req=r[3],reward=int(r[4]),limit=r[5]))
tiers=[]
for r in wb['Rules'].iter_rows(min_row=6,max_row=9, values_only=True):
    tiers.append(dict(name=r[0],venue=r[1],cap=r[2],len=(str(int(r[3])) if isinstance(r[3],float) else str(r[3])),reward=r[4],rate=int(r[5]),unlock=int(r[6])))
# Elite venues (app-only; not in the Shredsheet): each is its own city.
import os
elite_path=os.path.join(os.path.dirname(os.path.abspath(__file__)),'elite_venues.json')
if os.path.exists(elite_path):
    tiers.append(dict(name='Elite',venue='Stadiums and arenas around the world',cap='12,000+',len='7',reward='Cash and fans only',rate=300,unlock=30000))
    for e in json.load(open(elite_path,encoding='utf-8')):
        country=e['loc'].rsplit(', ',1)[1]
        cid=re.sub(r'[^a-z0-9]+','-',e['loc'].lower()).strip('-')
        cityList.append(dict(id=cid,name=e['loc'],state=None,country=country,world=True,continent=e['continent'],van=None,bus=None,elite=True))
        venues.append(dict(name=e['name'],loc=e['loc'],fame='Elite',len=7,req=e['req'],reward='No song: cash and fans only',era='Elite',type='Elite',
            cap=e['cap'],notes=e['notes'],world=True,city=cid,state=None,van=None,bus=None,
            id=re.sub(r'[^a-z0-9]+','-',(e['name']+' '+e['loc']).lower()).strip('-')))
# pack and album tracklists (tools/pack_songs.json, made by tools/match_packs.py)
songs_path=os.path.join(os.path.dirname(os.path.abspath(__file__)),'pack_songs.json')
if os.path.exists(songs_path):
    pack_songs=json.load(open(songs_path,encoding='utf-8'))
    for v in venues:
        if v['reward'] in pack_songs: v['songs']=pack_songs[v['reward']]
        elif v['type'] in ('Pack','Album') and v.get('fame')!='Elite': print('WARNING: no tracklist for',v['reward'],'- run tools/match_packs.py')
# on-disc setlists (tools/disc_tracklists.txt)
discs=[]
disc_path=os.path.join(os.path.dirname(os.path.abspath(__file__)),'disc_tracklists.txt')
if os.path.exists(disc_path):
    for line in open(disc_path,encoding='utf-8'):
        line=line.strip()
        if not line or (line.startswith('#') and not line.startswith('## ')): continue
        if line.startswith('## '):
            gid,name=[x.strip() for x in line[3:].split('|')]
            discs.append(dict(id=gid,name=name,songs=[])); continue
        f=[x.strip() for x in line.split(' || ')]
        s=dict(t=f[0],a=f[1],y=int(f[2]))
        if len(f)>3 and f[3]=='noexport': s['noExport']=True
        discs[-1]['songs'].append(s)
data=dict(discs=discs,tiers=tiers,cities=cityList,venues=venues,classes=classes,challenges=challenges)
open('data.js','w').write('// Generated from "The Shredsheet". Do not edit by hand.\nconst DATA = '+json.dumps(data,ensure_ascii=False,indent=0)+';\n')
assert len({v['id'] for v in venues})==len(venues),'duplicate venue id'
print(len(venues),'venues',len(cityList),'cities',len(classes),'classes',len(challenges),'challenges')
for c in cityList:
    n=sum(1 for v in venues if v['city']==c['id']); tiers_=[v['fame'] for v in venues if v['city']==c['id']]
    if 'None' not in tiers_ or n<3 or n>8: print('CHECK',c['name'],n,tiers_)
print(sorted({c['country']+':'+c['continent'] for c in cityList}))
print(classes[0]); print(challenges[-1]); print(tiers)
