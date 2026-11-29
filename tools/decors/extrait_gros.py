# extrait_gros.py bundle need.txt outdir : comme extrait2x.py, mais sans charger le paquet en mémoire
# (les paquets 2x de 700 Mo ne tiennent pas) : décompresse les blocs un à un vers le disque, puis lit chaque texture voulue.
import sys, os, struct, warnings, io
warnings.filterwarnings('ignore')
import lz4.block
b, needf, out = sys.argv[1:4]
need = set(map(int, open(needf).read().split(','))); os.makedirs(out, exist_ok=True)
tmp = os.path.expanduser('~/tmp2x'); os.makedirs(tmp, exist_ok=True)
f = open(b, 'rb')
def cstr():
    s = b''
    while (c := f.read(1)) != b'\0': s += c
    return s.decode()
assert cstr() == 'UnityFS'
ver = struct.unpack('>I', f.read(4))[0]; cstr(); cstr()
size, csz, usz, flags = struct.unpack('>qIII', f.read(20))
if ver >= 7: f.seek((f.tell() + 15) // 16 * 16)
if flags & 0x80:
    pos = f.tell(); f.seek(size - csz); info = f.read(csz); f.seek(pos)
else: info = f.read(csz)
comp = flags & 0x3F
if comp in (2, 3): info = lz4.block.decompress(info, uncompressed_size=usz)
elif comp == 1:
    import lzma; info = lzma.LZMADecompressor(lzma.FORMAT_RAW, filters=[{'id': lzma.FILTER_LZMA1}]).decompress(info)
r = io.BytesIO(info); r.read(16)
nb = struct.unpack('>i', r.read(4))[0]
blocks = [struct.unpack('>IIH', r.read(10)) for _ in range(nb)]
nn = struct.unpack('>i', r.read(4))[0]
nodes = []
for _ in range(nn):
    off, sz, fl = struct.unpack('>qqI', r.read(20)); p = b''
    while (c := r.read(1)) != b'\0': p += c
    nodes.append((off, sz, p.decode()))
if flags & 0x200: f.seek((f.tell() + 15) // 16 * 16)
# flux décompressé écrit dans un seul fichier, découpé ensuite par nœud
flux = tmp + '/flux.bin'
with open(flux, 'wb') as w:
    for us, cs, bf in blocks:
        d = f.read(cs); c = bf & 0x3F
        if c in (2, 3): d = lz4.block.decompress(d, uncompressed_size=us)
        elif c == 1:
            import lzma; d = lzma.LZMADecompressor(lzma.FORMAT_RAW, filters=[{'id': lzma.FILTER_LZMA1}]).decompress(d)
        w.write(d)
print('noeuds', [(n[2], n[1] // 1_000_000) for n in nodes], flush=True)
src = open(flux, 'rb')
ser = [n for n in nodes if not n[2].endswith('.resS') and not n[2].endswith('.resource')]
res = {n[2]: n for n in nodes if n[2].endswith('.resS') or n[2].endswith('.resource')}
import UnityPy
UnityPy.config.FALLBACK_UNITY_VERSION = "6000.3.16f1"
from UnityPy.files import SerializedFile
from UnityPy.streams import EndianBinaryReader
from UnityPy.export import Texture2DConverter
n = 0
for off, sz, p in ser:
    src.seek(off); data = src.read(sz)
    env = UnityPy.Environment()
    sf = SerializedFile(EndianBinaryReader(data), parent=env, name=p)
    for o in sf.objects.values():
        if o.type.name != 'Texture2D': continue
        try: name = o.peek_name()
        except Exception: name = None
        if name is not None and (not name.isdigit() or int(name) not in need): continue
        if name and os.path.exists(f'{out}/{name}.png'): continue
        t = o.read()
        if not (t.m_Name.isdigit() and int(t.m_Name) in need): continue
        sd = t.m_StreamData
        if sd and sd.size:
            rn = res[os.path.basename(sd.path)]
            src.seek(rn[0] + sd.offset); t.image_data = src.read(sd.size)
        Texture2DConverter.get_image_from_texture2d(t).save(f'{out}/{t.m_Name}.png'); n += 1
src.close(); os.remove(flux)
print(os.path.basename(b), n)
