"""Build local Oʻahu access inputs. Run with a cache directory outside public/.
Use the matching script's --download option to retrieve the Census and GIS inputs.
"""
from pathlib import Path
import csv, gzip, hashlib, io, json, sys, subprocess

cache = Path(sys.argv[1])
cache.mkdir(exist_ok=True, parents=True)
lehd = 'https://lehd.ces.census.gov/data/lodes/LODES8/hi/'
gis = 'https://geodata.hawaii.gov/arcgis/rest/services/Infrastructure/MapServer/'

def source(url, name):
    path = cache / name
    if '--download' in sys.argv:
        subprocess.run(['curl', '--fail', '-sSL', url, '-o', str(path)], check=True)
    return path.read_bytes()

def read(name, sha):
    data = gzip.decompress(source(lehd + name + '.csv.gz', name.split('/')[-1] + '.csv.gz'))
    if hashlib.sha256(data).hexdigest() != sha:
        raise ValueError('Check the Census release against its .csv.sha256sum file before rebuilding.')
    return csv.DictReader(io.StringIO(data.decode('utf-8-sig')))

geo = {r['tabblk2020']:[float(r['blklatdd']),float(r['blklondd'])]
       for r in read('hi_xwalk','d7a4f96010c3637de5859ab0f99d406ab0838c0cc94e0ecf6f8e6dc4ee2740f4')
       if r['tabblk2020'].startswith('15003')}
def jobs(source_id, key, sha):
    return [[*geo[r[key]], int(r['C000']), int(r['CNS07'])] for r in read(source_id, sha) if r[key] in geo]
def facilities(layer, name, label):
    data = json.loads(source(gis + str(layer) + '/query?where=1%3D1&outFields=*&returnGeometry=true&outSR=4326&f=geojson', name + '.json'))
    if data.get('exceededTransferLimit'):
        raise ValueError('GIS results truncated')
    for feature in data['features']:
        lon, lat = feature['geometry']['coordinates']
        if -158.4 < lon < -157.55 and 21.2 < lat < 21.8:
            yield [lat, lon, feature['properties'][label]]
places = {
    'work': jobs('wac/hi_wac_S000_JT00_2024','w_geocode','c9ad37e73707fe280008bc1ce81e1384423facbc5078c08545bd91cb4960fd47'),
    'home': jobs('rac/hi_rac_S000_JT01_2024','h_geocode','a1fe596af98799eecffa1b8b93f9f5808316e648c6106cb9b34b8d71de3c699d'),
    'schools': list(facilities(7, 'schools', 'sch_name')),
    'hospitals': list(facilities(5, 'hospitals', 'name')),
}
print({k:len(v) for k,v in places.items()})
(cache / 'access.json').write_text(json.dumps(places,ensure_ascii=False))

