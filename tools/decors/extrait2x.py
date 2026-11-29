# extrait2x.py bundle need.txt outdir : écrit <gfx>.png pour chaque texture voulue du paquet
import sys, os, warnings
warnings.filterwarnings('ignore')
import UnityPy
UnityPy.config.FALLBACK_UNITY_VERSION = "6000.3.16f1"
b, needf, out = sys.argv[1:4]
need = set(map(int, open(needf).read().split(','))); os.makedirs(out, exist_ok=True)
n = 0
for o in UnityPy.load(b).objects:
    if o.type.name != 'Texture2D': continue
    try: name = o.peek_name()
    except Exception: name = None
    if name is not None and (not name.isdigit() or int(name) not in need): continue
    if name and os.path.exists(f'{out}/{name}.png'): continue
    d = o.read()
    if d.m_Name.isdigit() and int(d.m_Name) in need:
        d.image.save(f'{out}/{d.m_Name}.png'); n += 1
print(os.path.basename(b), n)
