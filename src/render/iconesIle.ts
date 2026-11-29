import Phaser from 'phaser';
import { CHIFFRES, POLICE } from './ui';
import { LOOKS, teinter } from './looks';

/**
 * Boutons de l'île façon SW (29 nov. 2026) : médaillons de pierre ronds à anneau doré, icône dessinée dedans, nom dessous,
 * pastille rouge s'il y a quelque chose à faire. Les icônes sont dessinées par le jeu (nettes à toute taille) ;
 * les images de Mathis (ChatGPT, `public/assets/ui/icones/ile_<nom>.webp`, clé `icone_ile_<nom>`) prennent leur place.
 */
export type IconeIle = 'chemin' | 'reception' | 'missions' | 'monstres' | 'options' | 'repetition' | 'exploration' | 'combat';

const OR = 0xe3b54c, OR_CLAIR = 0xffe08a, BRUN = 0x3a2410;

/** Dessin d'une icône, centrée sur 0, 0, dans un cercle de rayon r. */
function dessiner(g: Phaser.GameObjects.Graphics, quoi: IconeIle, r: number) {
  const s = r / 30;
  switch (quoi) {
    case 'reception': { // coffre-cadeau
      g.fillStyle(0xc0472e).fillRoundedRect(-17 * s, -4 * s, 34 * s, 22 * s, 3 * s);
      g.fillStyle(0xe0603e).fillRoundedRect(-20 * s, -12 * s, 40 * s, 10 * s, 3 * s);
      g.fillStyle(OR_CLAIR).fillRect(-3 * s, -12 * s, 6 * s, 30 * s);
      g.lineStyle(4 * s, OR_CLAIR).strokeEllipse(-7 * s, -16 * s, 12 * s, 8 * s).strokeEllipse(7 * s, -16 * s, 12 * s, 8 * s);
      g.lineStyle(2 * s, BRUN).strokeRoundedRect(-17 * s, -4 * s, 34 * s, 22 * s, 3 * s).strokeRoundedRect(-20 * s, -12 * s, 40 * s, 10 * s, 3 * s);
      break;
    }
    case 'missions': { // parchemin coché
      g.fillStyle(0xf3e2b4).fillRoundedRect(-15 * s, -19 * s, 30 * s, 38 * s, 4 * s);
      g.fillStyle(0xd9c08a).fillRoundedRect(-18 * s, -21 * s, 36 * s, 7 * s, 3 * s).fillRoundedRect(-18 * s, 15 * s, 36 * s, 7 * s, 3 * s);
      g.lineStyle(3 * s, 0x5aa03a);
      for (let k = 0; k < 3; k++) {
        const y = -8 * s + k * 10 * s;
        g.beginPath().moveTo(-10 * s, y).lineTo(-7 * s, y + 3 * s).lineTo(-2 * s, y - 3 * s).strokePath();
        g.fillStyle(0x8a6a3a).fillRect(2 * s, y - 1.5 * s, 9 * s, 3 * s);
      }
      break;
    }
    case 'options': { // roue dentée
      g.fillStyle(0xc9cfc4);
      for (let k = 0; k < 8; k++) {
        const a = (k * Math.PI) / 4, x = Math.cos(a) * 17 * s, y = Math.sin(a) * 17 * s;
        g.fillCircle(x, y, 5.5 * s);
      }
      g.fillCircle(0, 0, 16 * s).fillStyle(0x2a3430).fillCircle(0, 0, 7 * s);
      break;
    }
    case 'repetition': { // deux flèches en cercle autour d'une épée
      g.lineStyle(5 * s, 0x8fd3ff);
      g.beginPath().arc(0, 0, 17 * s, Phaser.Math.DegToRad(200), Phaser.Math.DegToRad(340)).strokePath();
      g.beginPath().arc(0, 0, 17 * s, Phaser.Math.DegToRad(20), Phaser.Math.DegToRad(160)).strokePath();
      g.fillStyle(0x8fd3ff);
      g.fillTriangle(16 * s, -12 * s, 24 * s, -3 * s, 9 * s, -1 * s).fillTriangle(-16 * s, 12 * s, -24 * s, 3 * s, -9 * s, 1 * s);
      g.fillStyle(0xe9efe6).fillRect(-2 * s, -12 * s, 4 * s, 20 * s).fillStyle(OR).fillRect(-6 * s, 6 * s, 12 * s, 3 * s).fillRect(-1.5 * s, 9 * s, 3 * s, 5 * s);
      break;
    }
    case 'exploration': { // boussole
      g.fillStyle(0xd9a84a).fillCircle(0, 0, 20 * s).fillStyle(0xf3e2b4).fillCircle(0, 0, 16 * s);
      g.fillStyle(0xd23a2a).fillTriangle(0, -14 * s, -5 * s, 0, 5 * s, 0);
      g.fillStyle(0x4a5a66).fillTriangle(0, 14 * s, -5 * s, 0, 5 * s, 0);
      g.fillStyle(BRUN).fillCircle(0, 0, 2.5 * s);
      g.lineStyle(2 * s, BRUN).strokeCircle(0, 0, 20 * s);
      break;
    }
    case 'combat': { // deux épées croisées
      for (const sens of [-1, 1]) {
        const a = sens * Math.PI / 4;
        const c = Math.cos(a), si = Math.sin(a);
        const p = (x: number, y: number) => ({ x: (x * c - y * si) * s, y: (x * si + y * c) * s });
        g.fillStyle(0xf2f4ee).fillPoints([p(-3, -24), p(0, -28), p(3, -24), p(3, 8), p(-3, 8)], true);
        g.fillStyle(OR).fillPoints([p(-10, 8), p(10, 8), p(10, 12), p(-10, 12)], true);
        g.fillStyle(0x7a4a22).fillPoints([p(-2.5, 12), p(2.5, 12), p(2.5, 22), p(-2.5, 22)], true);
      }
      break;
    }
    default: break;
  }
}

/** Médaillon rond : renvoie le conteneur (à placer dans le calque d'interface) et de quoi poser une pastille. */
export function medaillonIle(scene: Phaser.Scene, x: number, y: number, r: number, quoi: IconeIle, nom: string, action: () => void,
  options: { image?: string; monstre?: string; grand?: boolean } = {}) {
  const c = scene.add.container(x, y).setDepth(30);
  const g = scene.add.graphics();
  g.fillStyle(0x000000, 0.35).fillCircle(2, 4, r + 3);
  g.fillStyle(options.grand ? 0x6a8a1a : 0x1c2622).fillCircle(0, 0, r + 3);
  g.fillStyle(options.grand ? 0x9cc21c : 0x26342e).fillCircle(0, 0, r - 2);
  g.fillStyle(0xffffff, 0.08).fillEllipse(-r * 0.25, -r * 0.4, r * 1.1, r * 0.6);
  g.lineStyle(3, OR, 1).strokeCircle(0, 0, r + 1).lineStyle(1, OR_CLAIR, 0.6).strokeCircle(0, 0, r - 3);
  c.add(g);
  const cle = options.image ?? `icone_ile_${quoi}`;
  if (options.monstre && scene.textures.exists('vignettes') && scene.textures.get('vignettes').has(LOOKS[options.monstre].atlas)) {
    // le leader de l'équipe, en vignette, tient dans le médaillon
    const sp = scene.add.sprite(0, 2, 'vignettes', LOOKS[options.monstre].atlas);
    teinter(sp, options.monstre);
    sp.setScale((1.55 * r) / Math.max(sp.frame.cutWidth, sp.frame.cutHeight));
    c.add(sp);
  } else if (scene.textures.exists(cle)) {
    const im = scene.add.image(0, 2, cle);
    im.setScale((1.6 * r) / Math.max(im.width, im.height));
    c.add(im);
  } else {
    const d = scene.add.graphics();
    dessiner(d, quoi, r);
    c.add(d);
  }
  const t = scene.add.text(0, r + 14, nom, { fontFamily: POLICE, fontSize: options.grand ? '16px' : '12.5px', fontStyle: '600', color: '#ffffff', align: 'center' })
    .setOrigin(0.5).setShadow(0, 1, '#000', 4, false, true).setStroke('#0a100d', 3);
  c.add(t);
  const z = scene.add.zone(0, 6, r * 2 + 16, r * 2 + 34).setInteractive({ useHandCursor: true });
  z.on('pointerdown', () => { scene.tweens.add({ targets: c, scale: 0.92, duration: 70, yoyo: true }); action(); });
  c.add(z);
  /** Pastille rouge (« ! » ou un nombre), en haut à droite. */
  const pastille = (s: string) => {
    const p = scene.add.container(r * 0.72, -r * 0.72, [
      scene.add.circle(0, 0, 11, 0xe8673f).setStrokeStyle(2, 0xffffff),
      scene.add.text(0, 0, s, { fontFamily: CHIFFRES, fontSize: '14px', color: '#ffffff' }).setOrigin(0.5),
    ]);
    c.add(p);
    return p;
  };
  return { c, pastille };
}
