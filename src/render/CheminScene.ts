import Phaser from 'phaser';
import { bandeauPierre, chargerIdentite, decorVivant } from './identite';
import { charger, sauver } from './sauvegarde';
import type { Joueur } from '../sim/joueur';
import {
  CHOIX_5, DEFIS, PALIERS, avancement, coffreRecu, defiFini, defiRecu, nbQuetes, nbRecues, palierFini, palierOuvert, peutRecevoirQuete,
  queteRecue, recevoirCoffre, recevoirDefi, recevoirQuete, type Quete,
} from '../sim/chemin';
import { fiche } from '../sim/fiches';
import { H, OR, POLICE, W, bouton, boutonOr, chargerUi, iconeContenu, panneau, portrait, texte, texteContenu } from './ui';

/**
 * Chemin de l'invocateur, disposé comme le Summoner's Way de SW (maquette « Chemin : » 5A 6A, 28 nov. 2026) :
 * paliers en colonne à gauche, « Récompense d'accomplissement » en tête (jauge du palier, pierre parfaite au bout),
 * quêtes en cartes qu'on fait glisser (tampon « CLEAR » sur les quêtes reçues), Ganymède en guide en bas.
 */
const ZX = 276, ZL = 980, CY = 170, CH = 290, CL = 222, CE = 14;

export class CheminScene extends Phaser.Scene {
  private joueur!: Joueur;
  private onglet: 'progression' | 'defis' = 'progression';
  private palier = 0;
  private choisie: Quete | null = null;
  private calque: Phaser.GameObjects.GameObject[] = [];
  private avis?: Phaser.GameObjects.Container;
  private rangee?: Phaser.GameObjects.Container;
  private decalage = 0;
  private glisse: { x: number; d: number; bouge: boolean } | null = null;

  constructor() { super('chemin'); }

  init() {
    this.joueur = charger(); this.calque = []; this.choisie = null; this.onglet = 'progression'; this.decalage = 0;
    // le premier palier pas fini
    const i = PALIERS.findIndex((p) => !palierFini(this.joueur, p) || !coffreRecu(this.joueur, p));
    this.palier = i < 0 ? PALIERS.length - 1 : i;
    this.allerALaSuite();
  }

  preload() {
    chargerUi(this, []); // portraits : vignettes seulement
    if (!this.textures.exists('pnj_ganymede')) this.load.image('pnj_ganymede', 'assets/ui/pnj_ganymede.webp');
    chargerIdentite(this);
  }

  create() {
    decorVivant(this);
    bandeauPierre(this, 'Incarnam', () => this.scene.start('ile'));
    texte(this, W / 2, 25, 'Chemin de l\'invocateur', 21, '#eef2e4', true, 0.5, 0.5).setDepth(2001);
    // glisser la rangée de cartes (souris ou doigt), molette aussi
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      if (this.onglet === 'progression' && p.y > CY && p.y < CY + CH && p.x > ZX && p.x < ZX + ZL) this.glisse = { x: p.x, d: this.decalage, bouge: false };
    });
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (!this.glisse || !p.isDown) return;
      const dx = p.x - this.glisse.x;
      if (Math.abs(dx) > 8) this.glisse.bouge = true;
      if (this.glisse.bouge) this.poser(this.glisse.d - dx);
    });
    this.input.on('pointerup', () => { setTimeout(() => { this.glisse = null; }, 0); });
    this.input.on('wheel', (_p: unknown, _o: unknown, dx: number, dy: number) => { if (this.onglet === 'progression') this.poser(this.decalage + (dy || dx)); });
    this.dessiner();
  }

  private g<T extends Phaser.GameObjects.GameObject>(o: T): T { this.calque.push(o); return o; }

  private faire(f: (j: Joueur) => Joueur, msg?: string) {
    try { this.joueur = f(this.joueur); sauver(this.joueur); if (msg) this.message(msg); } catch (e) { this.message((e as Error).message); }
    this.dessiner();
  }

  /** Place la rangée sur la première quête pas encore reçue, et la choisit. */
  private allerALaSuite() {
    const p = PALIERS[this.palier], k = Math.max(0, p.quetes.findIndex((q) => !queteRecue(this.joueur, q)));
    this.choisie = p.quetes[k] ?? null;
    this.decalage = Math.max(0, Math.min(this.maxDecalage(), k * (CL + CE) - CE));
  }

  private maxDecalage() { const n = PALIERS[this.palier].quetes.length; return Math.max(0, n * (CL + CE) - CE - ZL + 20); }

  private poser(d: number) {
    this.decalage = Math.max(0, Math.min(this.maxDecalage(), d));
    this.rangee?.setX(-this.decalage);
  }

  private dessiner() {
    for (const o of this.calque) o.destroy();
    this.calque = [];
    this.rangee = undefined;
    const j = this.joueur;

    // colonne de gauche : Progression (trois paliers) et Défis
    this.g(panneau(this, 16, 62, 244, 640));
    this.g(this.add.zone(16, 62, 244, 640).setOrigin(0).setDepth(1400).setInteractive()); // rien de caché ne se clique dessous
    this.g(texte(this, 34, 84, 'PROGRESSION', 12, OR, true, 0, 0.5).setDepth(1401));
    PALIERS.forEach((p, i) => {
      const ouvert = palierOuvert(j, p), actif = this.onglet === 'progression' && i === this.palier;
      const b = bouton(this, 138, 124 + i * 54, 208, 44, `${ouvert ? '' : '🔒 '}${p.nom}`, actif, () => {
        this.onglet = 'progression'; this.palier = i; this.allerALaSuite(); this.dessiner();
      }, 1402);
      b.t.setFontSize(16); this.g(b.fond); this.g(b.t);
      if (!ouvert) { b.fond.setAlpha(0.6); b.t.setAlpha(0.7); }
      if ((ouvert && p.quetes.some((q) => peutRecevoirQuete(j, q))) || (palierFini(j, p) && !coffreRecu(j, p))) this.pastille(240, 106 + i * 54, 1405);
    });
    this.g(texte(this, 34, 300, 'DÉFIS', 12, OR, true, 0, 0.5).setDepth(1401));
    const bd = bouton(this, 138, 340, 208, 44, 'Défis', this.onglet === 'defis', () => { this.onglet = 'defis'; this.dessiner(); }, 1402);
    bd.t.setFontSize(16); this.g(bd.fond); this.g(bd.t);
    if (DEFIS.some((d) => d.etapes.some((q) => peutRecevoirQuete(j, q)) || (defiFini(j, d) && !defiRecu(j, d)))) this.pastille(240, 322, 1405);
    const n = nbRecues(j), tot = nbQuetes();
    this.g(texte(this, 34, 640, `${n} / ${tot} quêtes`, 14, '#ffffff', true, 0, 0.5).setDepth(1401));
    this.g(this.add.rectangle(34, 668, 208, 10, 0x0b1210).setOrigin(0, 0.5).setStrokeStyle(1, 0x4e5e52).setDepth(1401));
    this.g(this.add.rectangle(35, 668, (206 * n) / tot, 8, 0x7fd05a).setOrigin(0, 0.5).setDepth(1402));

    if (this.onglet === 'progression') this.progression(); else this.defis();
  }

  private progression() {
    const j = this.joueur, p = PALIERS[this.palier], ouvert = palierOuvert(j, p);

    // Récompense d'accomplissement : jauge du palier et son coffre (6A : une pierre parfaite au bout de chaque palier)
    this.g(panneau(this, ZX - 6, 62, ZL + 12, 96));
    const faites = p.quetes.filter((q) => queteRecue(j, q)).length;
    this.g(texte(this, ZX + 16, 88, `Récompense d'accomplissement · ${p.nom}`, 16, '#ffe9b0', true, 0, 0.5));
    this.g(this.add.rectangle(ZX + 16, 122, 560, 18, 0x0b1210).setOrigin(0, 0.5).setStrokeStyle(1.5, 0x4e5e52).setDepth(1000));
    if (faites) this.g(this.add.rectangle(ZX + 18, 122, (556 * faites) / p.quetes.length, 14, faites === p.quetes.length ? 0xb9e61c : 0xe3b54c).setOrigin(0, 0.5).setDepth(1001));
    this.g(texte(this, ZX + 296, 122, `${faites} / ${p.quetes.length}`, 12.5, '#ffffff', true, 0.5, 0.5).setDepth(1002));
    const ic = iconeContenu(p.coffre);
    if (ic) this.g(this.add.image(ZX + 622, 110, ic).setDisplaySize(58, 58).setDepth(1001).setAlpha(coffreRecu(j, p) ? 0.4 : 1));
    this.g(texte(this, ZX + 660, 110, texteContenu(p.coffre), 13, '#d9b3ff', true, 0, 0.5).setWordWrapWidth(170));
    if (palierFini(j, p) && !coffreRecu(j, p)) {
      const b = boutonOr(this, ZX + ZL - 80, 110, 140, 46, 'Recevoir', () => this.faire((k) => recevoirCoffre(k, p.id, Date.now()), `Palier ${p.nom} accompli : ${texteContenu(p.coffre)} !`));
      this.g(b.fond); this.g(b.t);
    } else this.g(texte(this, ZX + ZL - 80, 110, coffreRecu(j, p) ? 'Reçue' : 'Finis tout le palier', 13, coffreRecu(j, p) ? '#7fd05a' : '#93a89b', true, 0.5, 0.5));

    // les cartes, à faire glisser
    const masque = this.make.graphics({}, false).fillRect(ZX, CY - 8, ZL, CH + 16);
    const c = this.g(this.add.container(-this.decalage, 0).setDepth(1000).setMask(masque.createGeometryMask()));
    this.rangee = c;
    p.quetes.forEach((q, k) => this.carte(c, q, ZX + 10 + k * (CL + CE), ouvert));
    if (!ouvert) this.g(texte(this, ZX + ZL / 2, CY + CH / 2, `Termine le palier ${PALIERS[this.palier - 1].nom} pour ouvrir celui-ci.`, 17, '#ffe08a', true, 0.5, 0.5).setBackgroundColor('rgba(8,14,11,0.9)').setPadding(16, 10, 16, 10).setDepth(1100));
    this.g(texte(this, ZX + ZL / 2, CY + CH + 18, '‹  Fais glisser les cartes  ›', 12, '#7d9184', false, 0.5, 0.5));

    // Ganymède, en guide en bas (5A)
    this.g(panneau(this, ZX - 6, 494, ZL + 12, 208));
    this.g(this.add.image(ZX + 96, 598, 'pnj_ganymede').setDisplaySize(176, 168).setDepth(1001));
    const q = this.choisie;
    this.g(texte(this, ZX + 200, 520, q ? q.titre : 'Ganymède', 17, OR, true, 0, 0));
    this.g(texte(this, ZX + 200, 552, q ? (q.desc || q.titre) : 'Suis le chemin : chaque quête t\'apprend quelque chose.', 15, '#e9efe6', false, 0, 0).setWordWrapWidth(560).setLineSpacing(4));
    if (q && ouvert && !queteRecue(j, q)) {
      const a = avancement(j, q.condition);
      this.g(texte(this, ZX + 200, 664, a.objectif > 1 ? `Avancement : ${a.fait} / ${a.objectif}` : peutRecevoirQuete(j, q) ? 'C\'est fait ! Reçois ta récompense.' : 'Pas encore fait.', 13, '#93a89b', false, 0, 0.5));
      if (!peutRecevoirQuete(j, q)) { const b = bouton(this, ZX + ZL - 100, 664, 170, 42, 'Y aller', false, () => this.scene.start(q.ecran)); this.g(b.fond); this.g(b.t); }
    }
  }

  /** Une carte de quête (comme SW) : numéro, titre, avancement, récompense, bouton ; tampon CLEAR si reçue. */
  private carte(c: Phaser.GameObjects.Container, q: Quete, x: number, ouvert: boolean) {
    const j = this.joueur, recue = queteRecue(j, q), prete = ouvert && peutRecevoirQuete(j, q), a = avancement(j, q.condition), sel = this.choisie === q;
    const k = PALIERS[this.palier].quetes.indexOf(q);
    const o: Phaser.GameObjects.GameObject[] = [];
    const fond = this.add.graphics();
    fond.fillStyle(0x070b09, 0.9).fillRoundedRect(x + 3, CY + 4, CL, CH, 12);
    fond.fillStyle(recue ? 0x141c18 : prete ? 0x1f2d1c : 0x18231d, 1).fillRoundedRect(x, CY, CL, CH, 12);
    fond.fillStyle(0x0e1612, 1).fillRoundedRect(x, CY, CL, 34, { tl: 12, tr: 12, bl: 0, br: 0 });
    fond.lineStyle(sel ? 3 : 1.5, sel ? 0xe3b54c : prete ? 0xb9e61c : 0x3c4c42, 1).strokeRoundedRect(x, CY, CL, CH, 12);
    o.push(fond);
    const tc = (s: string, xx: number, y: number, t: number, coul: string, gras = false, ox = 0.5, oy = 0) =>
      o.push(this.add.text(xx, y, s, { fontFamily: POLICE, fontSize: `${t}px`, fontStyle: gras ? '600' : 'normal', color: coul, align: 'center', wordWrap: { width: CL - 28 } })
        .setOrigin(ox, oy).setShadow(0, 1, '#000', 3, false, true));
    tc(`Quête ${k + 1}`, x + CL / 2, CY + 17, 13, '#93a89b', true, 0.5, 0.5);
    tc(q.titre, x + CL / 2, CY + 48, 15.5, recue ? '#8a9488' : ouvert ? '#ffffff' : '#6f7a6c', true);
    // avancement
    const v = Math.min(1, a.fait / a.objectif), jy = CY + 138;
    const jg = this.add.graphics();
    jg.fillStyle(0x0b1210, 1).fillRoundedRect(x + 18, jy - 8, CL - 36, 16, 4).lineStyle(1, 0x4e5e52, 1).strokeRoundedRect(x + 18, jy - 8, CL - 36, 16, 4);
    if (v > 0) jg.fillStyle(recue ? 0x4a5a50 : v >= 1 ? 0x7fd05a : 0x4ab8f0, 1).fillRoundedRect(x + 20, jy - 6, (CL - 40) * v, 12, 3);
    o.push(jg);
    tc(`(${a.fait}/${a.objectif})`, x + CL / 2, jy, 11.5, '#ffffff', true, 0.5, 0.5);
    // récompense
    const ic = iconeContenu(q.recompense);
    if (ic) o.push(this.add.image(x + 46, CY + 196, ic).setDisplaySize(46, 46).setAlpha(recue ? 0.45 : 1));
    else tc(q.recompense.runes ? '⬢' : '✦', x + 46, CY + 196, 30, '#c58cff', true, 0.5, 0.5);
    o.push(this.add.text(x + 78, CY + 196, texteContenu(q.recompense), { fontFamily: POLICE, fontSize: '12.5px', color: recue ? '#6f7a6c' : '#d9b3ff', wordWrap: { width: CL - 92 } })
      .setOrigin(0, 0.5).setShadow(0, 1, '#000', 3, false, true));
    // bouton
    const by = CY + CH - 34;
    if (recue) tc('Terminé', x + CL / 2, by, 15, '#7fd05a', true, 0.5, 0.5);
    else if (ouvert) {
      // l'action part au relâcher, pour qu'on puisse faire glisser les cartes en partant d'un bouton
      const b = bouton(this, x + CL / 2, by, CL - 36, 40, prete ? 'Recevoir' : 'Y aller', prete, () => undefined, 1001);
      b.fond.on('pointerup', () => {
        if (this.glisse?.bouge) return;
        if (!prete) return this.scene.start(q.ecran);
        if (q.recompense.choix5) return this.choix5(q);
        this.faire((k2) => recevoirQuete(k2, q.id, Date.now()), `Reçu : ${texteContenu(q.recompense)}`);
      });
      b.t.setFontSize(16); o.push(b.fond, b.t);
    }
    // tampon « CLEAR »
    if (recue) {
      const t = this.add.text(x + CL / 2, CY + 120, 'CLEAR', { fontFamily: POLICE, fontSize: '34px', fontStyle: '700', color: '#ffd35a' })
        .setOrigin(0.5).setAngle(-14).setAlpha(0.92).setStroke('#6b3d08', 5).setShadow(0, 2, '#000', 4, true, true);
      const r = this.add.rectangle(x + CL / 2, CY + 120, t.width + 24, t.height + 4).setStrokeStyle(4, 0xffd35a, 0.9).setAngle(-14);
      o.push(r, t);
    }
    // choisir la carte (la guide l'explique)
    const z = this.add.zone(x, CY, CL, CH - 60).setOrigin(0).setInteractive({ useHandCursor: true });
    z.on('pointerup', () => { if (!this.glisse?.bouge) { this.choisie = q; this.dessiner(); } });
    o.push(z);
    c.add(o);
  }

  private pastille(x: number, y: number, prof = 1010) {
    this.g(this.add.circle(x, y, 10, 0xe8673f).setStrokeStyle(2, 0xffffff).setDepth(prof));
    this.g(texte(this, x, y, '!', 13, '#ffffff', true, 0.5, 0.5).setDepth(prof + 1));
  }

  private defis() {
    const j = this.joueur;
    DEFIS.forEach((d, i) => {
      const x = ZX + 40 + (i % 2) * 470, y = 70 + Math.floor(i / 2) * 316;
      this.g(this.add.rectangle(x, y, 430, 276, 0x16211c).setOrigin(0).setStrokeStyle(1.5, 0x4e5e52).setDepth(1000));
      this.g(texte(this, x + 16, y + 12, d.nom, 16, '#ffffff', true, 0, 0));
      this.g(texte(this, x + 16, y + 38, `Au bout : ${texteContenu(d.recompense)}`, 12, '#d9b3ff', false, 0, 0).setWordWrapWidth(300));
      if (d.recompense.monstre) { const p = portrait(this, d.recompense.monstre, x + 390, y + 34, 50, true); this.g(p.sp); this.g(p.masque); }
      d.etapes.forEach((q, k) => {
        const yy = y + 80 + k * 32, recue = queteRecue(j, q), prete = peutRecevoirQuete(j, q);
        this.g(texte(this, x + 16, yy, `${recue ? '✓' : prete ? '!' : '·'} ${q.titre}`, 13, recue ? '#7fd05a' : prete ? '#ffe08a' : '#c9cfc4', recue || prete, 0, 0.5));
        this.g(texte(this, x + 280, yy, texteContenu(q.recompense), 11, '#93a89b', false, 0, 0.5));
        if (prete) {
          const b = bouton(this, x + 400, yy, 44, 24, '✓', true, () => this.faire((k2) => recevoirQuete(k2, q.id, Date.now()), `Reçu : ${texteContenu(q.recompense)}`));
          b.t.setFontSize(12); this.g(b.fond); this.g(b.t);
        }
      });
      if (defiRecu(j, d)) this.g(texte(this, x + 215, y + 256, 'Défi terminé !', 14, '#7fd05a', true, 0.5, 0.5));
      else if (defiFini(j, d)) {
        const b = bouton(this, x + 215, y + 254, 220, 32, 'Recevoir la récompense', true, () => this.faire((k2) => recevoirDefi(k2, d.id, Date.now()), `Défi ${d.nom} : ${texteContenu(d.recompense)} !`));
        b.t.setFontSize(13); this.g(b.fond); this.g(b.t);
      }
    });
  }

  /** 5★ au choix (finir Astrub en Enfer). */
  private choix5(q: Quete) {
    const calque: Phaser.GameObjects.GameObject[] = [];
    const k = <T extends Phaser.GameObjects.GameObject>(o: T): T => { calque.push(o); return o; };
    const fermer = () => calque.forEach((o) => o.destroy());
    k(this.add.rectangle(W / 2, H / 2, W, H, 0x000000, 0.65).setDepth(4000).setInteractive());
    k(panneau(this, 240, 150, 800, 420, 4001));
    k(texte(this, W / 2, 172, 'Choisis ton monstre 5★', 22, '#ffffff', true, 0.5, 0).setDepth(4002));
    CHOIX_5.forEach((id, i) => {
      const x = 330 + (i % 5) * 155, y = 280 + Math.floor(i / 5) * 140;
      const p = portrait(this, id, x, y, 96, true, false, 4003);
      k(p.sp); k(p.masque);
      k(texte(this, x, y + 58, fiche(id).nom, 12, '#ffffff', true, 0.5, 0).setDepth(4003));
      const z = k(this.add.zone(x, y, 110, 110).setDepth(4004).setInteractive({ useHandCursor: true }));
      z.on('pointerdown', () => { fermer(); this.faire((j) => recevoirQuete(j, q.id, Date.now(), id), `${fiche(id).nom} te rejoint !`); });
    });
    const b = bouton(this, W / 2, 540, 140, 36, 'Plus tard', false, fermer, 4003);
    k(b.fond); k(b.t);
  }

  private message(s: string) {
    this.avis?.destroy();
    const tx = this.add.text(0, 0, s, { fontFamily: POLICE, fontSize: '15px', color: '#ffffff', wordWrap: { width: 560 }, align: 'center' }).setOrigin(0.5);
    const f = this.add.rectangle(0, 0, tx.width + 36, tx.height + 22, 0x0c1410, 0.95).setStrokeStyle(1.5, 0xb08a3a);
    const c = this.add.container(W / 2, 40, [f, tx]).setDepth(5000);
    this.avis = c;
    this.tweens.add({ targets: c, alpha: 0, delay: 2400, duration: 500, onComplete: () => c.destroy() });
  }
}
