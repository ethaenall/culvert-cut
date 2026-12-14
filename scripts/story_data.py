"""Build the reduced story layer from the same two inventories as the full map."""
import json
from pathlib import Path
root = Path(__file__).resolve().parents[1] / 'public' / 'data'
def read(key):
    return json.loads((root / (key+'.geojson')).read_text())['features']
sites = read('sites')
streams = read('streams')
links = {'Zackuse Cr':'Zackuse Creek', 'Issaquah Cr':'Issaquah Creek', 'Coal Cr':'Coal Creek', 'May Cr':'May Creek','Kelsey Cr':'Kelsey Creek','Evans Cr':'Evans Creek'}
out = {}
for key,label in links.items():
    records = []
    for site in sites:
        props = site['properties']
        if props['stream'] == key:
            records.append(dict(point=site['geometry']['coordinates'], **{k:props[k] for k in ('status','id','road','survey','official')}))
    lines=[]
    for s in streams:
        if s['properties']['WRIA_NO']!=8 or s['properties']['WTR_NAME']!=label: continue
        g=s['geometry']
        lines.extend(g['coordinates'] if g['type']=='MultiLineString' else [g['coordinates']])
    # No named King County line for Zackuse. Plot the survey points alone.
    if key=='Zackuse Cr':
        records.sort(key=lambda r:r['id'] not in ('920253','920121'))
    if (not lines and key!='Zackuse Cr') or not records: raise ValueError(label)
    print(label, len(records), set(r['status'] for r in records))
    out[label] = dict(lines=lines, sites=records)
def simplify(pts, tol):
    """Douglas-Peucker. The count map is at most ~700px across the basin, so detail under ~50 m never shows."""
    if len(pts) < 3: return pts
    (x1,y1),(x2,y2) = pts[0], pts[-1]
    dx, dy = x2-x1, y2-y1; n = (dx*dx+dy*dy) ** 0.5 or 1e-12
    i, d = max(((k, abs(dy*(x-x1)-dx*(y-y1))/n) for k,(x,y) in enumerate(pts[1:-1],1)), key=lambda t:t[1])
    return simplify(pts[:i+1], tol)[:-1] + simplify(pts[i:], tol) if d > tol else [pts[0], pts[-1]]
context = []
for s in streams:
    if s['properties']['WRIA_NO']!=8: continue
    g=s['geometry']
    for path in g['coordinates'] if g['type']=='MultiLineString' else [g['coordinates']]:
        line = simplify([[round(x,4),round(y,4)] for x,y in path], 0.0005)
        if len(line) > 1: context.append(line)
from collections import Counter
# Every culvert record as [lon, lat, status, owner], for the count chapter.
order = ('total','partial','passable','unknown')
owner_order = ('City','County','Private','State')
def owner(p): return owner_order.index(p['owner']) if p['owner'] in owner_order else len(owner_order)
culverts = [[round(c[0],4), round(c[1],4), order.index(s['properties']['status']), owner(s['properties'])]
            for s in sites if s['properties']['feature']=='Culvert'
            for c in [s['geometry']['coordinates']]]
# Who owns the culverts rated a total or partial barrier, for the closing chapter.
owners = Counter(s['properties']['owner'] for s in sites
                 if s['properties']['feature']=='Culvert' and s['properties']['status'] in ('total','partial')).most_common()
# Lake Washington and Lake Sammamish outlines (OpenStreetMap, ODbL), islands as inner rings.
lakes = [ring for f in read('lakes') for ring in f['geometry']['coordinates']]
# Culverts with a recorded correction that are now rated passable, for the ending.
# Culverts only, so the ending compares like with like against the culvert barriers.
years = []
for f in sites:
    p = f['properties']
    text = (p.get('BarrierCorrectionYearsText') or '').strip()
    if p['feature'] == 'Culvert' and text and p['status'] == 'passable':
        years.append(min(int(y) for y in text.replace(';', ',').split(',') if y.strip().isdigit()))
fixed = dict(count=len(years), first=min(years), last=max(years))
# The per-creek lines above (out) are checked here but no longer shipped: no chapter draws them.
data=dict(culverts=culverts,fixed=fixed,context=context,owners=owners,lakes=lakes,counts=Counter(s['properties']['status'] for s in sites),
          date=json.loads((root/'manifest.json').read_text())['retrievedAt'][:10])
(root/'story.json').write_text(json.dumps(data,separators=(',',':')))
