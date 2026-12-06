import Phaser from 'phaser';
import { VERT } from './identite';

/**
 * Cercle d'invocation (maquette « Invocation : » 1A 2B, 6 déc. 2026) : une dalle de pierre gravée, posée à plat,
 * dont les sillons et les douze glyphes des Dieux s'allument. Tout est dessiné par le jeu (net à toutes les tailles) ;
 * l'image de Mathis (`public/assets/ui/invocation/cercle.webp`, choix 2B à l'essai) remplace la pierre si elle est déclarée.
 *
 * Couches : pierre (fixe), sillons lumineux (teintés, en ADD), anneau de runes qui tourne, douze glyphes (creux + lueur),
 * cuvette centrale qui luit.
 */

/**
 * Image de Mathis pour la dalle (2B), `public/assets/ui/invocation/cercle.webp`, avec la lueur de ses sillons
 * (`cercle_sillons.webp` : les creux sombres de l'image, hors logements et cuvette, faits hors dépôt).
 */
export const IMAGE_CERCLE = true;
/** Centres des douze logements de l'image (en fraction du rayon ; le dessin n'est pas parfaitement régulier). */
const LOGEMENTS_IMAGE: [number, number][] = [[0.0024, -0.7471], [0.384, -0.6421], [0.6549, -0.3666], [0.7521, -0.0061], [0.6582, 0.3488], [0.3854, 0.6151], [0.0012, 0.7202], [-0.3852, 0.6142], [-0.6523, 0.3478], [-0.7517, -0.0093], [-0.6532, -0.369], [-0.3812, -0.6471]];

/** Charge l'image de la dalle (à appeler dans `preload`). */
export function chargerCercle(scene: Phaser.Scene) {
  if (!IMAGE_CERCLE) return;
  if (!scene.textures.exists('cercle:image')) scene.load.image('cercle:image', 'assets/ui/invocation/cercle.webp');
  if (!scene.textures.exists('cercle:image_sillons')) scene.load.image('cercle:image_sillons', 'assets/ui/invocation/cercle_sillons.webp');
}

/** Les Douze, dans l'ordre du cadran (symboles des classes de Dofus 3, atlas `symboles`). */
const DOUZE = ['feca', 'osamodas', 'enutrof', 'sram', 'xelor', 'ecaflip', 'eniripsa', 'iop', 'cra', 'sadida', 'sacrieur', 'pandawa'];

const S = 1024;          // taille des textures (dessinées une fois, en grand)
const R_GLYPHES = 0.715; // rayon des glyphes, en fraction du rayon de la dalle

/** Hasard fixe (le dessin de la pierre doit être le même à chaque fois). */
function hasard(graine: number) {
  let s = graine >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32; };
}

/** Sillons gravés (mêmes tracés pour la pierre et pour la lueur). */
function sillons(c: CanvasRenderingContext2D, m: number) {
  const cercle = (r: number) => { c.beginPath(); c.arc(m, m, r, 0, Math.PI * 2); c.stroke(); };
  cercle(m * 0.94); cercle(m * 0.8); cercle(m * 0.63); cercle(m * 0.585); cercle(m * 0.3);
  // deux triangles entrelacés (étoile à six branches) entre la cuvette et l'anneau des glyphes
  for (const d of [-Math.PI / 2, Math.PI / 2]) {
    c.beginPath();
    for (let i = 0; i <= 3; i++) { const a = d + (i * 2 * Math.PI) / 3; c.lineTo(m + Math.cos(a) * m * 0.585, m + Math.sin(a) * m * 0.585); }
    c.stroke();
  }
  // rayons qui relient la cuvette aux glyphes
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 - Math.PI / 2;
    c.beginPath(); c.moveTo(m + Math.cos(a) * m * 0.3, m + Math.sin(a) * m * 0.3); c.lineTo(m + Math.cos(a) * m * 0.585, m + Math.sin(a) * m * 0.585); c.stroke();
  }
}

function textures(scene: Phaser.Scene) {
  if (scene.textures.exists('cercle:pierre')) return;
  const m = S / 2;
  // ── la pierre ──
  {
    const t = scene.textures.createCanvas('cercle:pierre', S, S)!, c = t.getContext(), h = hasard(29);
    c.save(); c.beginPath(); c.arc(m, m, m - 4, 0, Math.PI * 2); c.clip();
    let g: CanvasGradient = c.createRadialGradient(m * 0.8, m * 0.7, m * 0.1, m, m, m);
    g.addColorStop(0, '#5a6352'); g.addColorStop(0.7, '#3e4538'); g.addColorStop(1, '#262b22');
    c.fillStyle = g; c.fillRect(0, 0, S, S);
    // grain de la pierre
    for (let i = 0; i < 9000; i++) {
      const x = h() * S, y = h() * S, r = 0.6 + h() * 1.8, clair = h() < 0.5;
      c.fillStyle = clair ? `rgba(190,200,170,${0.03 + h() * 0.06})` : `rgba(8,10,6,${0.05 + h() * 0.1})`;
      c.fillRect(x, y, r, r);
    }
    // taches et usure
    for (let i = 0; i < 40; i++) {
      const x = h() * S, y = h() * S, r = 20 + h() * 70;
      const gt = c.createRadialGradient(x, y, 0, x, y, r);
      gt.addColorStop(0, h() < 0.5 ? 'rgba(10,12,8,.16)' : 'rgba(150,165,130,.07)'); gt.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = gt; c.fillRect(x - r, y - r, r * 2, r * 2);
    }
    // fissures
    c.lineCap = 'round';
    for (let i = 0; i < 9; i++) {
      const a = h() * Math.PI * 2, r0 = m * (0.45 + h() * 0.5);
      let x = m + Math.cos(a) * r0, y = m + Math.sin(a) * r0, d = a + Math.PI + (h() - 0.5);
      c.beginPath(); c.moveTo(x, y);
      for (let k = 0; k < 7; k++) { d += (h() - 0.5) * 1.1; x += Math.cos(d) * (14 + h() * 22); y += Math.sin(d) * (14 + h() * 22); c.lineTo(x, y); }
      c.strokeStyle = 'rgba(8,10,6,.55)'; c.lineWidth = 2.2; c.stroke();
      c.save(); c.translate(1, 1.5); c.strokeStyle = 'rgba(160,172,140,.12)'; c.lineWidth = 1.2; c.stroke(); c.restore();
    }
    // cuvette centrale, plus sombre et polie
    g = c.createRadialGradient(m, m, 0, m, m, m * 0.3);
    g.addColorStop(0, '#151912'); g.addColorStop(0.8, '#20251c'); g.addColorStop(1, '#2d3328');
    c.fillStyle = g; c.beginPath(); c.arc(m, m, m * 0.3, 0, Math.PI * 2); c.fill();
    // bande des runes (anneau un peu creusé)
    c.lineWidth = m * 0.14; c.strokeStyle = 'rgba(10,12,8,.28)'; c.beginPath(); c.arc(m, m, m * 0.87, 0, Math.PI * 2); c.stroke();
    // sillons gravés : creux sombre + bord éclairé dessous
    c.lineJoin = 'round';
    c.save(); c.translate(0, 2.5); c.strokeStyle = 'rgba(170,182,150,.28)'; c.lineWidth = 7; sillons(c, m); c.restore();
    c.strokeStyle = '#0b0d0a'; c.lineWidth = 7; sillons(c, m);
    // logements des douze glyphes
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 - Math.PI / 2, x = m + Math.cos(a) * m * R_GLYPHES, y = m + Math.sin(a) * m * R_GLYPHES, r = m * 0.088;
      const gl = c.createRadialGradient(x, y - r * 0.3, 0, x, y, r);
      gl.addColorStop(0, '#1a1e16'); gl.addColorStop(1, '#2c3227');
      c.fillStyle = gl; c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill();
      c.lineWidth = 5; c.strokeStyle = '#0b0d0a'; c.stroke();
      c.lineWidth = 2; c.strokeStyle = 'rgba(170,182,150,.3)'; c.beginPath(); c.arc(x, y + 2, r + 3, 0.15 * Math.PI, 0.85 * Math.PI); c.stroke();
    }
    c.restore();
    // bord biseauté de la dalle
    g = c.createLinearGradient(0, 0, 0, S);
    g.addColorStop(0, 'rgba(200,210,180,.55)'); g.addColorStop(0.5, 'rgba(120,130,105,.25)'); g.addColorStop(1, 'rgba(5,6,4,.8)');
    c.lineWidth = 10; c.strokeStyle = g; c.beginPath(); c.arc(m, m, m - 9, 0, Math.PI * 2); c.stroke();
    c.lineWidth = 4; c.strokeStyle = '#0b0d0a'; c.beginPath(); c.arc(m, m, m - 3, 0, Math.PI * 2); c.stroke();
    t.refresh();
  }
  // ── lueur des sillons (blanche, teintée par le jeu) ──
  {
    const t = scene.textures.createCanvas('cercle:sillons', S, S)!, c = t.getContext();
    c.lineJoin = 'round';
    c.strokeStyle = 'rgba(255,255,255,.35)'; c.lineWidth = 14; c.filter = 'blur(6px)'; sillons(c, m);
    c.filter = 'none'; c.strokeStyle = 'rgba(255,255,255,.95)'; c.lineWidth = 3.2; sillons(c, m);
    t.refresh();
  }
  // ── anneau de runes (petits signes anguleux, blancs) ──
  {
    const t = scene.textures.createCanvas('cercle:runes', S, S)!, c = t.getContext(), h = hasard(7);
    c.strokeStyle = '#ffffff'; c.lineWidth = 3.4; c.lineCap = 'round'; c.lineJoin = 'round';
    const n = 48, r = m * 0.87;
    for (let i = 0; i < n; i++) {
      c.save(); c.translate(m, m); c.rotate((i / n) * Math.PI * 2); c.translate(0, -r);
      const u = 13;
      c.beginPath();
      // une barre verticale et deux ou trois traits : des signes simples, tous différents
      c.moveTo(0, -u); c.lineTo(0, u);
      for (let k = 0; k < 2 + (i % 2); k++) {
        const y0 = -u + h() * 2 * u, cote = h() < 0.5 ? -1 : 1, y1 = y0 + (h() - 0.5) * u * 1.4;
        c.moveTo(0, y0); c.lineTo(cote * u * (0.5 + h() * 0.4), y1);
      }
      if (i % 5 === 0) { c.moveTo(-u * 0.6, u); c.lineTo(u * 0.6, u); }
      c.stroke(); c.restore();
    }
    t.refresh();
  }
  // ── lueur de la cuvette et halo du glyphe ──
  if (!scene.textures.exists('cercle:doux')) {
    const t = scene.textures.createCanvas('cercle:doux', 128, 128)!, c = t.getContext();
    const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.3, 'rgba(255,255,255,.5)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g; c.fillRect(0, 0, 128, 128); t.refresh();
  }
}

export interface Cercle {
  x: number; y: number; rayon: number;
  /** Couleur de la lueur (émeraude au repos, puis bleu, violet ou or pendant l'invocation). */
  teinter(c: number): void;
  /** Force de la lueur des sillons, des runes et de la cuvette (0 à 1). */
  intensite(v: number, duree?: number): void;
  /** Allume (ou éteint) le glyphe i. */
  glyphe(i: number, allume: boolean): void;
  eteindreGlyphes(): void;
  /** Vitesse de rotation de l'anneau de runes (1 = repos). */
  vitesse: number;
  /** Position du glyphe i (à l'écran). */
  posGlyphe(i: number): { x: number; y: number };
  maj(dt: number): void;
}

/** Pose la dalle centrée en (x, y), de rayon `rayon` à l'écran. Profondeurs 6 à 9. */
export function creerCercle(scene: Phaser.Scene, x: number, y: number, rayon: number): Cercle {
  textures(scene);
  const d = rayon * 2;
  // ombre portée sous la dalle
  scene.add.image(x, y + rayon * 0.06, 'cercle:doux').setTint(0x000000).setDisplaySize(d * 1.18, d * 1.1).setAlpha(0.75).setDepth(6);
  const image = IMAGE_CERCLE && scene.textures.exists('cercle:image') && scene.textures.exists('cercle:image_sillons');
  scene.add.image(x, y, image ? 'cercle:image' : 'cercle:pierre').setDisplaySize(d, d).setDepth(6.1);
  const ADD = Phaser.BlendModes.ADD;
  const lueurSillons = scene.add.image(x, y, image ? 'cercle:image_sillons' : 'cercle:sillons').setDisplaySize(d, d).setBlendMode(ADD).setDepth(6.3);
  // l'image a ses propres runes gravées (elles s'allument avec les sillons) : l'anneau qui tourne ne sert qu'au dessin du jeu
  const runes = scene.add.image(x, y, 'cercle:runes').setDisplaySize(d, d).setBlendMode(ADD).setDepth(6.3).setVisible(!image);
  const cuvette = scene.add.image(x, y, 'cercle:doux').setDisplaySize(rayon * 0.9, rayon * 0.9).setBlendMode(ADD).setDepth(6.2);
  const tg = rayon * (image ? 0.15 : 0.12);
  const glyphes = DOUZE.map((cle, i) => {
    const a = (i / 12) * Math.PI * 2 - Math.PI / 2;
    const [ux, uy] = image ? LOGEMENTS_IMAGE[i] : [Math.cos(a) * R_GLYPHES, Math.sin(a) * R_GLYPHES];
    const gx = x + ux * rayon, gy = y + uy * rayon;
    const ok = scene.textures.exists('symboles') && scene.textures.get('symboles').has(cle);
    const creux = ok ? scene.add.image(gx, gy, 'symboles', cle).setDisplaySize(tg, tg).setTintFill(image ? 0x1a1e17 : 0x0b0d0a).setAlpha(0.85).setDepth(6.2) : null;
    const halo = scene.add.image(gx, gy, 'cercle:doux').setDisplaySize(tg * 2.6, tg * 2.6).setBlendMode(ADD).setAlpha(0).setDepth(6.4);
    const lueur = ok ? scene.add.image(gx, gy, 'symboles', cle).setDisplaySize(tg, tg).setBlendMode(ADD).setAlpha(0.18).setDepth(6.5) : null;
    return { creux, halo, lueur, x: gx, y: gy, allume: false };
  });

  let couleur = VERT, force = 0.35;
  const appliquer = () => {
    lueurSillons.setTint(couleur).setAlpha(0.18 + force * 0.82);
    runes.setTint(couleur).setAlpha(0.12 + force * 0.75);
    cuvette.setTint(couleur).setAlpha(0.15 + force * 0.7);
    for (const g of glyphes) { g.halo.setTint(couleur); g.lueur?.setTintFill(Phaser.Display.Color.ValueToColor(couleur).brighten(25).color); }
  };
  const etat = { f: force };
  let respiration = 0;
  const c: Cercle = {
    x, y, rayon, vitesse: 1,
    teinter(col) { couleur = col; appliquer(); },
    intensite(v, duree = 0) {
      scene.tweens.killTweensOf(etat);
      if (!duree) { etat.f = force = v; appliquer(); return; }
      scene.tweens.add({ targets: etat, f: v, duration: duree, ease: 'Sine.easeInOut', onUpdate: () => { force = etat.f; appliquer(); } });
    },
    glyphe(i, allume) {
      const g = glyphes[i]; if (!g || g.allume === allume) return;
      g.allume = allume;
      scene.tweens.killTweensOf([g.halo, g.lueur].filter(Boolean));
      if (allume) {
        g.halo.setAlpha(1).setDisplaySize(tg * 4.5, tg * 4.5);
        scene.tweens.add({ targets: g.halo, displayWidth: tg * 2.6, displayHeight: tg * 2.6, alpha: 0.75, duration: 380, ease: 'Quad.easeOut' });
        if (g.lueur) { g.lueur.setAlpha(1).setDisplaySize(tg * 1.5, tg * 1.5); scene.tweens.add({ targets: g.lueur, displayWidth: tg, displayHeight: tg, duration: 300, ease: 'Back.easeOut' }); }
      } else {
        scene.tweens.add({ targets: g.halo, alpha: 0, duration: 400 });
        if (g.lueur) scene.tweens.add({ targets: g.lueur, alpha: 0.18, duration: 400 });
      }
    },
    eteindreGlyphes() { glyphes.forEach((_, i) => c.glyphe(i, false)); },
    posGlyphe(i) { const g = glyphes[((i % 12) + 12) % 12]; return { x: g.x, y: g.y }; },
    maj(dt) {
      runes.rotation += dt * 0.05 * c.vitesse;
      // au repos, la lueur respire doucement
      respiration += dt;
      if (c.vitesse === 1) cuvette.setAlpha(0.15 + force * 0.7 * (0.85 + 0.15 * Math.sin(respiration * 1.6)));
    },
  };
  appliquer();
  return c;
}
