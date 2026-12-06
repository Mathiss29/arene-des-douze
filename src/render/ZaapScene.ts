import Phaser from 'phaser';
import { DONJONS, donjonOuvert, nomZone } from '../sim/donjons';
import { charger, sauver } from './sauvegarde';
import { type Joueur } from '../sim/joueur';
import { avantProchaine, energie, ENERGIE } from '../sim/energie';
import {
  CHANCE_MONSTRE, DIFFICULTES, RUNES_ZONE, ZONES, setDeZone, brecheOuverte, cleStage, difficulteOuverte, prochainStage, stage, stageOuvert, stagesFinis, zoneFinie, zoneOuverte,
  type Zone,
} from '../sim/stages';
import { fiche } from '../sim/fiches';
import type { Element } from '../sim/types';
import { COULEUR, H, OR, POLICE, W, bouton, chargerUi, coutBouton, fmt, plaqueRessource, portrait, texte, texturePierreAme } from './ui';
import { SETS } from '../sim/runes';
import { chargerIdentite } from './identite';

/**
 * Zaap : la carte des combats (maquette « Zaap : » 1A…8A et idées 1 à 14 ; disposition SW, 29 nov. 2026).
 * Comme la carte du monde de SW : les zones en îles flottantes (nom et trois étoiles, une par difficulté finie) ;
 * toucher une zone l'entoure de jaune et ouvre à droite sa fenêtre : « Infos », Normal / Difficile / Enfer,
 * les 7 stages avec les portraits des ennemis et « GO » avec l'énergie. Les autres modes sont à droite quand la fenêtre est fermée.
 */
/** Place des îles sur la carte (centre, largeur), dans l'ordre des zones. */
const ILES = [[200, 420, 240], [420, 230, 200], [560, 480, 190], [720, 270, 180]] as const;
/** [nom, image de secours, message, icône de Mathis] */
const MODES = [
  ['Donjons', 'frigost', '', 'mode_donjons'],
  ['Tour des Dimensions', 'incarnam', 'La Tour des Dimensions (100 étages) arrive plus tard.', 'mode_tour'],
  ['Kolizéum', 'bastion', 'Le Kolizéum (combats contre les équipes des autres joueurs) arrive plus tard.', 'mode_kolizeum'],
  ['Brèche du jour', 'madrestam', 'Une brèche s\'ouvre chaque jour quand toutes les zones sont finies en Normal.', 'mode_breche'],
] as const;
/**
 * Dessins de Mathis (ChatGPT, maquette « Zaap net : » 1C 2A 3B) déjà dans public/assets/zaap/ :
 * `ciel` (fond de la carte), `ile_<zone>` (île flottante détourée), `mode_<mode>` (icône détourée).
 * Ce qui manque garde l'ancienne image (ovale, ciel de l'île, case).
 */
const DESSINS = new Set<string>(['ciel', 'ile_astrub', 'ile_madrestam', 'ile_bastion', 'ile_frigost', 'mode_donjons', 'mode_tour', 'mode_kolizeum', 'mode_breche']);

/**
 * Découpe une image en ovale dans un canevas, à la résolution maximale du jeu (×3), avec un bord lissé.
 * Renvoie la clé de la texture (faite une seule fois).
 */
function ovale(scene: Phaser.Scene, source: string, w: number, h: number): string {
  const cle = `${source}_ovale_${w}`;
  if (scene.textures.exists(cle)) return cle;
  const r = 3, cw = Math.round(w * r), ch = Math.round(h * r);
  const tex = scene.textures.createCanvas(cle, cw, ch)!;
  const ctx = tex.getContext();
  const src = scene.textures.get(source).getSourceImage() as CanvasImageSource & { width: number; height: number };
  const k = Math.max(cw / src.width, ch / src.height) * 1.02;
  ctx.imageSmoothingQuality = 'high';
  ctx.beginPath();
  ctx.ellipse(cw / 2, ch / 2, cw / 2 - 1, ch / 2 - 1, 0, 0, Math.PI * 2);
  ctx.clip();
  ctx.drawImage(src, (cw - src.width * k) / 2, (ch - src.height * k) / 2, src.width * k, src.height * k);
  tex.refresh();
  return cle;
}

export class ZaapScene extends Phaser.Scene {
  private joueur!: Joueur;
  /** Zone dont la fenêtre est ouverte (null : fenêtre fermée). */
  private ouverte: Zone | null = null;
  private zone!: Zone;
  private dif = 0;
  private calque: Phaser.GameObjects.GameObject[] = [];
  private plaqueEnergie?: ReturnType<typeof plaqueRessource>;
  private avis?: Phaser.GameObjects.Container;

  constructor() { super('zaap'); }

  init(data: { zone?: string; dif?: number; stage?: number }) {
    this.joueur = charger();
    this.zone = ZONES.find((z) => z.id === data?.zone) ?? ZONES[0];
    // une zone fermée (pas encore faite, ou pas encore débloquée) n'ouvre pas sa fenêtre, même demandée directement
    this.ouverte = data?.zone && zoneOuverte(this.joueur, this.zone) ? this.zone : null;
    this.dif = data?.dif ?? 0;
  }

  preload() {
    chargerUi(this, []); // portraits : vignettes seulement
    chargerIdentite(this);
    if (!this.textures.exists('ile_ciel')) this.load.image('ile_ciel', 'assets/ile/ciel.webp');
    for (const n of ['astrub', 'madrestam', 'bastion', 'frigost', 'incarnam', 'mapItemFight_2', 'mapItemBoss_2', 'mapItemStart', 'lock_big', 'mapSelector'])
      if (!this.textures.exists(`zaap_${n}`)) this.load.image(`zaap_${n}`, `assets/zaap/${n}.webp`);
    for (const n of DESSINS) if (!this.textures.exists(`zaap_${n}`)) this.load.image(`zaap_${n}`, `assets/zaap/${n}.webp`);
    for (const z of ZONES) if (z.bandeau && !this.textures.exists(`zaapb_${z.id}`)) this.load.image(`zaapb_${z.id}`, `assets/${z.bandeau}`);
  }

  create() {
    texturePierreAme(this);
    this.dessiner();
    this.time.addEvent({ delay: 1000, loop: true, callback: () => this.majEnergie() });
  }

  private voir(cle: string) {
    if (this.joueur.vus.includes(cle)) return false;
    this.joueur = { ...this.joueur, vus: [...this.joueur.vus, cle] };
    sauver(this.joueur);
    return true;
  }
  private vu = (cle: string) => this.joueur.vus.includes(cle);

  private dessiner() {
    for (const o of this.calque) o.destroy();
    this.calque = [];
    this.tweens.killAll();
    this.carte();
    if (this.ouverte) this.fenetre();
    this.haut();
  }

  private garder<T extends Phaser.GameObjects.GameObject>(o: T): T { this.calque.push(o); return o; }
  private t(x: number, y: number, s: string, taille = 14, couleur = '#e9efe6', gras = false, ox = 0.5, oy = 0, prof = 1000) {
    return this.garder(texte(this, x, y, s, taille, couleur, gras, ox, oy).setDepth(prof));
  }
  private plaque(x: number, y: number, s: string, couleur = '#ffffff', ox = 0, taille = 15) {
    return this.t(x, y, s, taille, couleur, true, ox, 0).setBackgroundColor('rgba(8,14,11,0.86)').setPadding(12, 7, 12, 7);
  }

  // ───────────── barre du haut ─────────────

  private haut() {
    const j = this.joueur;
    const ret = this.plaque(16, 14, '‹ Incarnam', '#ffe08a');
    ret.setInteractive({ useHandCursor: true }).on('pointerdown', () => this.scene.start('ile'));
    const kamas = plaqueRessource(this, W - 16, 14, 'icone_kama', fmt(j.kamas), '#ffe08a', 1, 900);
    const pierres = plaqueRessource(this, W - 24 - kamas.largeur(), 14, 'pierre_ame', `${j.pierresAme}`, '#d9b3ff', 1, 900);
    this.plaqueEnergie = plaqueRessource(this, pierres.c.x - pierres.largeur() - 8, 14, 'icone_energie', '', '#8fd3ff', 1, 900);
    for (const p of [kamas, pierres, this.plaqueEnergie]) this.garder(p.c);
    this.majEnergie();
  }

  private majEnergie() {
    if (!this.plaqueEnergie?.c.active) return;
    const now = Date.now(), n = energie(this.joueur, now), reste = avantProchaine(this.joueur, now);
    const mm = Math.floor(reste / 60000), ss = Math.floor((reste % 60000) / 1000).toString().padStart(2, '0');
    this.plaqueEnergie.ecrire(`${n} / ${ENERGIE.max}${reste ? `  ·  +1 dans ${mm}:${ss}` : ''}`);
  }

  private message(s: string) {
    this.avis?.destroy();
    const tx = this.add.text(0, 0, s, { fontFamily: POLICE, fontSize: '15px', color: '#ffffff', wordWrap: { width: 560 }, align: 'center' }).setOrigin(0.5);
    const f = this.add.rectangle(0, 0, tx.width + 36, tx.height + 22, 0x0c1410, 0.94).setStrokeStyle(1.5, 0xb08a3a);
    const c = this.add.container(W / 2, H - 120, [f, tx]).setDepth(5000);
    this.avis = c;
    this.tweens.add({ targets: c, alpha: 0, delay: 2600, duration: 500, onComplete: () => c.destroy() });
  }

  // ───────────── la carte ─────────────

  private carte() {
    const j = this.joueur;
    const ciel = this.garder(this.add.image(W / 2, H / 2, DESSINS.has('ciel') ? 'zaap_ciel' : 'ile_ciel'));
    ciel.setScale(Math.max(W / ciel.width, H / ciel.height) * 1.05);

    // chemin entre les îles
    const g = this.garder(this.add.graphics().setDepth(1));
    g.lineStyle(3, 0xffe08a, 0.7);
    for (let i = 1; i < ZONES.length; i++) {
      const [x0, y0] = ILES[i - 1], [x1, y1] = ILES[i];
      const n = Math.floor(Math.hypot(x1 - x0, y1 - y0) / 18);
      for (let k = 0; k < n; k += 2) g.lineBetween(x0 + ((x1 - x0) * k) / n, y0 + ((y1 - y0) * k) / n, x0 + ((x1 - x0) * (k + 1)) / n, y0 + ((y1 - y0) * (k + 1)) / n);
    }

    ZONES.forEach((z, i) => this.ile(z, i));

    // autres modes, à droite (verrouillés pour l'instant) ; cachés quand la fenêtre d'une zone est ouverte
    if (!this.ouverte) MODES.forEach(([nom, img, msg, icone], i) => {
      const x = W - 86, y = 112 + i * 140, w = 148, h = 124;
      const ouvert = (nom === 'Brèche du jour' && brecheOuverte(j)) || (nom === 'Donjons' && DONJONS.some((d) => donjonOuvert(j, d)));
      const clic = () => {
        // Donjons (maquette « Donjons : » 2B) : un seul lieu, la liste des donjons à gauche et leurs niveaux à droite, comme Cairos
        if (nom === 'Donjons') return ouvert ? this.scene.start('donjons') : this.message(`Les donjons s'ouvrent quand ${nomZone(DONJONS[0].zone)} est fini en Normal.`);
        this.message(msg);
      };
      if (DESSINS.has(icone)) {
        // icône détourée posée sur la carte, nom en plaque dessous (comme les lieux de la carte du monde de SW)
        const yi = y + 6, ic = this.garder(this.add.image(x, yi, `zaap_${icone}`).setDepth(10));
        ic.setScale(Math.min(112 / ic.width, 100 / ic.height));
        if (!ouvert) ic.setTint(0x6a6a6a);
        this.tweens.add({ targets: ic, y: yi - 4, duration: 2000 + i * 250, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
        this.t(x, yi + 46, nom, 13, '#ffffff', true, 0.5, 0, 12).setBackgroundColor('rgba(8,14,11,0.9)').setPadding(10, 4, 10, 4);
        if (!ouvert) this.garder(this.add.image(x, yi, 'zaap_lock_big').setDisplaySize(30, 30).setDepth(12));
        this.garder(this.add.zone(x, y, w, h).setDepth(13).setInteractive({ useHandCursor: true })).on('pointerdown', clic);
        return;
      }
      const im = this.garder(this.add.image(x, y, `zaap_${img}`).setDisplaySize(w, h).setDepth(10));
      im.setCrop(im.width * 0.15, 0, im.width * 0.7, im.height);
      im.setDisplaySize(w / 0.7, h);
      if (!ouvert) im.setTint(0x555555);
      const cadre = this.garder(this.add.rectangle(x, y, w, h).setStrokeStyle(2, ouvert ? 0xb08a3a : 0x5d6f52).setDepth(11).setInteractive({ useHandCursor: true }));
      cadre.on('pointerdown', clic);
      this.garder(this.add.rectangle(x, y + h / 2 - 15, w, 30, 0x080e0b, 0.88).setDepth(11));
      this.t(x, y + h / 2 - 25, nom, 13, '#ffffff', true, 0.5, 0, 12);
      if (!ouvert) this.garder(this.add.image(x, y - 12, 'zaap_lock_big').setDisplaySize(30, 30).setDepth(12));
    });

    // Continuer : le prochain stage à gagner (idée 9)
    const p = prochainStage(j);
    if (p && !this.ouverte) {
      const s = stage(p), z = ZONES.find((x) => x.id === s.zone)!;
      const b = bouton(this, W - 250, H - 44, 240, 54, `Continuer ▸`, true, () => this.ouvrirZone(z, s.dif, s.numero - 1), 1001);
      this.garder(b.fond); this.garder(b.t);
      this.t(W - 250, H - 84, `${z.nom} · stage ${s.numero} · ${DIFFICULTES[s.dif]}`, 12, '#ffe08a', true, 0.5, 0, 1001)
        .setBackgroundColor('rgba(8,14,11,0.8)').setPadding(8, 3, 8, 3);
    }

    // Premier passage : Ganymède montre où toucher (idée 13)
    if (!this.vu('tuto:zaap')) {
      const [x, y, w] = ILES[0];
      this.bulle('Touche Astrub pour choisir ton premier combat.', 40, y - 150);
      this.fleche(x + 30, y - w * 0.3 - 30);
    }
  }

  private ile(z: Zone, i: number) {
    const j = this.joueur;
    const [x, y, w] = ILES[i], h = w * 0.58;
    const ouverte = zoneOuverte(j, z);
    const flot = this.garder(this.add.container(x, y).setDepth(20 + i));
    const dessin = DESSINS.has(`ile_${z.id}`);
    let im: Phaser.GameObjects.Image;
    if (dessin) {
      // île flottante dessinée (détourée), posée au-dessus de son nom
      im = this.add.image(0, 0, `zaap_ile_${z.id}`);
      im.setScale(Math.min((w * 1.2) / im.width, (w * 0.9) / im.height));
      im.y = h / 2 + 50 - im.displayHeight / 2; // la pointe de la roche passe sous le nom
      flot.add(im);
    } else {
      // roche sous l'île, puis le dessus (image de la zone dans un ovale)
      const roche = this.add.graphics();
      roche.fillStyle(0x6b5538).fillPoints([{ x: -w * 0.42, y: 0 }, { x: w * 0.42, y: 0 }, { x: w * 0.26, y: h * 0.45 }, { x: w * 0.08, y: h * 0.62 }, { x: 0, y: h * 0.9 }, { x: -w * 0.1, y: h * 0.6 }, { x: -w * 0.28, y: h * 0.42 }], true);
      roche.fillStyle(0x4a3a26).fillPoints([{ x: 0, y: h * 0.1 }, { x: w * 0.3, y: h * 0.12 }, { x: w * 0.08, y: h * 0.62 }, { x: 0, y: h * 0.9 }], true);
      // dessus de l'île : l'image découpée en ovale dans un canevas (bord lissé, contrairement à un masque)
      im = this.add.image(0, 0, ovale(this, `zaap_${z.image}`, w, h)).setDisplaySize(w, h);
      const bord = this.add.graphics().lineStyle(3, 0xfff0be, 0.55).strokeEllipse(0, 0, w, h);
      flot.add([roche, im, bord]);
    }
    if (!ouverte) im.setTint(0x6a6a6a);
    // brume sur les zones pas encore découvertes (idée 12)
    if (!ouverte) {
      const brume = this.add.graphics();
      for (let k = 0; k < 7; k++) brume.fillStyle(0xdfe8ee, 0.22).fillEllipse((k - 3) * w * 0.12, Math.sin(k) * h * 0.12, w * 0.7, h * 0.55);
      flot.add([brume, this.add.image(0, -4, 'zaap_lock_big').setDisplaySize(34, 34)]);
      this.tweens.add({ targets: brume, x: 10, duration: 3000, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    } else if (this.voir(`brume:${z.id}`) && i > 0) {
      // la brume se lève la première fois
      const brume = this.add.graphics();
      for (let k = 0; k < 7; k++) brume.fillStyle(0xdfe8ee, 0.35).fillEllipse((k - 3) * w * 0.12, Math.sin(k) * h * 0.12, w * 0.7, h * 0.55);
      flot.add(brume);
      this.tweens.add({ targets: brume, alpha: 0, scale: 1.6, duration: 1800, ease: 'Cubic.easeOut' });
    }
    // l'île flotte (idée 4)
    this.tweens.add({ targets: flot, y: y - 6, duration: 2200 + i * 300, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    // nom, avancée, runes
    // choisie : entourée de jaune, comme SW
    if (this.ouverte === z && dessin && im.preFX) {
      // île dessinée : halo jaune autour de sa silhouette
      const halo = im.preFX.addGlow(0xffd35a, 6, 0, false, 0.1, 12);
      this.tweens.add({ targets: halo, outerStrength: 2.5, duration: 600, yoyo: true, repeat: -1 });
    } else if (this.ouverte === z) {
      const sel = this.add.graphics().lineStyle(5, 0xffd35a, 1).strokeEllipse(0, 0, w + 14, h + 14);
      flot.add(sel);
      this.tweens.add({ targets: sel, alpha: 0.45, duration: 600, yoyo: true, repeat: -1 });
    }
    // nom et trois étoiles (une par difficulté finie), comme SW
    this.t(x, y + h / 2 + 34, z.nom, 15, '#ffffff', true, 0.5, 0, 40).setBackgroundColor('rgba(8,14,11,0.9)').setPadding(12, 5, 12, 5);
    if (ouverte) [0, 1, 2].forEach((d) => this.t(x - 22 + d * 22, y + h / 2 + 74, '★', 20, zoneFinie(j, z, d) ? '#ffd35a' : '#3a4440', true, 0.5, 0.5, 40).setStroke('#1a1206', 3));
    else this.t(x, y + h / 2 + 66, z.stages.length ? 'Verrouillée' : 'Bientôt', 11, '#c9cfc4', false, 0.5, 0, 40);
    if (ouverte && !this.vu(`zone:${z.id}`)) this.nouveau(x + w / 2 - 10, y - h / 2 + 6, 41);
    // récompense de la zone (7A) ; dans la fenêtre quand elle est ouverte
    if (!this.ouverte && ouverte && z.recompense && !j.recompensesZones.includes(z.id)) {
      const ry = y + h / 2 + 104;
      this.garder(this.add.rectangle(x, ry, 250, 46, 0x080e0b, 0.9).setStrokeStyle(1.5, 0xb08a3a).setDepth(40));
      const p = portrait(this, z.recompense.id, x - 100, ry, 36, true, false, 41);
      this.garder(p.sp); this.calque.push(p.masque);
      this.t(x - 76, ry - 15, `Finir ${z.nom} (Normal) :`, 11, '#c9cfc4', false, 0, 0, 41);
      this.t(x - 76, ry + 1, `${fiche(z.recompense.id).nom} ${'★'.repeat(z.recompense.etoiles)}`, 13, OR, true, 0, 0, 41);
    }
    const zoneClic = this.garder(this.add.zone(x, y, w, h + 40).setDepth(45).setInteractive({ useHandCursor: true }));
    zoneClic.on('pointerdown', () => {
      if (!ouverte) return this.message(z.stages.length ? `Finis d'abord ${ZONES[i - 1].nom} en Normal.` : `${z.nom} arrive bientôt.`);
      this.ouvrirZone(z, this.ouverte === z ? this.dif : 0);
    });
  }

  private nouveau(x: number, y: number, prof: number) {
    const t = this.t(x, y, 'Nouveau !', 12, '#ffffff', true, 0.5, 0.5, prof).setBackgroundColor('#e8673f').setPadding(8, 3, 8, 3);
    this.tweens.add({ targets: t, scale: 1.12, duration: 600, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  }

  private bulle(s: string, x: number, y: number) {
    const tx = this.t(x, y, `Ganymède\n${s}`, 14, '#ffffff', false, 0, 0.5, 3000);
    tx.setWordWrapWidth(260).setBackgroundColor('rgba(12,20,16,0.95)').setPadding(14, 10, 14, 10);
    this.garder(this.add.rectangle(tx.x + tx.width / 2, tx.y, tx.width, tx.height).setStrokeStyle(2, 0xb08a3a).setDepth(3000));
  }

  private fleche(x: number, y: number) {
    const f = this.t(x, y, '▼', 34, OR, true, 0.5, 0.5, 3001).setStroke('#3a2410', 5);
    this.tweens.add({ targets: f, y: y + 12, duration: 500, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  }

  private ouvrirZone(z: Zone, dif: number, _n?: number) {
    this.zone = z; this.dif = dif; this.ouverte = z;
    this.dessiner();
  }

  // ───────────── la fenêtre de la zone (comme SW) ─────────────

  private fenetre() {
    const j = this.joueur, z = this.zone;
    const fx = 744, fy = 62, fl = W - fx - 14, fh = H - fy - 12, P = 900;
    this.garder(this.add.rectangle(fx, fy, fl, fh, 0x0a100d, 0.96).setOrigin(0).setStrokeStyle(2, 0xb08a3a).setDepth(P).setInteractive());
    // image de la zone en bandeau
    const im = this.garder(this.add.image(fx + fl / 2, fy + 46, z.bandeau && this.textures.exists(`zaapb_${z.id}`) ? `zaapb_${z.id}` : `zaap_${z.image}`).setDepth(P + 1));
    im.setScale(Math.max((fl - 4) / im.width, 88 / im.height));
    im.setCrop((im.width - (fl - 4) / im.scaleX) / 2, (im.height - 88 / im.scaleY) / 2, (fl - 4) / im.scaleX, 88 / im.scaleY);
    this.garder(this.add.rectangle(fx + 2, fy + 2, fl - 4, 88, 0x000000, 0.35).setOrigin(0).setDepth(P + 1));
    this.t(fx + 20, fy + 30, z.nom, 22, '#ffffff', true, 0, 0.5, P + 2).setStroke('#0a100d', 4);
    this.t(fx + 20, fy + 62, `Runes d'${z.runes}  ·  ${stagesFinis(j, z, this.dif)} / 7 en ${DIFFICULTES[this.dif]}`, 13, '#ffe08a', true, 0, 0.5, P + 2).setStroke('#0a100d', 3);
    const bi = bouton(this, fx + fl - 132, fy + 30, 96, 34, 'Infos', false, () => this.infos(), P + 3);
    bi.t.setFontSize(14); this.garder(bi.fond); this.garder(bi.t);
    const bf = bouton(this, fx + fl - 40, fy + 30, 40, 34, '✕', false, () => { this.ouverte = null; this.dessiner(); }, P + 3);
    this.garder(bf.fond); this.garder(bf.t);
    if (this.voir(`zone:${z.id}`) && z.texte) this.bulle(z.texte, 30, 600);

    // Normal / Difficile / Enfer
    DIFFICULTES.forEach((d, k) => {
      const ok = difficulteOuverte(j, z, k), l = (fl - 40) / 3, x = fx + 20 + k * (l + 0) + l / 2;
      const b = bouton(this, x, fy + 122, l - 8, 38, `${ok ? '' : '🔒 '}${d}`, k === this.dif, () => {
        if (!ok) return this.message(`${d} s'ouvre quand ${z.nom} est finie en ${DIFFICULTES[k - 1]} (comme SW).`);
        this.voir(`dif:${z.id}@${k}`);
        this.dif = k; this.dessiner();
      }, P + 3);
      b.t.setFontSize(15); this.garder(b.fond); this.garder(b.t);
      if (!ok) { b.fond.setAlpha(0.5); b.t.setAlpha(0.6); }
      if (ok && k > 0 && !this.vu(`dif:${z.id}@${k}`)) this.nouveau(x + l / 2 - 24, fy + 104, P + 5);
    });

    // les 7 stages : nom, ennemis, CLEAR, GO
    z.stages.forEach((id, n) => {
      const s = stage(cleStage(id, this.dif)), y = fy + 150 + n * 64;
      const ok = stageOuvert(j, z, n, this.dif), fait = j.stagesFinis.includes(s.id), suivant = ok && !fait;
      const f = this.garder(this.add.graphics().setDepth(P + 1));
      f.fillStyle(suivant ? 0x24301f : n % 2 ? 0x141d18 : 0x18231d, ok ? 1 : 0.6).fillRoundedRect(fx + 14, y, fl - 28, 58, 8);
      if (suivant) f.lineStyle(2, 0xb9e61c, 1).strokeRoundedRect(fx + 14, y, fl - 28, 58, 8);
      this.garder(this.add.image(fx + 40, y + 29, n === 6 ? 'zaap_mapItemBoss_2' : 'zaap_mapItemFight_2').setDisplaySize(n === 6 ? 30 : 26, n === 6 ? 34 : 30).setDepth(P + 2).setAlpha(ok ? 1 : 0.4));
      this.t(fx + 62, y + 15, `${n + 1}. ${s.nom}`, 15, ok ? '#ffffff' : '#6f7a6c', true, 0, 0.5, P + 2);
      // portraits des ennemis (chacun une fois), le boss entouré de rouge
      const vus = new Map<string, { etoiles: number; niveau: number; boss: boolean }>();
      s.vagues.forEach((v, k) => v.forEach((e, i) => {
        const boss = k === s.vagues.length - 1 && i === s.boss;
        if (!vus.has(e.id) || boss) vus.set(e.id, { etoiles: e.etoiles, niveau: e.niveau, boss });
      }));
      [...vus.entries()].slice(0, 6).forEach(([eid, e], k) => {
        const x = fx + 74 + k * 32, yy = y + 40;
        this.garder(this.add.circle(x, yy, 14, 0x1d2a20).setStrokeStyle(e.boss ? 3 : 1.5, e.boss ? 0xff3a20 : COULEUR[fiche(eid).element as Element]).setDepth(P + 2).setAlpha(ok ? 1 : 0.5));
        const p = portrait(this, eid, x, yy, 28, true, true, P + 3);
        this.garder(p.sp); this.calque.push(p.masque);
        if (!ok) p.sp.setAlpha(0.4);
      });
      if (fait) {
        const c = this.t(fx + fl - 196, y + 29, 'CLEAR', 17, '#ffd35a', true, 0.5, 0.5, P + 3).setAngle(-8).setStroke('#6b3d08', 4);
        this.garder(this.add.rectangle(c.x, c.y, c.width + 14, c.height).setStrokeStyle(2.5, 0xffd35a, 0.9).setAngle(-8).setDepth(P + 3));
      } else if (!ok) this.t(fx + fl - 196, y + 29, '🔒', 18, '#6f7a6c', false, 0.5, 0.5, P + 2);
      const go = bouton(this, fx + fl - 82, y + 29, 112, 42, 'GO', ok, () => this.go(s.id, ok, s.cout), P + 3);
      go.t.setFontSize(17); this.garder(go.fond); this.garder(go.t);
      for (const o of coutBouton(this, go, s.cout)) { this.garder(o); if (!ok) o.setAlpha(0.5); }
      if (!ok) { go.fond.setAlpha(0.5); go.t.setAlpha(0.6); }
    });

    // récompense de la zone (7A)
    const ry = fy + fh - 28;
    if (z.recompense && !j.recompensesZones.includes(z.id) && this.dif === 0) {
      const p = portrait(this, z.recompense.id, fx + 36, ry, 32, true, false, P + 3);
      this.garder(p.sp); this.calque.push(p.masque);
      this.t(fx + 60, ry, `Finis ${z.nom} en Normal : ${fiche(z.recompense.id).nom} ${'★'.repeat(z.recompense.etoiles)} t'attend !`, 13, OR, true, 0, 0.5, P + 2);
    } else this.t(fx + 20, ry, 'Touche « GO » pour préparer ton équipe.', 12.5, '#93a89b', false, 0, 0.5, P + 2);

    // premier combat : Ganymède montre le premier GO (idée 13)
    if (!this.vu('tuto:zaap')) { this.bulle('Touche « GO » sur le stage 1 pour préparer ton premier combat.', 380, 300); this.fleche(fx + fl - 82, fy + 132); }
  }

  private go(cle: string, ok: boolean, cout: number) {
    if (!ok) return this.message('Gagne d\'abord le stage d\'avant.');
    if (energie(this.joueur, Date.now()) < cout) return this.message(`Pas assez d'énergie : il en faut ${cout}. Elle revient d'elle-même, 1 toutes les 5 minutes.`);
    this.voir('tuto:zaap');
    this.scene.start('preparation', { stage: cle });
  }

  /** « Infos » de la zone, comme SW : la rune de la zone (set et effet), ses chances par difficulté, les monstres qui tombent. */
  private infos() {
    const z = this.zone, objets: Phaser.GameObjects.GameObject[] = [];
    const o = <T extends Phaser.GameObjects.GameObject>(x: T): T => { objets.push(x); return x; };
    const fermer = () => objets.forEach((x) => x.destroy());
    const P = 4000, cx = W / 2, fx = cx - 320, fy = 120;
    o(this.add.rectangle(0, 0, W, H, 0x000000, 0.6).setOrigin(0).setDepth(P).setInteractive()).on('pointerdown', fermer);
    o(this.add.rectangle(fx, fy, 640, 480, 0x0a100d, 0.98).setOrigin(0).setStrokeStyle(2, 0xb08a3a).setDepth(P + 1).setInteractive());
    o(texte(this, cx, fy + 30, `${z.nom} · Infos`, 20, '#ffffff', true, 0.5, 0.5).setDepth(P + 2));
    const bf = bouton(this, fx + 610, fy + 30, 40, 34, '✕', false, fermer, P + 3); o(bf.fond); o(bf.t);
    const set = setDeZone(z);
    if (set) {
      if (this.textures.exists('rune_set_iop')) o(this.add.image(fx + 60, fy + 92, `rune_set_${set}`).setDisplaySize(48, 48).setDepth(P + 2));
      o(texte(this, fx + 96, fy + 80, `Rune de la zone : ${SETS[set].dieu} · ${SETS[set].nom} (${SETS[set].pieces} pièces)`, 15, '#ffffff', true, 0, 0.5).setDepth(P + 2));
      o(texte(this, fx + 96, fy + 104, SETS[set].effet, 13, '#d9b3ff', false, 0, 0.5).setDepth(P + 2));
    }
    // chances de rune par difficulté
    o(texte(this, fx + 40, fy + 150, 'Difficulté', 13, OR, true, 0, 0.5).setDepth(P + 2));
    o(texte(this, fx + 220, fy + 150, 'Rune', 13, OR, true, 0, 0.5).setDepth(P + 2));
    o(texte(this, fx + 420, fy + 150, 'Étoiles', 13, OR, true, 0, 0.5).setDepth(P + 2));
    RUNES_ZONE.forEach((r, k) => {
      const y = fy + 182 + k * 30;
      o(this.add.rectangle(fx + 30, y, 580, 28, k % 2 ? 0x141d18 : 0x18231d).setOrigin(0, 0.5).setDepth(P + 1));
      o(texte(this, fx + 40, y, DIFFICULTES[k], 14, '#ffffff', true, 0, 0.5).setDepth(P + 2));
      o(texte(this, fx + 220, y, `${r.chance} % par victoire`, 14, '#e9efe6', false, 0, 0.5).setDepth(P + 2));
      o(texte(this, fx + 420, y, `${r.min} à ${r.min + 2}★`, 14, '#e9efe6', false, 0, 0.5).setDepth(P + 2));
    });
    // monstres qui tombent
    o(texte(this, fx + 40, fy + 290, `Monstres qui peuvent tomber (${CHANCE_MONSTRE} % par victoire)`, 13, OR, true, 0, 0.5).setDepth(P + 2));
    const ids = [...new Set(z.stages.flatMap((id) => stage(id).ennemis.map((e) => e.id)))];
    ids.slice(0, 14).forEach((id, k) => {
      const x = fx + 64 + (k % 7) * 84, y = fy + 340 + Math.floor(k / 7) * 76;
      const p = portrait(this, id, x, y, 50, true, false, P + 3); o(p.sp); o(p.masque);
      o(texte(this, x, y + 36, fiche(id).nom, 10, '#c9cfc4', false, 0.5, 0.5).setDepth(P + 2).setWordWrapWidth(80).setAlign('center'));
    });
  }
}
