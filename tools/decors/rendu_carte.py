# rendu.py map.json sortie.png [vider] : carte officielle en 2x à partir des textures 2x (gfx/<id>.png)
import sys, json, os
from PIL import Image
K = 2
mp, out = sys.argv[1], sys.argv[2]; vider = len(sys.argv) > 3 and sys.argv[3] == '1'
md = json.load(open(mp))['mapData']
els = [('bg', e) for e in md['backgroundElements']]
els += [('so', e) for e in sorted(md['sortableElements'], key=lambda e: (e['cellId'], e['innerCellRenderOrder']))]
els += [('fg', e) for e in md['foregroundElements']]
cache = {}
def tex(g):
    if g not in cache:
        p = os.path.join(os.environ.get('GFX', 'gfx'), f'{g}.png'); cache[g] = Image.open(p).convert('RGBA') if os.path.exists(p) else None
    return cache[g]
# cadre officiel d'une carte : 14 x 40 cases de 86 x 43 (repère de arenes.py de Diablofus)
x0, y0, x1, y1 = -620, -490, -620 + 1204, -490 + 860
VOILES = {62942, 63044}
LUMIERES = {305396, 404317, 57871, 57971, 806080, 305477, 60327, 36648, 39767, 42481, 44653, 805552, 402668, 806081}
W, H = int((x1 - x0) * K) + 2, int((y1 - y0) * K) + 2
HC = round(W * 9 / 16); DY = (H - HC) // 2 + int(os.environ.get('DY', '0')); SC = 1280 / W
# pieds des monstres en combat (CombatScene, PLACES ; certains décors ont leurs propres places, PLACES_ARENES)
PIEDS = [(380, 500), (190, 465), (530, 430), (330, 370), (900, 225), (1070, 265), (750, 290), (950, 355)]
canvas = Image.new('RGBA', (W, H), (11, 18, 14, 255)); vides = 0
for k, e in els:
    im = tex(e['gfxId']); tr = e['transform']
    if im is None or e['gfxId'] in VOILES or e['gfxId'] in LUMIERES or (e['color']['value'] >> 24) & 255 == 0: continue
    cx, cy = tr['m31'], -tr['m32']
    # le milieu reste libre pour les monstres (maquette « Décors : » 2A) ; le sol (bg) reste toujours
    sx, sy = tr['m11'], tr['m22']
    img = im
    if sx < 0: img = img.transpose(Image.FLIP_LEFT_RIGHT)
    if sy < 0: img = img.transpose(Image.FLIP_TOP_BOTTOM)
    w, h = img.size; nw, nh = max(1, round(w * abs(sx))), max(1, round(h * abs(sy)))
    if vider and k != 'bg':
        # rectangle de l'élément à l'écran du combat (1280 x 720, coupe 16/9 au milieu)
        ex0 = ((cx - x0) * K - nw / 2) * SC; ey0 = ((cy - y0) * K - nh / 2 - DY) * SC
        ex1, ey1 = ex0 + nw * SC, ey0 + nh * SC
        gene = 0
        for (px, py) in PIEDS:
            ix = max(0, min(ex1, px + 95) - max(ex0, px - 95)); iy = max(0, min(ey1, py + 30) - max(ey0, py - 170))
            gene = max(gene, ix * iy / (190 * 200))
        if gene > 0.08: vides += 1; continue
    if (nw, nh) != (w, h): img = img.resize((nw, nh), Image.LANCZOS)
    v = e['color']['value']; a, r, g, b = (v >> 24) & 255, (v >> 16) & 255, (v >> 8) & 255, v & 255
    if (r, g, b, a) != (255, 255, 255, 255):
        ch = img.split(); f = [r / 128, g / 128, b / 128]
        ch = [c.point(lambda q, kk=kk: min(255, int(q * kk))) for c, kk in zip(ch[:3], f)] + [ch[3].point(lambda q: q * a // 255)]
        img = Image.merge('RGBA', ch)
    canvas.alpha_composite(img, (round((cx - x0) * K - nw / 2), round((cy - y0) * K - nh / 2))) if True else None
canvas = canvas.crop((0, DY, W, DY + HC)); canvas.convert('RGB').save(out, quality=88, method=6); print(os.path.basename(mp), W, H, 'retirés', vides)
