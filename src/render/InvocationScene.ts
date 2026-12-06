import Phaser from 'phaser';
import { bandeauPierre, carteMonstre, chargerIdentite, decorVivant, eclatEntree, etiquetteNouveau, etoiles, VERT } from './identite';
import { charger, sauver } from './sauvegarde';
import type { Joueur } from '../sim/joueur';
import {
  FRAGMENTS_TRANSCENDANCE, ORDRE_PIERRES, PIERRES, assemblerTranscendante, invoquer, nombre, refus,
  type Invoque, type Pierre,
} from '../sim/invocation';
import { fiche, monstreCombat } from '../sim/fiches';
import { noterMission } from '../sim/missions';
import { LOOKS } from './looks';
import { creerAnimations } from './animations';
import { chargerCercle, creerCercle, type Cercle } from './cercleInvocation';
import { DORE, STYLES, VIOLET, jouerInvocation, lumiere, momentLegendaire, type Invocation, type StyleInvocation } from './effetsInvocation';
import { COULEUR, H, NOM_ELEMENT, NOM_TYPE, OR, POLICE, W, bouton, chargerUi, fmt, hex, monstreEnPied, poseNette, panneau, texte, texteLeader, plaqueRessource } from './ui';

/**
 * Cercle d'invocation (maquette « Invocation : » 1A 2B 3A 4 (les trois) 5A 6A 7A 8A 9A, 6 déc. 2026).
 * Dalle de pierre gravée à gauche (glyphes des Douze qui s'allument), pierres dans une fenêtre à droite ;
 * effet A, B ou C au choix pendant l'essai (pastilles en haut à gauche) ; la lumière monte du bleu au violet puis à l'or ;
 * le monstre sort en silhouette puis prend ses couleurs ; moment « LÉGENDAIRE » pour un 5★ ;
 * ×10 : dix cartes face cachée qui se retournent une à une ; fiche en médaillon de pierre avec « Invoquer à nouveau ».
 */
const COULEUR_PIERRE: Record<Pierre, number> = {
  ame: 0x8fd3ff, parfaite: 0xc58cff, feu: 0xff8a4a, eau: 0x4aa3e8, air: 0x6fcf5a, lumiere: 0xffe08a, legendaire: 0xffc02a, transcendante: 0xff6ad5,
};
const CX = 430, CY = 368, RAYON = 226;
const PX = 866, PL = 394, PY = 62, PH = 644;
const CLE_STYLE = 'arene-des-douze:effetInvocation';
const lireStyle = (): StyleInvocation => { try { const s = localStorage.getItem(CLE_STYLE); return STYLES.includes(s as StyleInvocation) ? s as StyleInvocation : 'C'; } catch { return 'C'; } };

export class InvocationScene extends Phaser.Scene {
  private joueur!: Joueur;
  private pierre: Pierre = 'ame';
  private calque: Phaser.GameObjects.GameObject[] = [];
  private etat: 'repos' | 'anim' | 'resultat' = 'repos';
  private avis?: Phaser.GameObjects.Container;
  private cercle!: Cercle;
  private enCours?: Invocation;
  private style: StyleInvocation = 'C';

  constructor() { super('invocation'); }

  init() { this.joueur = charger(); this.etat = 'repos'; this.calque = []; this.enCours = undefined; this.style = lireStyle(); }

  preload() {
    chargerUi(this, []);
    chargerIdentite(this);
    chargerCercle(this);
  }

  create() {
    for (const p of ORDRE_PIERRES) this.texturePierre(p);
    decorVivant(this, CX).teinter(VERT);
    bandeauPierre(this, 'Incarnam', () => this.etat !== 'anim' && this.scene.start('ile'));
    texte(this, W / 2, 25, 'Cercle d\'invocation', 21, '#eef2e4', true, 0.5, 0.5).setDepth(2001);
    this.cercle = creerCercle(this, CX, CY, RAYON);
    this.dessiner();
  }

  update(_t: number, dms: number) { this.cercle?.maj(dms / 1000); }

  // ───────────── outils ─────────────

  private garder<T extends Phaser.GameObjects.GameObject>(o: T): T { this.calque.push(o); return o; }
  private tous(os: Phaser.GameObjects.GameObject[]) { for (const o of os) this.calque.push(o); return os; }
  private t(x: number, y: number, s: string, taille = 14, couleur = '#e9efe6', gras = false, ox = 0.5, oy = 0, prof = 1000) {
    return this.garder(texte(this, x, y, s, taille, couleur, gras, ox, oy).setDepth(prof));
  }
  private vider() { for (const o of this.calque) o.destroy(); this.calque = []; }
  private btn<B extends { fond: Phaser.GameObjects.GameObject; t: Phaser.GameObjects.GameObject }>(b: B): B { this.garder(b.fond); this.garder(b.t); return b; }

  /** Coût en kamas sous le libellé d'un bouton (vraie icône). */
  private cout(x: number, y: number, n: number, couleur: string) {
    const tx = this.t(0, y, fmt(n), 12.5, couleur, true, 0, 0.5, 1003);
    const ic = 16, large = ic + 4 + tx.width, x0 = x - large / 2;
    this.garder(this.add.image(x0 + ic / 2, y, 'icone_kama').setDisplaySize(ic, ic).setDepth(1003));
    tx.setX(x0 + ic + 4);
  }

  // ───────────── écran au repos ─────────────

  private dessiner() {
    this.vider();
    const j = this.joueur;
    this.garder(plaqueRessource(this, W - 18, 8, 'icone_kama', fmt(j.kamas), '#ffe08a', 1, 2001).c);
    if (this.etat === 'anim') return;
    // collection, en haut à gauche
    const plein = j.monstres.length >= j.places;
    this.garder(this.add.graphics().setDepth(999).fillStyle(0x10130d, 0.8).fillRoundedRect(16, 66, 150, 30, 8).lineStyle(1.2, 0x5d6f52).strokeRoundedRect(16, 66, 150, 30, 8));
    this.t(28, 81, 'Monstres', 13, '#9fb3a6', true, 0, 0.5);
    this.t(156, 81, `${j.monstres.length} / ${j.places}`, 14, plein ? '#ff9b7a' : '#ffffff', true, 1, 0.5);
    this.choixStyle();
    if (this.etat === 'resultat') return;

    this.cercle.teinter(VERT); this.cercle.intensite(0.35); this.cercle.eteindreGlyphes();
    this.listePierres();
    // la pierre choisie flotte au-dessus de la cuvette
    const p = this.pierre, n = nombre(j, p);
    const lueur = this.garder(this.add.image(CX, CY, 'cercle:doux').setTint(COULEUR_PIERRE[p]).setBlendMode(Phaser.BlendModes.ADD).setDisplaySize(170, 170).setAlpha(0.55).setDepth(8));
    const ombre = this.garder(this.add.ellipse(CX, CY + 26, 60, 16, 0x000000, 0.45).setDepth(8));
    const gemme = this.garder(this.add.image(CX, CY - 8, `pierre_${p}`).setDisplaySize(84, 84).setDepth(9).setAlpha(n ? 1 : 0.5));
    this.tweens.add({ targets: gemme, y: CY - 22, duration: 1500, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    this.tweens.add({ targets: ombre, scaleX: 0.8, alpha: 0.3, duration: 1500, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    this.tweens.add({ targets: lueur, alpha: 0.85, duration: 1500, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    // nom et chances de la pierre, au-dessus du cercle
    this.t(CX, 92, `${PIERRES[p].nom}`, 19, '#ffffff', true, 0.5, 0.5, 1001);
    this.t(CX, 119, PIERRES[p].chances.map(([e, c]) => `${e}★ ${String(c).replace('.', ',')} %`).join('    '), 13, '#c9d4bd', false, 0.5, 0.5, 1001);

    const essai = (k: number) => {
      const r = refus(this.joueur, p, k);
      if (r === 'pierres') return this.message(nombre(this.joueur, p) ? `Il te faut ${k} ${PIERRES[p].nom.toLowerCase()}s.` : `Tu n'as pas de ${PIERRES[p].nom.toLowerCase()}.`);
      if (r === 'kamas') return this.message(`Il te faut ${fmt(PIERRES[p].cout * k)} kamas.`);
      if (r === 'places') return this.message('Ta collection est pleine : sers-toi de monstres au Cercle d\'amélioration (nourrir ou évoluer).');
      this.lancer(k);
    };
    const b1 = this.btn(bouton(this, CX - 125, H - 58, 230, 58, 'Invoquer', true, () => essai(1), 1001));
    const b10 = this.btn(bouton(this, CX + 125, H - 58, 230, 58, 'Invoquer ×10', true, () => essai(10), 1001));
    for (const b of [b1, b10]) b.t.setY(b.t.y - 8);
    this.cout(CX - 125, H - 45, PIERRES[p].cout, '#2b3a0a');
    this.cout(CX + 125, H - 45, PIERRES[p].cout * 10, '#2b3a0a');
    if (refus(j, p, 1)) b1.griser();
    if (refus(j, p, 10)) b10.griser();
  }

  /** Essai des trois effets (maquette 4 : « un exemple de chaque ») ; le choix est gardé. */
  private choixStyle() {
    this.t(16, 112, 'Effet (essai)', 12, '#9fb3a6', true, 0, 0.5);
    STYLES.forEach((s, i) => {
      const x = 112 + i * 30, on = s === this.style;
      this.garder(this.add.graphics().setDepth(999).fillStyle(on ? 0x2f3a16 : 0x10130d, 0.9).fillRoundedRect(x - 12, 100, 24, 24, 6).lineStyle(1.5, on ? VERT : 0x5d6f52).strokeRoundedRect(x - 12, 100, 24, 24, 6));
      this.t(x, 112, s, 13, on ? '#d8ff5a' : '#c9d4bd', true, 0.5, 0.5, 1001);
      this.garder(this.add.zone(x, 112, 26, 26).setDepth(1002).setInteractive({ useHandCursor: true })).on('pointerdown', () => {
        if (this.etat === 'anim') return;
        this.style = s; try { localStorage.setItem(CLE_STYLE, s); } catch { /* rien */ }
        this.dessiner();
      });
    });
  }

  private listePierres() {
    const j = this.joueur;
    this.garder(panneau(this, PX, PY, PL, PH));
    this.t(PX + PL / 2, 92, 'Pierres d\'invocation', 17, '#ffe9b0', true, 0.5, 0.5, 1001);
    ORDRE_PIERRES.forEach((p, i) => {
      const y = 142 + i * 62, on = p === this.pierre, n = nombre(j, p);
      const g = this.garder(this.add.graphics().setDepth(1000));
      if (on) g.fillStyle(VERT, 0.16).fillRoundedRect(PX + 18, y - 31, PL - 36, 62, 10);
      g.fillGradientStyle(on ? 0x34401c : 0x1d221a, on ? 0x34401c : 0x1d221a, on ? 0x222a14 : 0x121510, on ? 0x222a14 : 0x121510, 1)
        .fillRoundedRect(PX + 22, y - 27, PL - 44, 54, 8)
        .lineStyle(on ? 2.5 : 1.2, on ? VERT : 0x3e4a36).strokeRoundedRect(PX + 22, y - 27, PL - 44, 54, 8);
      if (on) this.garder(this.add.image(PX + 58, y, 'cercle:doux').setTint(COULEUR_PIERRE[p]).setBlendMode(Phaser.BlendModes.ADD).setDisplaySize(80, 80).setAlpha(0.6).setDepth(1000));
      this.garder(this.add.image(PX + 58, y, `pierre_${p}`).setDisplaySize(50, 50).setDepth(1001).setAlpha(n ? 1 : 0.4));
      const ch = PIERRES[p].chances.map(([e]) => e);
      this.t(PX + 92, y - 11, PIERRES[p].nom, 14.5, n ? '#ffffff' : '#7d8a80', true, 0, 0.5, 1001);
      this.t(PX + 92, y + 11, `${ch[0]}${ch.length > 1 ? ` à ${ch[ch.length - 1]}` : ''}★  ·  ${PIERRES[p].elements.map((e) => NOM_ELEMENT[e]).join(', ')}`, 11.5, n ? '#a9bca0' : '#5f6a5c', false, 0, 0.5, 1001);
      // nombre dans une pastille
      const tn = this.t(PX + PL - 42, y, `${n}`, 16, n ? OR : '#5f6a5c', true, 0.5, 0.5, 1002);
      const lp = Math.max(36, tn.width + 16);
      this.garder(this.add.graphics().setDepth(1001).fillStyle(0x0b0d0a, 0.85).fillRoundedRect(PX + PL - 42 - lp / 2, y - 14, lp, 28, 14).lineStyle(1, n ? 0x8a6a2a : 0x3e4a36).strokeRoundedRect(PX + PL - 42 - lp / 2, y - 14, lp, 28, 14));
      this.garder(this.add.zone(PX + 22, y - 29, PL - 44, 58).setOrigin(0).setDepth(1003).setInteractive({ useHandCursor: true })).on('pointerdown', () => { this.pierre = p; this.dessiner(); });
    });
    // fragments de pierre transcendante, avec une jauge
    const yf = 142 + ORDRE_PIERRES.length * 62 - 4, f = Math.min(1, j.fragments / FRAGMENTS_TRANSCENDANCE);
    this.garder(this.add.image(PX + 44, yf, 'icone_fragment').setDisplaySize(30, 30).setDepth(1001));
    this.t(PX + 66, yf - 8, 'Fragments transcendants', 12, '#ffb6ec', true, 0, 0.5, 1001);
    this.t(PX + PL - 26, yf - 8, `${j.fragments} / ${FRAGMENTS_TRANSCENDANCE}`, 12, '#ffffff', true, 1, 0.5, 1001);
    this.garder(this.add.graphics().setDepth(1001).fillStyle(0x0b0d0a).fillRoundedRect(PX + 66, yf + 5, PL - 92, 9, 4.5).fillStyle(0xff6ad5).fillRoundedRect(PX + 66, yf + 5, Math.max(9, (PL - 92) * f), 9, 4.5));
    if (j.fragments >= FRAGMENTS_TRANSCENDANCE) {
      this.btn(bouton(this, PX + PL / 2, yf + 40, 240, 36, 'Assembler une pierre', false, () => { this.joueur = assemblerTranscendante(this.joueur); sauver(this.joueur); this.pierre = 'transcendante'; this.dessiner(); }, 1001));
    }
  }

  private message(s: string) {
    this.avis?.destroy();
    const tx = this.add.text(0, 0, s, { fontFamily: POLICE, fontSize: '15px', color: '#ffffff', wordWrap: { width: 520 }, align: 'center' }).setOrigin(0.5);
    const f = this.add.rectangle(0, 0, tx.width + 36, tx.height + 22, 0x0c1410, 0.94).setStrokeStyle(1.5, 0xb08a3a);
    const c = this.add.container(CX, H - 140, [f, tx]).setDepth(5000);
    this.avis = c;
    this.tweens.add({ targets: c, alpha: 0, delay: 2400, duration: 500, onComplete: () => c.destroy() });
  }

  /** Gemme dessinée, en secours si l'image de Mathis manque. */
  private texturePierre(p: Pierre) {
    const cle = `pierre_${p}`;
    if (this.textures.exists(cle)) return;
    const t = this.textures.createCanvas(cle, 64, 64)!;
    const c = t.context, col = hex(COULEUR_PIERRE[p]);
    const g = c.createLinearGradient(10, 6, 54, 60);
    g.addColorStop(0, '#ffffff'); g.addColorStop(0.35, col); g.addColorStop(1, '#141018');
    c.fillStyle = g; c.beginPath();
    c.moveTo(32, 4); c.lineTo(60, 26); c.lineTo(48, 60); c.lineTo(16, 60); c.lineTo(4, 26); c.closePath(); c.fill();
    c.strokeStyle = 'rgba(255,255,255,0.6)'; c.lineWidth = 2; c.stroke();
    t.refresh();
  }

  // ───────────── animation (4 : A, B ou C) ─────────────

  private lancer(n: number) {
    const p = this.pierre;
    const r = invoquer(this.joueur, p, n, Date.now() & 0x7fffffff);
    this.joueur = noterMission(r.joueur, 'invoquer', n, Date.now());
    sauver(this.joueur);
    this.etat = 'anim';
    this.dessiner();
    // planches des monstres invoqués, chargées pendant l'animation
    const ids = [...new Set(r.invoques.map((m) => m.id))];
    let pret = false;
    const finChargement = () => { for (const id of ids) if (this.textures.exists(LOOKS[id].atlas)) creerAnimations(this, LOOKS[id].atlas); pret = true; };
    chargerUi(this, ids);
    if (this.load.list.size) { this.load.once(Phaser.Loader.Events.COMPLETE, finChargement); this.load.start(); } else finChargement();

    const meilleur = Math.max(...r.invoques.map((m) => m.etoiles));
    const ip = ORDRE_PIERRES.indexOf(p);
    const fin = () => {
      this.enCours = undefined;
      const go = () => { this.etat = 'resultat'; this.resultat(r.invoques, n); };
      if (pret) go(); else this.load.once(Phaser.Loader.Events.COMPLETE, () => this.time.delayedCall(0, go));
    };
    this.enCours = jouerInvocation(this, {
      cercle: this.cercle, style: this.style, pierre: `pierre_${p}`, couleurPierre: COULEUR_PIERRE[p],
      depart: { x: PX + 58, y: 142 + ip * 62 }, meilleur, fin,
    });
    this.btn(bouton(this, W - 100, H - 44, 150, 44, 'Passer ▸▸', false, () => this.enCours?.passer(), 4100));
  }

  // ───────────── résultat ─────────────

  private resultat(inv: Invoque[], n: number) {
    this.dessiner();
    if (n === 1) this.resultatUn(inv[0]); else this.resultatDix(inv);
  }

  /** Un monstre : silhouette dans la lumière, éclat, couleurs (6A), étoiles une à une, fiche en médaillon à droite (9A). */
  private resultatUn(m: Invoque) {
    const f = fiche(m.id), lum = lumiere(m.etoiles), pieds = CY + 64;
    this.cercle.teinter(lum); this.cercle.intensite(0.55);
    for (let i = 0; i < 12; i++) this.cercle.glyphe(i, true);
    if (m.etoiles >= 5) this.tous(momentLegendaire(this, CX, CY - 20));
    const halo = this.garder(this.add.image(CX, CY - 10, 'cercle:doux').setTint(lum).setBlendMode(Phaser.BlendModes.ADD).setDisplaySize(330, 330).setAlpha(0.5).setDepth(1500));
    this.tweens.add({ targets: halo, alpha: 0.3, duration: 1200, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    // le monstre, en silhouette d'abord
    let silhouette = true;
    const sp = this.garder(monstreEnPied(this, m.id, CX, pieds, 1.5).setDepth(1600));
    let acteur: Phaser.GameObjects.Sprite | Phaser.GameObjects.Image = sp;
    const habiller = (o: Phaser.GameObjects.Sprite | Phaser.GameObjects.Image) => { if (silhouette) o.setTintFill(0x0b0d14); else o.clearTint(); };
    let kx = 1, ky = 1; // échelle finale du sprite (avant l'apparition)
    // la pose nette arrive après coup : elle se cale sur le sprite à sa taille finale, puis reprend l'apparition où elle en est
    const tard = () => this.time.delayedCall(0, () => {
      if (!sp.active || acteur !== sp) return;
      const sx = sp.scaleX, sy = sp.scaleY, a = sp.alpha;
      sp.setScale(kx, ky);
      const pose = poseNette(this, m.id, sp);
      sp.setScale(sx, sy);
      if (!pose) return;
      this.garder(pose);
      const px = pose.scaleX, py = pose.scaleY, avance = Math.min(1, sx / kx);
      pose.setScale(px * avance, py * avance).setAlpha(a);
      this.tweens.killTweensOf(sp);
      if (avance < 1 || a < 1) this.tweens.add({ targets: pose, scaleX: px, scaleY: py, alpha: 1, duration: 300, ease: 'Back.easeOut' });
      acteur = pose; habiller(pose);
    });
    const pose = poseNette(this, m.id, sp, tard);
    if (pose) { this.garder(pose); acteur = pose; }
    habiller(acteur);
    kx = acteur.scaleX; ky = acteur.scaleY;
    if (acteur !== sp) { kx = sp.scaleX; ky = sp.scaleY; }
    const fx = acteur.scaleX, fy = acteur.scaleY;
    acteur.setScale(fx * 0.3, fy * 0.3).setAlpha(0);
    this.tweens.add({ targets: acteur, scaleX: fx, scaleY: fy, alpha: 1, duration: 450, ease: 'Back.easeOut' });
    const contour = this.garder(this.add.image(CX, pieds - 90, 'cercle:doux').setTint(0xffffff).setBlendMode(Phaser.BlendModes.ADD).setDisplaySize(260, 300).setAlpha(0.8).setDepth(1590));
    this.time.delayedCall(950, () => {
      silhouette = false;
      if (acteur.active) habiller(acteur);
      if (sp.active && sp.visible) habiller(sp);
      eclatEntree(this, CX, pieds - 90, lum, 1700);
      this.tweens.add({ targets: contour, alpha: 0, duration: 500 });
      // étoiles qui s'allument une à une, sous ses pieds
      const ets = this.tous(etoiles(this, CX, pieds + 62, m.etoiles, 36, 0.5, 1700)) as Phaser.GameObjects.Image[];
      ets.forEach((e, i) => {
        e.setTint(0x3a3a3a).setAlpha(0.8);
        this.time.delayedCall(200 + i * 200, () => { if (!e.active) return; e.clearTint().setAlpha(1); const k = e.scale; e.setScale(k * 1.8); this.tweens.add({ targets: e, scale: k, duration: 260, ease: 'Back.easeOut' }); });
      });
      this.ficheDroite(m, f);
    });
  }

  /** Fenêtre de droite après une invocation simple (9A) : médaillon, nom, élément, leader, boutons. */
  private ficheDroite(m: Invoque, f: ReturnType<typeof fiche>) {
    const objs: Phaser.GameObjects.GameObject[] = [];
    const g = <T extends Phaser.GameObjects.GameObject>(o: T) => { objs.push(o); return this.garder(o); };
    g(panneau(this, PX, PY, PL, PH) as Phaser.GameObjects.GameObject);
    const xc = PX + PL / 2;
    for (const o of carteMonstre(this, m, f.element, xc, 210, 180, {})) g(o);
    if (m.nouveau) for (const o of etiquetteNouveau(this, xc + 70, 124, 1010)) g(o);
    g(texte(this, xc, 322, f.nom, 25, '#ffffff', true, 0.5, 0.5).setDepth(1001));
    g(texte(this, xc, 354, `${NOM_ELEMENT[f.element]}  ·  ${NOM_TYPE[f.type]}`, 15, hex(COULEUR[f.element]), true, 0.5, 0.5).setDepth(1001));
    const mc = monstreCombat(m.id);
    if (mc.leader) g(texte(this, xc, 386, `Leader : ${texteLeader(mc.leader)}`, 12.5, '#8fd3ff', true, 0.5, 0.5).setDepth(1001).setWordWrapWidth(PL - 50).setAlign('center'));
    g(texte(this, xc, 416, `${mc.sorts.length} sort${mc.sorts.length > 1 ? 's' : ''}`, 12.5, '#a9bca0', false, 0.5, 0.5).setDepth(1001));
    const voir = this.btn(bouton(this, xc, 476, PL - 80, 46, 'Voir la fiche', false, () => this.fiche(m.id), 1001));
    const p = this.pierre, peut = !refus(this.joueur, p, 1);
    const encore = this.btn(bouton(this, xc, 542, PL - 80, 58, 'Invoquer à nouveau', true, () => this.lancer(1), 1001));
    encore.t.setY(encore.t.y - 8);
    this.cout(xc, 555, PIERRES[p].cout, '#2b3a0a');
    if (!peut) encore.griser();
    this.t(xc, 590, `${PIERRES[p].nom} : ${nombre(this.joueur, p)}`, 12, '#a9bca0', false, 0.5, 0.5, 1001);
    const retour = this.btn(bouton(this, xc, 640, PL - 80, 46, 'Retour', false, () => this.repos(), 1001));
    objs.push(voir.fond, voir.t, encore.fond, encore.t, retour.fond, retour.t);
    for (const o of objs) if ('setAlpha' in o) (o as unknown as Phaser.GameObjects.Components.Alpha).setAlpha(0);
    this.tweens.add({ targets: objs, alpha: 1, duration: 350 });
  }

  /** Dix cartes face cachée qui se retournent une à une ; les 4★ et 5★ brillent avant (8A). */
  private resultatDix(inv: Invoque[]) {
    this.cercle.teinter(lumiere(Math.max(...inv.map((m) => m.etoiles)))); this.cercle.intensite(0.5);
    this.garder(this.add.image(CX, CY, 'cercle:doux').setTint(0x000000).setDisplaySize(1300, 900).setAlpha(0.7).setDepth(1400));
    const T = 128, pos = (i: number) => ({ x: CX + ((i % 5) - 2) * 150, y: 270 + Math.floor(i / 5) * 200 });
    this.textureDos();
    const retournees = new Set<number>();
    const minuteurs: Phaser.Time.TimerEvent[] = [];
    const dos: Phaser.GameObjects.Image[] = [];
    // eslint-disable-next-line prefer-const
    let tout: ReturnType<typeof bouton>;
    const retourner = (i: number, vite = false) => {
      if (retournees.has(i)) return;
      retournees.add(i);
      const m = inv[i], { x, y } = pos(i), d = dos[i], lum = lumiere(m.etoiles);
      const montrer = () => {
        d.destroy();
        const objs = this.tous(carteMonstre(this, m, fiche(m.id).element, x, y, T, { nouveau: m.nouveau, action: () => this.fiche(m.id) }));
        for (const o of objs) (o as unknown as Phaser.GameObjects.Components.Depth).setDepth?.((o as unknown as { depth: number }).depth + 500);
        if (m.etoiles >= 4) {
          const h = this.garder(this.add.image(x, y, 'cercle:doux').setTint(lum).setBlendMode(Phaser.BlendModes.ADD).setDisplaySize(T * 1.9, T * 1.9).setAlpha(0.6).setDepth(1450));
          this.tweens.add({ targets: h, alpha: 0.3, duration: 900, yoyo: true, repeat: -1 });
        }
        if (!vite) eclatEntree(this, x, y, lum, 1600);
        if (m.etoiles >= 5 && !vite) this.tous(momentLegendaire(this, x, y, 0.45));
        if (retournees.size === inv.length) { if (tout.fond.active) { tout.fond.destroy(); tout.t.destroy(); } this.recapDix(inv); }
      };
      if (vite) return montrer();
      this.tweens.add({ targets: d, scaleX: 0, duration: 130, ease: 'Quad.easeIn', onComplete: montrer });
    };
    inv.forEach((_m, i) => {
      const { x, y } = pos(i);
      const d = this.garder(this.add.image(x, y, 'dos_carte').setDisplaySize(T, T).setDepth(1500).setAlpha(0));
      dos.push(d);
      d.setInteractive({ useHandCursor: true }).on('pointerdown', () => retourner(i));
      this.tweens.add({ targets: d, alpha: 1, y: { from: y + 30, to: y }, duration: 260, delay: i * 50, ease: 'Back.easeOut' });
    });
    // l'ordre : une carte toutes les 300 ms, les rares brillent d'abord (et prennent plus de temps)
    let t = 700;
    inv.forEach((m, i) => {
      const { x, y } = pos(i);
      if (m.etoiles >= 4) {
        const lum = m.etoiles >= 5 ? DORE : VIOLET;
        minuteurs.push(this.time.delayedCall(t, () => {
          if (retournees.has(i)) return;
          const h = this.garder(this.add.image(x, y, 'cercle:doux').setTint(lum).setBlendMode(Phaser.BlendModes.ADD).setDisplaySize(T * 1.2, T * 1.2).setAlpha(0).setDepth(1501));
          this.tweens.add({ targets: h, alpha: 1, displayWidth: T * 2.2, displayHeight: T * 2.2, duration: 330, yoyo: true, repeat: 1, onComplete: () => h.destroy() });
          if (dos[i].active) this.tweens.add({ targets: dos[i], angle: { from: -3, to: 3 }, duration: 55, yoyo: true, repeat: 9, onComplete: () => dos[i].active && dos[i].setAngle(0) });
        }));
        t += m.etoiles >= 5 ? 1300 : 800;
      }
      minuteurs.push(this.time.delayedCall(t, () => retourner(i)));
      t += 300;
    });
    tout = this.btn(bouton(this, CX, H - 50, 230, 46, 'Tout retourner', false, () => { for (const mm of minuteurs) mm.remove(); inv.forEach((_, i) => retourner(i, true)); }, 1600));
  }

  private recapDix(inv: Invoque[]) {
    const xc = PX + PL / 2;
    this.garder(panneau(this, PX, PY, PL, PH));
    this.t(xc, 96, '10 invocations', 20, '#ffe9b0', true, 0.5, 0.5, 1001);
    let y = 150;
    for (const e of [5, 4, 3, 2, 1]) {
      const k = inv.filter((m) => m.etoiles === e).length;
      if (!k) continue;
      this.tous(etoiles(this, PX + 50, y, e, 22, 0, 1001));
      this.t(PX + PL - 40, y, `× ${k}`, 18, e >= 5 ? '#ffd23a' : e === 4 ? '#d2a8ff' : '#ffffff', true, 1, 0.5, 1001);
      y += 40;
    }
    const nouveaux = inv.filter((m) => m.nouveau).length;
    if (nouveaux) this.t(xc, y + 14, `${nouveaux} nouveau${nouveaux > 1 ? 'x' : ''} monstre${nouveaux > 1 ? 's' : ''} dans la collection`, 13, '#ffb08a', true, 0.5, 0.5, 1001);
    this.t(xc, y + 46, 'Touche une carte pour voir le monstre', 12, '#9fb3a6', false, 0.5, 0.5, 1001);
    const p = this.pierre;
    const encore = this.btn(bouton(this, xc, 542, PL - 80, 58, 'Invoquer à nouveau ×10', true, () => this.lancer(10), 1001));
    encore.t.setY(encore.t.y - 8);
    this.cout(xc, 555, PIERRES[p].cout * 10, '#2b3a0a');
    if (refus(this.joueur, p, 10)) encore.griser();
    this.t(xc, 590, `${PIERRES[p].nom} : ${nombre(this.joueur, p)}`, 12, '#a9bca0', false, 0.5, 0.5, 1001);
    this.btn(bouton(this, xc, 640, PL - 80, 46, 'Retour', false, () => this.repos(), 1001));
  }

  private repos() { this.etat = 'repos'; this.dessiner(); }

  /** Dos de carte : médaillon de pierre avec le glyphe du cercle. */
  private textureDos() {
    if (this.textures.exists('dos_carte')) return;
    const T = 256, t = this.textures.createCanvas('dos_carte', T, T)!, c = t.getContext();
    const rr = (x: number, y: number, w: number, h: number, r: number) => { c.beginPath(); c.roundRect(x, y, w, h, r); };
    let g: CanvasGradient = c.createLinearGradient(0, 0, 0, T); g.addColorStop(0, '#687160'); g.addColorStop(1, '#2b3026');
    rr(2, 2, T - 4, T - 4, 32); c.fillStyle = g; c.fill(); c.lineWidth = 3; c.strokeStyle = '#10130d'; c.stroke();
    rr(7, 7, T - 14, T - 14, 28); c.lineWidth = 3; c.strokeStyle = 'rgba(160,172,140,.55)'; c.stroke();
    g = c.createRadialGradient(T / 2, T / 2, 4, T / 2, T / 2, T * 0.55); g.addColorStop(0, '#2e3a1c'); g.addColorStop(1, '#151a10');
    rr(20, 20, T - 40, T - 40, 18); c.fillStyle = g; c.fill(); c.lineWidth = 5; c.strokeStyle = '#10130d'; c.stroke();
    c.strokeStyle = 'rgba(185,230,28,.75)'; c.lineWidth = 3;
    for (const r of [78, 62, 26]) { c.beginPath(); c.arc(T / 2, T / 2, r, 0, Math.PI * 2); c.stroke(); }
    for (const d of [-Math.PI / 2, Math.PI / 2]) {
      c.beginPath();
      for (let i = 0; i <= 3; i++) { const a = d + (i * 2 * Math.PI) / 3; c.lineTo(T / 2 + Math.cos(a) * 62, T / 2 + Math.sin(a) * 62); }
      c.stroke();
    }
    for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; c.beginPath(); c.arc(T / 2 + Math.cos(a) * 92, T / 2 + Math.sin(a) * 92, 4, 0, Math.PI * 2); c.fillStyle = 'rgba(185,230,28,.75)'; c.fill(); }
    t.refresh();
  }

  /** Fiche rapide du monstre qu'on vient d'avoir : sorts et leader. */
  private fiche(id: string) {
    const f = fiche(id), mc = monstreCombat(id);
    const objs: Phaser.GameObjects.GameObject[] = [];
    const fermer = () => objs.forEach((o) => o.destroy());
    objs.push(this.add.rectangle(W / 2, H / 2, W, H, 0x000000, 0.6).setDepth(6000).setInteractive().on('pointerdown', fermer));
    const p = panneau(this, W / 2 - 330, H / 2 - 240, 660, 480, 6001);
    objs.push(p as Phaser.GameObjects.GameObject);
    objs.push(texte(this, W / 2, 150, f.nom, 24, '#ffffff', true).setDepth(6002));
    objs.push(...etoiles(this, W / 2, 196, f.etoiles, 22, 0.5, 6002));
    objs.push(texte(this, W / 2, 214, `${NOM_ELEMENT[f.element]} · ${NOM_TYPE[f.type]}`, 14, hex(COULEUR[f.element]), true).setDepth(6002));
    let y = 250;
    for (const s of mc.sorts) {
      objs.push(texte(this, 340, y, `${s.nom}${s.recharge ? `  (recharge ${s.recharge})` : ''}`, 15, OR, true, 0, 0).setDepth(6002));
      objs.push(texte(this, 340, y + 22, s.desc ?? '', 13, '#c9cfc4', false, 0, 0).setWordWrapWidth(600).setDepth(6002));
      y += 68;
    }
    if (mc.leader) objs.push(texte(this, 340, y + 4, `Leader : ${texteLeader(mc.leader)}`, 14, '#8fd3ff', true, 0, 0).setDepth(6002));
    objs.push(texte(this, W / 2, H / 2 + 206, 'Touche pour fermer', 12, '#9fb3a6').setDepth(6002));
  }
}
