import Phaser from 'phaser';
import { monstreCombat, fiche } from '../sim/fiches';
import { definirEquipe, equipePourStage, monstre, peutEvoluer, TAILLE_EQUIPE, trierMonstres, type Joueur, type MonstrePossede, type Tri } from '../sim/joueur';
import { NIVEAU_MAX, pointsRequis, type Etoiles } from '../sim/progression';
import { DIFFICULTES, LISTE_STAGES, stage, zone, type Stage } from '../sim/stages';
import { lancerCombat } from './lancement';
import { lancerRepetition, repetitionActive } from '../sim/repetition';
import { ELEMENTS, type Element, type Stats } from '../sim/types';
import { LOOKS } from './looks';
import { distant } from './assetUrl';
import { creerAnimations } from './animations';
import { charger, sauver } from './sauvegarde';
import { carteMonstre, chargerIdentite } from './identite';
import { ENERGIE, energie } from '../sim/energie';
import { bouton, coutBouton, plaqueRessource, chargerPuis, chargerUi, COULEUR, fmt, H, hex, monstreNet, NOM_ELEMENT, NOM_TYPE, nomStat, OR, panneau, portrait, texte, texteLeader, W } from './ui';

/**
 * Préparation d'équipe (maquette « Écrans : » 1B 2B 3B 4A 5A 6A) : collection à gauche, ennemis et équipe à droite.
 * Clic sur un monstre : il rejoint ou quitte l'équipe ; appui long ou clic droit : sa fiche. Le premier de l'équipe est le leader (SW).
 * L'équipe est retenue pour chaque stage, comme dans SW.
 */

const APPUI_LONG = 450;
const NOMS_TRI: Record<Tri, string> = { etoiles: 'Étoiles', niveau: 'Niveau', element: 'Élément' };

export class PreparationScene extends Phaser.Scene {
  private joueur!: Joueur;
  private stage!: Stage;
  private equipe: number[] = [];
  private tri: Tri = 'etoiles';
  private filtre: Element | null = null;
  private calque: { destroy(): void }[] = [];
  private calqueFiche: { destroy(): void }[] = [];

  constructor() {
    super('preparation');
  }

  init(data: { stage?: string }) {
    this.joueur = charger();
    this.stage = stage(data?.stage ?? LISTE_STAGES[0].id);
    this.equipe = equipePourStage(this.joueur, this.stage.id);
  }

  preload() {
    const t = this.add.text(W / 2, H / 2, 'Chargement…', { fontFamily: 'Lexend, sans-serif', fontSize: '18px', color: '#e9efe6' }).setOrigin(0.5);
    // l'écouteur part avec le texte : sinon, à la préparation suivante, il écrirait dans un texte détruit
    const progres = (p: number) => { if (t.active) t.setText(`Chargement… ${Math.round(p * 100)} %`); };
    this.load.on('progress', progres);
    this.load.once('complete', () => { this.load.off('progress', progres); t.destroy(); });
    const cle = `arene:${this.stage.arene}`;
    if (!this.textures.exists(cle)) this.load.image(cle, distant(this.stage.arene));
    // portraits en vignettes ; la planche d'un monstre n'est chargée qu'en ouvrant sa fiche
    chargerUi(this, []);
    chargerIdentite(this);
    for (const id of new Set(this.joueur.monstres.map((m) => m.id))) {
      for (const s of monstreCombat(id).sorts) if (s.icone && !this.textures.exists(`sort_${s.icone}`)) this.load.image(`sort_${s.icone}`, `assets/ui/sorts/sort_${s.icone}.png`);
    }
  }

  create() {
    this.calque = [];
    this.calqueFiche = [];
    this.input.mouse?.disableContextMenu();
    this.cameras.main.setBackgroundColor('#0b120e');
    const s = W / 2300;
    this.add.image(-520 * s, -600 * s, `arene:${this.stage.arene}`).setOrigin(0).setScale(s);
    this.add.rectangle(W / 2, H / 2, W, H, 0x050a08, 0.6).setDepth(1);
    this.dessiner();
  }

  // ───────────── outils ─────────────

  private g<T extends { destroy(): void }>(o: T): T {
    this.calque.push(o);
    return o;
  }

  private t(...a: Parameters<typeof texte> extends [unknown, ...infer R] ? R : never) {
    return this.g(texte(this, ...a));
  }

  private portrait(id: string, x: number, y: number, taille: number, rond = true, miroir = false) {
    const p = portrait(this, id, x, y, taille, rond, miroir);
    this.g(p.masque);
    return this.g(p.sp);
  }

  /**
   * Clic court : action ; appui long ou clic droit : fiche du monstre.
   * L'appui long se mesure en temps réel (et non au temps du jeu, qui ralentit quand les images par seconde chutent).
   */
  private cliquable(o: Phaser.GameObjects.GameObject, clic: () => void, voir: () => void) {
    let debut = 0;
    let minuteur: ReturnType<typeof setTimeout> | undefined;
    let annule = true;
    const arreter = () => { clearTimeout(minuteur); minuteur = undefined; };
    o.setInteractive({ useHandCursor: true });
    o.on('pointerdown', (p: Phaser.Input.Pointer) => {
      arreter();
      if (p.rightButtonDown()) { annule = true; voir(); return; }
      annule = false;
      debut = performance.now();
      minuteur = setTimeout(() => { if (!annule && this.sys.isActive()) { annule = true; voir(); } }, APPUI_LONG);
    });
    o.on('pointerup', () => {
      arreter();
      if (annule) return;
      annule = true;
      if (performance.now() - debut >= APPUI_LONG) voir(); else clic();
    });
    o.on('pointerout', () => { arreter(); annule = true; });
    // un doigt qui glisse (collection qu'on fait défiler) n'ouvre ni ne choisit rien
    let x0 = 0;
    o.on('pointerdown', (p: Phaser.Input.Pointer) => { x0 = p.x; });
    o.on('pointermove', (p: Phaser.Input.Pointer) => { if (Math.abs(p.x - x0) > 8) { arreter(); annule = true; } });
    o.once('destroy', arreter);
  }

  private etoiles = (n: number) => '★'.repeat(n);

  // ───────────── équipe ─────────────

  private basculer(uid: number) {
    const i = this.equipe.indexOf(uid);
    if (i >= 0) this.equipe.splice(i, 1);
    else if (this.equipe.length < TAILLE_EQUIPE) this.equipe.push(uid);
    else return;
    this.dessiner();
  }

  /** Combats à répétition (maquette « Répétition : » 2A) : case cochée, 10 / 20 / 30 fois, en arrière-plan. */
  private repetitions = 30;
  private cocheRepetition = false;

  private combattre() {
    if (!this.equipe.length) return;
    this.joueur = definirEquipe(charger(), this.equipe, this.stage.id);
    if (repetitionActive(this.joueur)) {
      const r = this.joueur.repetition!;
      return this.avis(`Des combats à répétition sont en cours (${r.combats.length} / ${r.total}). Tu peux les arrêter depuis l'île, bouton « Combats à répétition ».`);
    }
    if (this.cocheRepetition) {
      try {
        this.joueur = lancerRepetition(this.joueur, this.stage.id, this.repetitions, (Date.now() ^ (Math.random() * 1e9)) >>> 0, Date.now());
      } catch (e) { return this.avis((e as Error).message); }
      sauver(this.joueur);
      this.scene.start('ile', { ouvrir: 'repetition' });
      return;
    }
    sauver(this.joueur);
    if (!lancerCombat(this, this.stage.id)) this.avis(`Pas assez d'énergie : il en faut ${this.stage.cout}. Elle revient d'elle-même, 1 toutes les 5 minutes.`);
  }

  private avis(msg: string) {
    const tx = this.add.text(W / 2, H - 130, msg, { fontFamily: 'Lexend, sans-serif', fontSize: '15px', color: '#ffffff', backgroundColor: 'rgba(12,20,16,0.95)', padding: { x: 16, y: 10 }, wordWrap: { width: 560 }, align: 'center' })
      .setOrigin(0.5).setDepth(6000);
    this.tweens.add({ targets: tx, alpha: 0, delay: 2600, duration: 500, onComplete: () => tx.destroy() });
  }

  // ───────────── écran, disposé comme SW ─────────────
  // En haut : « Aptitude leader » en jaune ; au milieu : mon équipe « VS » les ennemis ; en bas : la collection en deux rangées
  // qu'on fait glisser, tri et filtre à gauche, « Combats à rép. », le bouton de combat et « Annuler » à droite.

  private decalage = 0;
  private glisse: { x: number; d: number; bouge: boolean } | null = null;

  private retour() {
    const dj = this.stage.donjon;
    if (dj) this.scene.start('donjons', { donjon: dj, niveau: this.stage.numero });
    else this.scene.start('zaap', { zone: this.stage.zone, dif: this.stage.dif, stage: this.stage.numero - 1 });
  }

  private dessiner() {
    for (const o of this.calque) o.destroy();
    this.calque = [];
    const j = this.joueur, dj = this.stage.donjon;

    const ret = this.t(16, 14, dj ? '‹ Donjons' : '‹ Carte', 15, '#ffe08a', true, 0, 0).setBackgroundColor('rgba(8,14,11,0.85)').setPadding(12, 7, 12, 7);
    ret.setInteractive({ useHandCursor: true }).on('pointerdown', () => this.retour());
    this.t(W / 2, 30, dj ? this.stage.nom : `${zone(this.stage.zone).nom} ${this.stage.numero} · ${this.stage.nom} · ${DIFFICULTES[this.stage.dif]}`, 18, '#ffffff', true, 0.5, 0.5).setStroke('#0a100d', 4);
    const pk = plaqueRessource(this, W - 16, 14, 'icone_kama', fmt(j.kamas), '#ffe08a', 1);
    plaqueRessource(this, W - 24 - pk.largeur(), 14, 'icone_energie', `${energie(j, Date.now())} / ${ENERGIE.max}`, '#8fd3ff', 1);

    this.bandeau();
    this.collection();
    this.actions();
  }

  /** Mon équipe « VS » les ennemis. */
  private bandeau() {
    const Y = 62, HB = 318;
    const f = this.g(this.add.graphics().setDepth(999));
    f.fillStyle(0x0b100d, 0.88).fillRoundedRect(16, Y, W - 32, HB, 12).lineStyle(2, 0xb08a3a, 0.8).strokeRoundedRect(16, Y, W - 32, HB, 12);
    // aptitude leader, en jaune, comme SW
    const chef = this.equipe.length ? monstre(this.joueur, this.equipe[0]) : null;
    const lead = chef ? monstreCombat(chef.id).leader : undefined;
    this.t(36, Y + 22, 'Aptitude leader :', 14, '#ffffff', true, 0, 0.5);
    this.t(160, Y + 22, chef ? (lead ? `${texteLeader(lead)} (${fiche(chef.id).nom})` : `${fiche(chef.id).nom} n'a pas d'aptitude leader.`) : 'Le premier monstre de l\'équipe est le leader.', 14, '#ffe08a', true, 0, 0.5);

    // mon équipe : 4 places, le leader à gauche avec sa couronne
    for (let i = 0; i < TAILLE_EQUIPE; i++) {
      const x = 104 + i * 130, y = Y + 150, t = 112, uid = this.equipe[i];
      if (uid === undefined) {
        const v = this.g(this.add.graphics().setDepth(1000));
        v.fillStyle(0x000000, 0.35).fillRoundedRect(x - t / 2, y - t / 2, t, t, 14).lineStyle(2, 0x4e5e52, 1).strokeRoundedRect(x - t / 2, y - t / 2, t, t, 14);
        this.t(x, y, '+', 36, '#4e5e52', true, 0.5, 0.5);
        if (i === 0) this.t(x, y - t / 2 - 14, '♛ Leader', 12, '#ffe08a', true, 0.5, 0.5);
        continue;
      }
      const m = monstre(this.joueur, uid), fi = fiche(m.id);
      for (const o of carteMonstre(this, { id: m.id, etoiles: m.etoiles, niveau: m.niveau }, fi.element, x, y, t)) this.g(o);
      if (i === 0) this.t(x, y - t / 2 - 14, '♛ Leader', 12, '#ffe08a', true, 0.5, 0.5);
      this.t(x, y + t / 2 + 14, fi.nom, 12.5, '#ffffff', true, 0.5, 0.5);
      const ru = this.t(x, y + t / 2 + 36, '⬢ Runes', 12, '#d9b3ff', true, 0.5, 0.5).setBackgroundColor('rgba(8,14,11,0.85)').setPadding(8, 3, 8, 3);
      ru.setInteractive({ useHandCursor: true }).on('pointerdown', () => {
        this.joueur = definirEquipe(this.joueur, this.equipe, this.stage.id); sauver(this.joueur);
        this.scene.start('monstre', { uid, retour: { scene: 'preparation', data: { stage: this.stage.id } } });
      });
      const z = this.g(this.add.zone(x, y, t, t).setDepth(1010));
      this.cliquable(z, () => this.basculer(uid), () => this.ouvrirFiche(m));
    }
    this.t(104 + 1.5 * 130, Y + HB - 20, 'Touche un monstre pour le retirer · appui long : sa fiche', 11, '#7d9184', false, 0.5, 0.5);

    // VS
    this.t(640, Y + 150, 'VS', 64, '#ffe9b0', true, 0.5, 0.5).setStroke('#5a3a10', 8).setShadow(0, 4, '#000', 8, true, true);

    // les ennemis : le boss en grand, les autres en petit par vague
    const s = this.stage, derniere = s.vagues[s.vagues.length - 1], boss = s.boss !== undefined ? derniere[s.boss] : undefined;
    if (boss) {
      const fb = fiche(boss.id), bx = 1130, by = Y + 150;
      for (const o of carteMonstre(this, { id: boss.id, etoiles: boss.etoiles, niveau: boss.niveau }, fb.element, bx, by, 150)) this.g(o);
      this.g(this.add.rectangle(bx, by, 156, 156).setStrokeStyle(3, 0xff3a20, 0.9).setDepth(1006));
      this.t(bx, by - 92, 'BOSS', 13, '#ff9b7a', true, 0.5, 0.5);
      this.t(bx, by + 92, fb.nom, 14, '#ffd7cf', true, 0.5, 0.5);
    }
    s.vagues.forEach((v, k) => {
      const x0 = 760, y = Y + 70 + k * 84;
      this.t(x0, y - 30, `Vague ${k + 1}`, 11.5, '#9fb3a6', true, 0, 0.5);
      v.forEach((e, i) => {
        const x = x0 + 26 + i * 54, est = boss && k === s.vagues.length - 1 && i === s.boss;
        const fe = fiche(e.id);
        this.g(this.add.circle(x, y, 23, 0x22322b).setStrokeStyle(est ? 3.5 : 2, est ? 0xff3a20 : COULEUR[fe.element]).setDepth(1000));
        this.portrait(e.id, x, y, 46, true, true);
        this.t(x, y + 28, `${e.etoiles}★${e.niveau}`, 10, est ? '#ff9b7a' : '#ffe08a', true, 0.5, 0.5);
      });
    });
  }

  /** La collection en deux rangées, qu'on fait glisser ; tri et élément à gauche. */
  private collection() {
    const j = this.joueur, Y = 396, HC = 308, X0 = 136, XL = 900 - X0;
    const f = this.g(this.add.graphics().setDepth(999));
    f.fillStyle(0x0b100d, 0.88).fillRoundedRect(16, Y, 900, HC, 12).lineStyle(1.5, 0x3c4c42, 1).strokeRoundedRect(16, Y, 900, HC, 12);
    // tri et filtre, en colonne à gauche (comme le bouton de tri de SW)
    const bt = bouton(this, 74, Y + 40, 96, 40, NOMS_TRI[this.tri], false, () => {
      const l: Tri[] = ['etoiles', 'niveau', 'element']; this.tri = l[(l.indexOf(this.tri) + 1) % 3]; this.decalage = 0; this.dessiner();
    }, 1002);
    bt.t.setFontSize(13); this.g(bt.fond); this.g(bt.t);
    this.t(74, Y + 14, 'Tri', 11, '#9fb3a6', true, 0.5, 0.5);
    const presents = ELEMENTS.filter((e) => j.monstres.some((m) => fiche(m.id).element === e));
    [null, ...presents].forEach((e, k) => {
      const y = Y + 92 + k * 38, on = this.filtre === e;
      const b = this.g(this.add.rectangle(74, y, 96, 32, on ? 0x2c3a1c : 0x16211c).setStrokeStyle(on ? 2 : 1, on ? 0xb9e61c : 0x3c5045).setDepth(1001));
      if (e) this.g(this.add.circle(42, y, 6, COULEUR[e]).setDepth(1003));
      this.t(e ? 54 : 74, y, e ? NOM_ELEMENT[e] : 'Tous', 12, on ? '#ffffff' : '#c9cfc4', true, e ? 0 : 0.5, 0.5).setDepth(1003);
      b.setInteractive({ useHandCursor: true }).on('pointerdown', () => { this.filtre = e; this.decalage = 0; this.dessiner(); });
    });
    // deux rangées de cartes, masquées sur la zone
    const liste = trierMonstres(j.monstres, this.tri).filter((m) => !this.filtre || fiche(m.id).element === this.filtre);
    const t = 104, pas = 116, colonnes = Math.ceil(liste.length / 2);
    const max = Math.max(0, colonnes * pas - XL + 10);
    this.decalage = Math.min(this.decalage, max);
    const masque = this.make.graphics({}, false).fillRect(X0, Y + 4, XL, HC - 8);
    const c = this.g(this.add.container(-this.decalage, 0).setDepth(1000).setMask(masque.createGeometryMask()));
    liste.forEach((m, k) => {
      const x = X0 + 62 + Math.floor(k / 2) * pas, y = Y + 84 + (k % 2) * 138, pris = this.equipe.includes(m.uid);
      const o = carteMonstre(this, { id: m.id, etoiles: m.etoiles, niveau: m.niveau }, fiche(m.id).element, x, y, t, { equipe: pris, choisie: pris });
      c.add(o);
      if (peutEvoluer(this.joueur, m.uid)) c.add([this.add.circle(x - t / 2 + 12, y + t / 2 - 30, 10, 0x2f8f3a).setStrokeStyle(1.5, 0xb6ffb0), texte(this, x - t / 2 + 12, y + t / 2 - 30, '▲', 11, '#ffffff', true, 0.5, 0.5)]);
      const nom = texte(this, x, y + t / 2 + 12, fiche(m.id).nom, 11, pris ? '#b9e61c' : '#c9cfc4', true, 0.5, 0.5);
      c.add(nom);
      const z = this.add.zone(x, y, t, t);
      c.add(z);
      this.cliquable(z, () => { if (!this.glisse?.bouge) this.basculer(m.uid); }, () => { if (!this.glisse?.bouge) this.ouvrirFiche(m); });
    });
    if (!liste.length) this.t(X0 + XL / 2, Y + HC / 2, 'Aucun monstre de cet élément.', 14, '#9fb3a6', false, 0.5, 0.5);
    if (max > 0) this.t(X0 + XL / 2, Y + HC - 12, '‹  Fais glisser ta collection  ›', 11, '#7d9184', false, 0.5, 0.5);
    // glisser (souris, doigt, molette)
    this.input.off('pointerdown', this.debutGlisse, this);
    this.input.off('pointermove', this.mouvementGlisse, this);
    this.input.off('wheel', this.molette, this);
    this.input.on('pointerdown', this.debutGlisse, this);
    this.input.on('pointermove', this.mouvementGlisse, this);
    this.input.on('wheel', this.molette, this);
    this.input.once('pointerup', () => setTimeout(() => { this.glisse = null; }, 0));
    this.rangee = { c, max };
  }

  private rangee?: { c: Phaser.GameObjects.Container; max: number };
  private debutGlisse(p: Phaser.Input.Pointer) {
    if (p.y > 396 && p.y < 704 && p.x > 136 && p.x < 900) this.glisse = { x: p.x, d: this.decalage, bouge: false };
    this.input.once('pointerup', () => setTimeout(() => { this.glisse = null; }, 0));
  }
  private mouvementGlisse(p: Phaser.Input.Pointer) {
    if (!this.glisse || !p.isDown || !this.rangee) return;
    const dx = p.x - this.glisse.x;
    if (Math.abs(dx) > 8) this.glisse.bouge = true;
    if (this.glisse.bouge) { this.decalage = Phaser.Math.Clamp(this.glisse.d - dx, 0, this.rangee.max); this.rangee.c.setX(-this.decalage); }
  }
  private molette(p: Phaser.Input.Pointer, _o: unknown, dx: number, dy: number) {
    if (!this.rangee || p.y < 396) return;
    this.decalage = Phaser.Math.Clamp(this.decalage + (dy || dx), 0, this.rangee.max); this.rangee.c.setX(-this.decalage);
  }

  /** À droite : combats à répétition, le bouton de combat (énergie), Annuler. */
  private actions() {
    const X = 932, Y = 396, L = W - 16 - X;
    const f = this.g(this.add.graphics().setDepth(999));
    f.fillStyle(0x0b100d, 0.88).fillRoundedRect(X, Y, L, 308, 12).lineStyle(1.5, 0x3c4c42, 1).strokeRoundedRect(X, Y, L, 308, 12);
    const cx = X + L / 2;
    this.t(cx, Y + 34, `${this.equipe.length} / ${TAILLE_EQUIPE} monstres`, 15, this.equipe.length ? '#ffffff' : '#ff9b7a', true, 0.5, 0.5);
    // comme SW : case « Combats à rép. ×30 » au-dessus du bouton, qui devient « Combats à répétition »
    const rep = this.cocheRepetition;
    const case_ = this.t(X + 30, Y + 92, `${rep ? '☑' : '☐'}  Combats à rép.`, 15, rep ? '#b9e61c' : '#ffffff', true, 0, 0.5);
    case_.setInteractive({ useHandCursor: true }).on('pointerdown', () => { this.cocheRepetition = !this.cocheRepetition; this.dessiner(); });
    const nb = this.t(X + L - 30, Y + 92, `×${this.repetitions}`, 15, '#ffe08a', true, 1, 0.5).setBackgroundColor('rgba(8,14,11,0.85)').setPadding(8, 3, 8, 3);
    nb.setInteractive({ useHandCursor: true }).on('pointerdown', () => { this.repetitions = this.repetitions >= 30 ? 10 : this.repetitions + 10; this.cocheRepetition = true; this.dessiner(); });
    const b = bouton(this, cx, Y + 170, L - 40, 64, rep ? 'Combats à rép.' : 'Combattre', true, () => this.combattre(), 1002);
    b.t.setFontSize(rep ? 17 : 20);
    this.g(b.fond); this.g(b.t);
    const cout = coutBouton(this, b, rep ? `${this.stage.cout} ×${this.repetitions}` : this.stage.cout);
    for (const o of cout) this.g(o);
    if (!this.equipe.length) { b.griser(); for (const o of cout) o.setAlpha(0.5); }
    const a = bouton(this, cx, Y + 252, L - 40, 50, 'Annuler', false, () => this.retour(), 1002);
    this.g(a.fond); this.g(a.t);
  }

  // ───────────── fiche détaillée ─────────────

  private fermerFiche() {
    for (const o of this.calqueFiche) o.destroy();
    this.calqueFiche = [];
  }

  private ouvrirFiche(m: MonstrePossede) {
    chargerPuis(this, [m.id], () => { creerAnimations(this, LOOKS[m.id].atlas); this.ficheChargee(m); });
  }

  private ficheChargee(m: MonstrePossede) {
    this.fermerFiche();
    const k = <T extends { destroy(): void }>(o: T): T => { this.calqueFiche.push(o); return o; };
    const D = 5000;
    const tx = (x: number, y: number, s: string, taille = 14, couleur = '#e9efe6', gras = false, ox = 0, oy = 0) => k(texte(this, x, y, s, taille, couleur, gras, ox, oy).setDepth(D + 2));
    const f = fiche(m.id);
    const c = monstreCombat(m.id, m.etoiles as Etoiles, m.niveau);

    k(this.add.rectangle(W / 2, H / 2, W, H, 0x000000, 0.7).setDepth(D).setInteractive().on('pointerdown', () => this.fermerFiche()));
    const X = 200, Y = 70, L = 880, HT = 580;
    k(panneau(this, X, Y, L, HT, D + 1));
    k(this.add.zone(X + L / 2, Y + HT / 2, L, HT).setDepth(D + 1).setInteractive());
    const fermer = tx(X + L - 20, Y + 14, '✕', 22, '#cfdccf', true, 1, 0);
    fermer.setInteractive({ useHandCursor: true }).on('pointerdown', () => this.fermerFiche());

    // Portrait en pied
    k(this.add.ellipse(X + 170, Y + 360, 170, 50, COULEUR[f.element], 0.18).setStrokeStyle(3, COULEUR[f.element]).setDepth(D + 1));
    monstreNet(this, m.id, X + 170, Y + 360, 1.5, (o) => k(o.setDepth(D + 2)));
    tx(X + 170, Y + 26, f.nom, 22, '#ffe08a', true, 0.5);
    tx(X + 170, Y + 58, this.etoiles(m.etoiles), 18, '#ffcf4a', false, 0.5);
    tx(X + 170, Y + 400, `Niv. ${m.niveau} / ${NIVEAU_MAX[m.etoiles as Etoiles]}`, 15, '#ffffff', true, 0.5);
    tx(X + 170, Y + 424, `${NOM_ELEMENT[f.element]} · ${NOM_TYPE[f.type]}`, 13, hex(COULEUR[f.element]), true, 0.5);
    if (peutEvoluer(this.joueur, m.uid)) tx(X + 170, Y + 452, '▲ Prêt à évoluer', 13, '#7ee07a', true, 0.5);
    else if (m.etoiles < 6) tx(X + 170, Y + 452, `Pour évoluer : ${pointsRequis(m.etoiles as 1 | 2 | 3 | 4 | 5)} point${m.etoiles > 1 ? 's' : ''} de nourriture hors équipe (1★ = 1, 2★ = 2, 3★ = 6)`, 11, '#9fb3a6', false, 0.5).setWordWrapWidth(300).setAlign('center');

    // Stats
    const sx = X + 350;
    tx(sx, Y + 26, 'STATS', 12, OR, true);
    const pct = new Set<keyof Stats>(['tc', 'dc', 'pre', 'res']);
    (['pv', 'atq', 'def', 'vit', 'tc', 'dc', 'res', 'pre'] as (keyof Stats)[]).forEach((s, i) => {
      const cx = sx + (i % 2) * 250, cy = Y + 52 + Math.floor(i / 2) * 26;
      tx(cx, cy, nomStat(s), 13, '#9fb3a6');
      tx(cx + 220, cy, `${fmt(c.stats[s])}${pct.has(s) ? ' %' : ''}`, 13, '#ffffff', true, 1);
    });

    // Leader
    let y = Y + 168;
    tx(sx, y, 'SKILL DE LEADER', 12, OR, true);
    tx(sx, y + 20, c.leader ? texteLeader(c.leader) : 'Aucun', 13, c.leader ? '#ffe08a' : '#7d9184', true);
    y += 56;

    // Sorts
    tx(sx, y, 'SORTS', 12, OR, true);
    y += 22;
    for (const s of c.sorts) {
      if (s.icone && this.textures.exists(`sort_${s.icone}`)) k(this.add.image(sx + 22, y + 22, `sort_${s.icone}`).setDisplaySize(44, 44).setDepth(D + 2));
      const rec = s.passif ? 'Passif' : s.recharge ? `Recharge : ${s.recharge} tours` : 'Sort de base';
      tx(sx + 56, y, s.nom, 13, '#ffffff', true);
      tx(sx + 56 + 6 + (k(this.add.text(0, 0, s.nom, { fontFamily: 'Lexend, sans-serif', fontSize: '13px', fontStyle: '600' }).setVisible(false)).width), y + 1, `· ${rec}`, 11, '#9fb3a6');
      const d = tx(sx + 56, y + 20, s.desc ?? '', 12, '#cfdccf').setWordWrapWidth(L - (sx - X) - 90).setLineSpacing(2);
      y += Math.max(54, d.height + 30);
    }
    tx(X + 20, Y + HT - 30, 'Touche en dehors de la fiche pour la fermer.', 11, '#7d9184');
  }
}
