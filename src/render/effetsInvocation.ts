import Phaser from 'phaser';
import { H, W } from './ui';
import type { Cercle } from './cercleInvocation';

/**
 * Effet d'invocation (maquette « Invocation : » 4A choisi par Mathis après essai de A, B et C ; 5A, 7A ; 6 déc. 2026) :
 * la pierre tombe dans le cercle, les glyphes s'allument un à un, tourbillon, colonne de lumière, éclat.
 * 5A : la lumière commence bleue et monte en violet (4★) puis en or (5★) en cours de route.
 */

export const BLEU = 0x6fb6ff, VIOLET = 0xb47aff, DORE = 0xffcf4a;
export const lumiere = (etoiles: number) => (etoiles >= 5 ? DORE : etoiles === 4 ? VIOLET : BLEU);

const ADD = Phaser.BlendModes.ADD;
const melange = (a: number, b: number, p: number) => {
  const x = Phaser.Display.Color.IntegerToColor(a), y = Phaser.Display.Color.IntegerToColor(b);
  return Phaser.Display.Color.GetColor(x.red + (y.red - x.red) * p, x.green + (y.green - x.green) * p, x.blue + (y.blue - x.blue) * p);
};

function textures(scene: Phaser.Scene) {
  if (scene.textures.exists('inv:rayon')) return;
  // colonne de lumière : cœur blanc, bords doux, qui s'efface vers le haut
  {
    const w = 128, h = 512, t = scene.textures.createCanvas('inv:rayon', w, h)!, c = t.getContext();
    const gx = c.createLinearGradient(0, 0, w, 0);
    gx.addColorStop(0, 'rgba(255,255,255,0)'); gx.addColorStop(0.3, 'rgba(255,255,255,.45)'); gx.addColorStop(0.5, 'rgba(255,255,255,1)');
    gx.addColorStop(0.7, 'rgba(255,255,255,.45)'); gx.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = gx; c.fillRect(0, 0, w, h);
    c.globalCompositeOperation = 'destination-in';
    const gy = c.createLinearGradient(0, 0, 0, h);
    gy.addColorStop(0, 'rgba(0,0,0,0)'); gy.addColorStop(0.45, 'rgba(0,0,0,.8)'); gy.addColorStop(0.88, 'rgba(0,0,0,1)'); gy.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = gy; c.fillRect(0, 0, w, h);
    t.refresh();
  }
  // étincelle allongée (traînée du tourbillon)
  {
    const t = scene.textures.createCanvas('inv:trait', 64, 16)!, c = t.getContext();
    const g = c.createLinearGradient(0, 0, 64, 0); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(255,255,255,1)');
    c.fillStyle = g; c.beginPath(); c.ellipse(32, 8, 31, 4, 0, 0, Math.PI * 2); c.fill(); t.refresh();
  }
}

export interface Invocation {
  /** Couper court (bouton « Passer ») : tout s'efface et `fin` est appelée tout de suite. */
  passer(): void;
}

export interface OptionsInvocation {
  cercle: Cercle;
  /** Clé de texture de la pierre et sa couleur. */
  pierre: string;
  couleurPierre: number;
  /** D'où part la pierre (sa place dans la liste). */
  depart: { x: number; y: number };
  /** Meilleur nombre d'étoiles invoqué (la lumière y monte). */
  meilleur: number;
  /** À l'éclat final : montrer le résultat (l'écran est blanc à ce moment-là). */
  fin: () => void;
}

/** Durée jusqu'à l'éclat final (ms). */
export const DUREE = 3300;

export function jouerInvocation(scene: Phaser.Scene, o: OptionsInvocation): Invocation {
  textures(scene);
  const { cercle } = o, cx = cercle.x, cy = cercle.y, r = cercle.rayon;
  const objets: { destroy(): void }[] = [];
  const minuteurs: Phaser.Time.TimerEvent[] = [];
  const emetteurs: Phaser.GameObjects.Particles.ParticleEmitter[] = [];
  const teintes: (Phaser.GameObjects.Image)[] = [];
  const garder = <T extends { destroy(): void }>(x: T) => { objets.push(x); return x; };
  const a = (ms: number, f: () => void) => { minuteurs.push(scene.time.delayedCall(ms, f)); };
  let fini = false;

  // ── couleur de la lumière (5A) ──
  let col = BLEU;
  const peindre = (c: number) => {
    col = c; cercle.teinter(c);
    for (const e of emetteurs) if (e.active) { e.setParticleTint(melange(c, 0xffffff, 0.25)); e.forEachAlive((p) => { p.tint = melange(c, 0xffffff, 0.25); }, null); }
    for (const t of teintes) if (t.active) t.setTint(c);
  };
  const monter = (vers: number, fort: boolean) => {
    const de = col;
    scene.tweens.addCounter({ from: 0, to: 1, duration: 260, onUpdate: (tw) => peindre(melange(de, vers, tw.getValue())) });
    const onde = garder(scene.add.circle(cx, cy, r * 0.3).setStrokeStyle(fort ? 10 : 6, vers).setBlendMode(ADD).setDepth(2950));
    scene.tweens.add({ targets: onde, scale: 4, alpha: 0, duration: 700, ease: 'Quad.easeOut' });
    const lueur = garder(scene.add.image(cx, cy, 'cercle:doux').setTint(vers).setBlendMode(ADD).setDisplaySize(r * 2.6, r * 2.6).setAlpha(0.9).setDepth(2949));
    scene.tweens.add({ targets: lueur, alpha: 0, duration: 650 });
    scene.cameras.main.shake(fort ? 380 : 220, fort ? 0.007 : 0.004);
  };
  peindre(BLEU);
  cercle.intensite(0.2, 300);
  const finale = lumiere(o.meilleur);

  // ── morceaux communs ──
  const pierre = garder(scene.add.image(o.depart.x, o.depart.y, o.pierre).setDisplaySize(56, 56).setDepth(2960));
  const k0 = pierre.scale;
  const lueurPierre = garder(scene.add.image(o.depart.x, o.depart.y, 'cercle:doux').setTint(o.couleurPierre).setBlendMode(ADD).setDisplaySize(120, 120).setAlpha(0.7).setDepth(2959));
  const suivre = () => lueurPierre.setPosition(pierre.x, pierre.y);
  scene.events.on('update', suivre);
  garder({ destroy: () => scene.events.off('update', suivre) });

  /** La pierre monte au-dessus du cercle puis tombe au centre ; impact à `t + 900`. */
  const chute = (t: number) => {
    scene.tweens.add({ targets: pierre, x: cx, y: cy - r * 1.15, scale: k0 * 1.7, angle: -12, duration: 480, delay: t, ease: 'Cubic.easeOut' });
    scene.tweens.add({ targets: pierre, y: cy, scale: k0 * 1.25, angle: 0, duration: 380, delay: t + 520, ease: 'Quad.easeIn' });
    a(t + 900, () => impact());
  };
  const impact = () => {
    scene.cameras.main.shake(180, 0.006);
    const onde = garder(scene.add.circle(cx, cy, r * 0.25).setStrokeStyle(6, 0xffffff, 0.9).setBlendMode(ADD).setDepth(2950));
    scene.tweens.add({ targets: onde, scale: 4, alpha: 0, duration: 600, ease: 'Quad.easeOut' });
    const poussiere = garder(scene.add.particles(cx, cy, 'cercle:doux', {
      speed: { min: 90, max: 260 }, angle: { min: 0, max: 360 }, lifespan: { min: 500, max: 900 }, scale: { start: 0.35, end: 0.05 },
      alpha: { start: 0.55, end: 0 }, tint: 0xb8c2a8, emitting: false,
    }).setDepth(2955));
    poussiere.explode(26);
    cercle.intensite(0.55, 300);
  };
  const glyphesUnAUn = (t: number, pas: number) => {
    for (let i = 0; i < 12; i++) a(t + i * pas, () => {
      cercle.glyphe(i, true);
      const p = cercle.posGlyphe(i);
      const e = garder(scene.add.particles(p.x, p.y, 'luciole', { speed: { min: 30, max: 90 }, lifespan: 500, scale: { start: 0.6, end: 0 }, blendMode: 'ADD', tint: melange(col, 0xffffff, 0.3), emitting: false }).setDepth(2950));
      e.explode(8);
    });
  };
  /** Particules qui tournent en spirale vers le centre. */
  const tourbillon = (t: number, duree: number) => a(t, () => {
    scene.tweens.addCounter({ from: 1, to: 7, duration: duree, onUpdate: (tw) => { cercle.vitesse = tw.getValue(); } });
    cercle.intensite(0.9, duree);
    for (const sens of [0, 1]) {
      const bord = new Phaser.Geom.Circle(0, 0, r * 0.95);
      const e = garder(scene.add.particles(cx, cy, 'inv:trait', {
        emitZone: { type: 'edge', source: bord, quantity: 40, yoyo: false, seamless: true } as unknown as Phaser.Types.GameObjects.Particles.EmitZoneData,
        moveToX: 0, moveToY: 0, lifespan: { min: 700, max: 1000 }, scaleX: { start: 0.9, end: 0.2 }, scaleY: 0.7,
        alpha: { start: 0, end: 1, ease: 'Quad.easeIn' }, frequency: 22, blendMode: 'ADD', tint: melange(col, 0xffffff, 0.25),
      }).setDepth(2940));
      // la zone tourne : les traînées partent en spirale
      const tw = scene.tweens.add({ targets: e, angle: sens ? 360 : -360, duration: 1400, repeat: -1 });
      garder({ destroy: () => tw.remove() });
      if (sens) e.setAngle(180);
      emetteurs.push(e);
      a(duree, () => e.stop());
    }
  });
  /** Colonne de lumière qui jaillit du centre. */
  const colonne = (t: number) => a(t, () => {
    const largeur = r * 0.95;
    const c1 = garder(scene.add.image(cx, cy + 40, 'inv:rayon').setOrigin(0.5, 1).setBlendMode(ADD).setDisplaySize(largeur * 0.3, 10).setDepth(2970));
    const c2 = garder(scene.add.image(cx, cy + 40, 'inv:rayon').setOrigin(0.5, 1).setBlendMode(ADD).setDisplaySize(largeur * 0.12, 10).setTint(0xffffff).setDepth(2971));
    teintes.push(c1); c1.setTint(col);
    scene.tweens.add({ targets: c1, displayHeight: cy + 140, displayWidth: largeur, duration: 520, ease: 'Cubic.easeOut' });
    scene.tweens.add({ targets: c2, displayHeight: cy + 140, displayWidth: largeur * 0.38, duration: 420, ease: 'Cubic.easeOut' });
    scene.tweens.add({ targets: [c1, c2], alpha: { from: 1, to: 0.75 }, duration: 120, yoyo: true, repeat: -1 });
    const sol = garder(scene.add.image(cx, cy, 'cercle:doux').setBlendMode(ADD).setDisplaySize(r * 1.2, r * 0.7).setDepth(2969));
    teintes.push(sol); sol.setTint(col);
    scene.tweens.add({ targets: sol, displayWidth: r * 2.4, displayHeight: r * 1.3, duration: 500, ease: 'Cubic.easeOut' });
    const monte = garder(scene.add.particles(cx, cy, 'luciole', {
      x: { min: -largeur * 0.35, max: largeur * 0.35 }, speedY: { min: -700, max: -350 }, lifespan: 900, scale: { start: 0.8, end: 0.1 },
      frequency: 14, blendMode: 'ADD', tint: melange(col, 0xffffff, 0.35),
    }).setDepth(2972));
    emetteurs.push(monte);
    scene.cameras.main.shake(500, 0.003);
  });
  /** Écran blanc teinté : le résultat apparaît derrière. */
  const eclat = (t: number) => a(t, () => {
    const blanc = scene.add.rectangle(W / 2, H / 2, W, H, melange(col, 0xffffff, 0.7), 0).setDepth(4000);
    scene.tweens.add({
      targets: blanc, fillAlpha: 1, duration: 160, ease: 'Quad.easeIn',
      onComplete: () => { terminer(); scene.tweens.add({ targets: blanc, fillAlpha: 0, duration: 520, delay: 60, onComplete: () => blanc.destroy() }); },
    });
  });
  // ── la séquence ──
  if (finale !== BLEU) a(1750, () => monter(VIOLET, false));
  if (finale === DORE) a(2300, () => monter(DORE, true));
  chute(0);
  glyphesUnAUn(950, 95);
  tourbillon(1050, 1800);
  a(1000, () => { scene.tweens.add({ targets: [pierre, lueurPierre], alpha: 0, scale: pierre.scale * 0.4, duration: 900, ease: 'Quad.easeIn' }); });
  colonne(2450);
  eclat(DUREE);

  function terminer() {
    if (fini) return;
    fini = true;
    for (const m of minuteurs) m.remove();
    for (const x of objets) x.destroy();
    cercle.vitesse = 1;
    o.fin();
  }
  return {
    passer() {
      if (fini) return;
      const blanc = scene.add.rectangle(W / 2, H / 2, W, H, 0xffffff, 0.9).setDepth(4000);
      scene.tweens.add({ targets: blanc, fillAlpha: 0, duration: 400, onComplete: () => blanc.destroy() });
      terminer();
    },
  };
}

/**
 * Moment du 5★ (7A) : l'écran tremble, des rayons dorés tournent derrière le monstre, bandeau « LÉGENDAIRE » en grand.
 * Renvoie les rayons (qui restent derrière le monstre) ; le bandeau s'efface tout seul.
 */
export function momentLegendaire(scene: Phaser.Scene, x: number, y: number, taille = 1): Phaser.GameObjects.GameObject[] {
  scene.cameras.main.shake(450, 0.009);
  const rayons = scene.add.graphics({ x, y }).setDepth(1490).setBlendMode(ADD);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2, l = i % 2 ? 0.05 : 0.08, L = (i % 2 ? 300 : 360) * taille;
    rayons.fillStyle(i % 2 ? 0xffffff : 0xfff0c8, i % 2 ? 0.07 : 0.11).fillTriangle(0, 0, Math.cos(a - l) * L, Math.sin(a - l) * L, Math.cos(a + l) * L, Math.sin(a + l) * L);
  }
  rayons.setScale(0.2).setAlpha(0);
  scene.tweens.add({ targets: rayons, scale: 1, alpha: 1, duration: 600, ease: 'Back.easeOut' });
  scene.tweens.add({ targets: rayons, angle: 360, duration: 24000, repeat: -1 });
  const halo = scene.add.image(x, y, 'cercle:doux').setTint(0xfff0c8).setBlendMode(ADD).setDisplaySize(380 * taille, 380 * taille).setAlpha(0.45).setDepth(1491);
  scene.tweens.add({ targets: halo, alpha: 0.7, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  // bandeau
  const by = 150;
  const bande = scene.add.graphics().setDepth(3500);
  bande.fillGradientStyle(0x000000, 0x000000, 0x000000, 0x000000, 0, 0.75, 0, 0.75).fillRect(0, by - 46, W, 92);
  bande.fillStyle(0xffcf4a, 0.9).fillRect(0, by - 47, W, 2).fillRect(0, by + 45, W, 2);
  const mot = scene.add.text(W / 2, by, 'LÉGENDAIRE', { fontFamily: 'Fredoka, Lexend, sans-serif', fontSize: '64px', fontStyle: '600', color: '#ffe48a' })
    .setOrigin(0.5).setStroke('#5a3a08', 9).setShadow(0, 0, '#ffb300', 22, true, true).setDepth(3501);
  mot.setScale(2.4).setAlpha(0);
  bande.setAlpha(0);
  scene.tweens.add({ targets: bande, alpha: 1, duration: 200 });
  scene.tweens.add({ targets: mot, scale: 1, alpha: 1, duration: 420, ease: 'Back.easeOut' });
  const brillance = scene.add.particles(W / 2, by, 'luciole', { x: { min: -260, max: 260 }, y: { min: -30, max: 30 }, lifespan: 700, scale: { start: 0.7, end: 0 }, speed: 40, frequency: 30, blendMode: 'ADD', tint: 0xffe48a }).setDepth(3502);
  scene.tweens.add({ targets: [bande, mot], alpha: 0, duration: 500, delay: 1900, onComplete: () => { bande.destroy(); mot.destroy(); brillance.destroy(); } });
  scene.time.delayedCall(1900, () => brillance.stop());
  return [rayons, halo];
}
