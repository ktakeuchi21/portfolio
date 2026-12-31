"""Build an offline Oʻahu street index from Honolulu Land Information System address points.
Run python3 scripts/oahu-flow-lab/addresses.py ../atlas-review/trip-planner --fetch
Only street locations, number, town and postal code are requested. No user search queries.
"""
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
import json, argparse, subprocess, re
from pathlib import Path
from urllib.parse import urlencode

layer = 'https://services.arcgis.com/tNJpAOha4mODLkXz/arcgis/rest/services/Cadastral_2020/FeatureServer/3'
out = Path(__file__).resolve().parents[2] / 'public/projects/oahu-flow-lab/data'
parser = argparse.ArgumentParser()
parser.add_argument('cache', type=Path)
parser.add_argument('--fetch', action='store_true')
args = parser.parse_args()
args.cache.mkdir(parents=True, exist_ok=True)

def query(name, **params):
    file = args.cache / (name+'.json')
    if args.fetch and not file.exists():
        url = layer + '/query?' + urlencode(dict(where='1=1', f='json', **params))
        raw = subprocess.check_output(['curl','--max-time','70','--retry','4','--retry-all-errors','-fsSL',url])
        if 'error' in json.loads(raw):
            raise ValueError(raw[:360])
        file.write_bytes(raw)
    return json.loads(file.read_text())

count=query('adr-count',returnCountOnly='true')['count']
def page(i):
    result = query('part'+str(i),orderByFields='objectid',resultRecordCount=2000,resultOffset=i*2000,
                   outSR=4326,geometryPrecision=6,outFields='objectid,full_number,streetname,city,zip')
    rows = result['features']
    assert len(rows)==min(count-i*2000,2000), (i,len(rows))
    if i%10==0: print(i,len(rows),flush=True)
    return rows

def addresses():
    seen=set()
    with ThreadPoolExecutor(4) as pool:
        for rows in pool.map(page,range((count+1999)//2000)):
            for row in rows:
                a=row['attributes']
                assert a['objectid'] not in seen
                seen.add(a['objectid'])
                yield a,row.get('geometry') or {}
    assert len(seen)==count

# Group by street, town and ZIP. Sort numbers naturally, retaining letter
# suffixes and Hawaii district prefixes. Coordinates resolve to about 1 m.
streets=defaultdict(set)
for a,g in addresses():
    name=a["streetname"].strip().upper()
    number=a["full_number"].strip().upper()
    city=(a["city"] or "").split("/")[0].strip().title()
    if not number or not name or not re.fullmatch(r'[0-9][A-Z0-9-]*', number):
        continue
    if not (-158.29 < g['x'] < -157.62 and 21.24 < g['y'] < 21.74):
        continue
    number=re.sub(r'^(\d\d-)0+(?=\d)',r'\1',number)
    if name=='ALA MOANA':
        name='ALA MOANA BLVD'
    name=re.sub(r'\bKAM HWY$', 'KAMEHAMEHA HWY', name)
    row=(number,round((g['x']+159)*100000),round((g['y']-21)*100000))
    streets[name,city,a["zip"] or ''].add(row)
index=[]
for (name, city, postal),points in sorted(streets.items()):
    index.append([name.title(),city,postal,[v for r in sorted(points) for v in r]])
payload={'publisher':'City and County of Honolulu · Honolulu Land Information System (HOLIS)',
         'source':layer, 'records':sum(len(v) for v in streets.values()), 'streets':index}
(out/'trip-addresses.json').write_text(json.dumps(payload,separators=(',',':'),ensure_ascii=False)+'\n')
print(payload['records'], 'street locations across',len(streets),'street groups')
