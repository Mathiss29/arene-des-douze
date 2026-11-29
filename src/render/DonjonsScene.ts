import Phaser from 'phaser';
import { bandeauPierre, chargerIdentite, decorVivant } from './identite';
import { charger } from './sauvegarde';
import type { Joueur } from '../sim/joueur';
import { ENERGIE, energie } from '../sim/energie';
import {
  CHANCES, DONJONS, NB_NIVEAUX, NIVEAUX, RUNES_NIVEAU, cleDonjon, donjonOuvert, niveauFini, niveauOuvert, niveauxFinis, nomZone, type Donjon,
} from '../sim/donjons';
import { SETS } from '../sim/runes';
import { OR, POLICE, W, bouton, chargerUi, coutBouton, panneau, plaqueRessource, portrait, texte } from './ui';

/**
 * Donjons, disposés comme le Donjon de Cairos de SW (maquette « Donjons : » 1C 2B 3C 4C 5C 6C 7A 8A ; disposition SW, 29 nov. 2026) :
 * à gauche la liste des donjons (emblème, nom, avancement) ; à droite les 10 niveaux, chacun avec le boss, ses runes,
 * le tampon « CLEARED » et un bouton « GO » avec son coût en énergie ; « Infos » ouvre le butin possible par niveau.
 */
const PX = 380, PL = 870;

export class DonjonsScene extends Phaser.Scene {
  private joueur!: Joueur;
  private donjon!: Donjon;
  private niveau = 1;
  private calque: Phaser.GameObjects.GameObject[] = [];
  private fenetre: Phaser.GameObjects.GameObject[] = [];
  private avis?: Phaser.GameObjects.Container;

  constructor() { super('donjons'); }

  init(data: { donjon?: string; niveau?: number }) {
    this.joueur = charger();
    this.donjon = DONJONS.find((d) => d.id === data?.donjon) ?? DONJONS.find((d) => donjonOuvert(this.joueur, d)) ?? DONJONS[0];
    this.niveau = data?.niveau ?? this.premierLibre();
    this.calque = []; this.fenetre = [];
  }

  private premierLibre() {
    return Array.from({ length: NB_NIVEAUX }, (_, i) => i + 1).find((n) => niveauOuvert(this.joueur, this.donjon, n) && !niveauFini(this.joueur, this.donjon, n)) ?? 1;
  }

  preload() {
    chargerUi(this, []); // portraits : vignettes seulement
    chargerIdentite(this);
  }

  create() {
    decorVivant(this);
    bandeauPierre(this, 'Carte', () => this.scene.start('zaap'));
    texte(this, W / 2, 25, 'Donjons', 21, '#eef2e4', true, 0.5, 0.5).setDepth(2001);
    this.dessiner();
  }

  private g<T extends Phaser.GameObjects.GameObject>(o: T): T { this.calque.push(o); return o; }

  private dessiner() {
    for (const o of this.calque) o.destroy();
    this.calque = [];
    const j = this.joueur, now = Date.now();
    this.g(plaqueRessource(this, W - 16, 14, 'icone_energie', `${energie(j, now)} / ${ENERGIE.max}`, '#8fd3ff', 1).c);

    // liste des donjons, comme SW : image, nom, avancement
    this.g(panneau(this, 18, 60, 350, 642));
    DONJONS.forEach((d, i) => {
      const y = 76 + i * 112, ouvert = donjonOuvert(j, d), sel = d === this.donjon;
      const f = this.g(this.add.graphics().setDepth(1000));
      f.fillStyle(sel ? 0x24301f : 0x141d18, 1).fillRoundedRect(32, y, 322, 100, 10).lineStyle(sel ? 3 : 1.5, sel ? 0xe3b54c : 0x3c4c42, 1).strokeRoundedRect(32, y, 322, 100, 10);
      const em = `icone_symbole_${d.id}`;
      if (this.textures.exists(em)) this.g(this.add.image(84, y + 50, em).setDisplaySize(78, 78).setDepth(1001).setAlpha(ouvert ? 1 : 0.35));
      else {
        this.g(this.add.circle(84, y + 50, 37, 0x0b1210).setStrokeStyle(2, 0x4e5e52).setDepth(1001));
        this.g(texte(this, 84, y + 50, '🔒', 24, '#8a9488', false, 0.5, 0.5).setDepth(1002));
      }
      this.g(texte(this, 136, y + 22, d.nom, 16, ouvert ? '#ffffff' : '#8a9488', true, 0, 0.5).setWordWrapWidth(210));
      if (ouvert) {
        const n = niveauxFinis(j, d);
        this.g(this.add.rectangle(136, y + 70, 150, 10, 0x0b1210).setOrigin(0, 0.5).setStrokeStyle(1, 0x4e5e52).setDepth(1001));
        if (n) this.g(this.add.rectangle(137, y + 70, (148 * n) / NB_NIVEAUX, 8, n === NB_NIVEAUX ? 0xb9e61c : 0xe3b54c).setOrigin(0, 0.5).setDepth(1002));
        this.g(texte(this, 296, y + 70, `${n} / ${NB_NIVEAUX}`, 12, '#c9cfc4', true, 0, 0.5));
        // les symboles des sets qui tombent
        d.sets.forEach((s, k) => this.g(this.add.image(144 + k * 26, y + 46, `rune_set_${s}`).setDisplaySize(22, 22).setDepth(1002)));
      } else this.g(texte(this, 136, y + 58, d.boss ? `Finis ${nomZone(d.zone)} en Normal` : `Avec ${nomZone(d.zone)}, plus tard`, 12, '#93a89b', false, 0, 0.5).setWordWrapWidth(210));
      const z = this.g(this.add.zone(32, y, 322, 100).setOrigin(0).setDepth(1003).setInteractive({ useHandCursor: true }));
      z.on('pointerdown', () => { this.donjon = d; this.niveau = this.premierLibre(); this.dessiner(); });
    });
    const ys = 76 + 3 * 112;
    const sa = this.g(this.add.graphics().setDepth(1000));
    sa.fillStyle(0x10171a, 0.8).fillRoundedRect(32, ys, 322, 76, 10).lineStyle(1.5, 0x2f3a3e, 1).strokeRoundedRect(32, ys, 322, 76, 10);
    this.g(texte(this, 52, ys + 26, '🔒 Sanctuaires élémentaires', 15, '#8a9488', true, 0, 0.5));
    this.g(texte(this, 52, ys + 52, 'Essences pour l\'éveil, avec l\'éveil', 12, '#6f7a6c', false, 0, 0.5));
    this.g(this.add.zone(32, ys, 322, 76).setOrigin(0).setDepth(1003).setInteractive({ useHandCursor: true }))
      .on('pointerdown', () => this.message('Les Sanctuaires élémentaires arriveront avec l\'éveil des monstres.'));

    // le donjon choisi
    const d = this.donjon, ouvert = donjonOuvert(j, d);
    this.g(panneau(this, PX, 60, PL, 642));
    this.g(texte(this, PX + 24, 88, d.nom, 22, '#ffffff', true, 0, 0.5));
    this.g(texte(this, PX + 24, 118, d.texte, 12.5, '#c9cfc4', false, 0, 0.5).setWordWrapWidth(640));
    const bi = bouton(this, PX + PL - 76, 92, 120, 38, 'Infos', false, () => this.infos());
    bi.t.setFontSize(15); this.g(bi.fond); this.g(bi.t);
    if (!ouvert) {
      this.g(texte(this, PX + PL / 2, 400, d.boss ? `Finis ${nomZone(d.zone)} en Normal pour ouvrir ce donjon.` : `Ce donjon s'ouvrira avec ${nomZone(d.zone)}, dans une prochaine version.`, 17, '#ffe08a', true, 0.5, 0.5));
      return;
    }

    // les 10 niveaux, du plus haut au plus bas (comme SW : B10 en tête)
    for (let n = NB_NIVEAUX; n >= 1; n--) this.ligne(d, n, 150 + (NB_NIVEAUX - n) * 54);
  }

  /** Un niveau : boss, runes, CLEARED, GO. */
  private ligne(d: Donjon, n: number, y: number) {
    const j = this.joueur, b = NIVEAUX[n - 1], [rmin, rmax] = RUNES_NIVEAU[n - 1];
    const ok = niveauOuvert(j, d, n), fini = niveauFini(j, d, n), suivant = ok && !fini;
    const f = this.g(this.add.graphics().setDepth(1000));
    f.fillStyle(suivant ? 0x24301f : n % 2 ? 0x16211c : 0x1a2620, ok ? 1 : 0.6).fillRoundedRect(PX + 20, y, PL - 40, 48, 8);
    if (suivant) f.lineStyle(2, 0xb9e61c, 1).strokeRoundedRect(PX + 20, y, PL - 40, 48, 8);
    // portrait du boss
    if (d.boss) {
      const p = portrait(this, d.boss, PX + 52, y + 24, 40, true);
      this.g(p.sp); this.g(p.masque);
      if (!ok) p.sp.setAlpha(0.35).setTint(0x555555);
    }
    this.g(texte(this, PX + 90, y + 24, `Niveau ${n}`, 17, ok ? '#ffffff' : '#5f6a5c', true, 0, 0.5));
    this.g(etoilesTexte(this, PX + 200, y + 15, b.etoiles, ok));
    this.g(texte(this, PX + 200, y + 34, `Boss niv. ${b.niveau}`, 12, ok ? '#ffd7cf' : '#5f6a5c', false, 0, 0.5));
    this.g(texte(this, PX + 330, y + 24, `Runes ${rmin === rmax ? rmin : `${rmin} à ${rmax}`}★${n >= 8 ? ' · Rare+' : ''}`, 13, ok ? '#d9b3ff' : '#5f6a5c', false, 0, 0.5));
    if (!fini && ok) this.g(texte(this, PX + 520, y + 24, n <= 5 ? `1er passage : rune ${Math.min(6, rmax + 1)}★` : '1er passage : pierre parfaite', 12, '#ffe08a', true, 0, 0.5));
    if (fini) {
      const t = this.g(texte(this, PX + 590, y + 24, 'CLEARED', 20, '#ffd35a', true, 0.5, 0.5).setAngle(-8).setStroke('#6b3d08', 4));
      this.g(this.add.rectangle(t.x, t.y, t.width + 18, t.height + 2).setStrokeStyle(3, 0xffd35a, 0.9).setAngle(-8).setDepth(t.depth));
    }
    if (!ok) this.g(texte(this, PX + 520, y + 24, `🔒 Finis le niveau ${n - 1}`, 12, '#6f7a6c', false, 0, 0.5));
    // GO
    const g = bouton(this, PX + PL - 104, y + 24, 128, 38, 'GO', ok, () => {
      if (!ok) return this.message(`Finis le niveau ${n - 1} pour ouvrir le niveau ${n}.`);
      this.scene.start('preparation', { stage: cleDonjon(d.id, n) });
    });
    g.t.setFontSize(17); this.g(g.fond); this.g(g.t);
    for (const o of coutBouton(this, g, b.cout)) this.g(o).setAlpha(ok ? 1 : 0.5);
    if (!ok) { g.fond.setAlpha(0.5); g.t.setAlpha(0.6); }
  }

  /** Fenêtre « Infos » : butin possible du niveau choisi (‹ ›), comme SW. */
  private infos() {
    for (const o of this.fenetre) o.destroy();
    this.fenetre = [];
    const f = <T extends Phaser.GameObjects.GameObject>(o: T): T => { this.fenetre.push(o); return o; };
    const d = this.donjon, n = this.niveau, [rmin, rmax] = RUNES_NIVEAU[n - 1], P = 4000;
    const fermer = () => { for (const o of this.fenetre) o.destroy(); this.fenetre = []; };
    f(this.add.rectangle(0, 0, W, 720, 0x000000, 0.6).setOrigin(0).setDepth(P).setInteractive()).on('pointerdown', fermer);
    const cx = W / 2, fx = cx - 330, fy = 110;
    f(panneau(this, fx, fy, 660, 500)).setDepth(P + 1);
    f(this.add.zone(fx, fy, 660, 500).setOrigin(0).setDepth(P + 1).setInteractive());
    f(texte(this, cx, fy + 30, `${d.nom} · Infos`, 20, '#ffffff', true, 0.5, 0.5).setDepth(P + 2));
    // choix du niveau
    const bg = bouton(this, cx - 120, fy + 74, 44, 36, '‹', false, () => { this.niveau = Math.max(1, n - 1); this.infos(); }, P + 2);
    const bd = bouton(this, cx + 120, fy + 74, 44, 36, '›', false, () => { this.niveau = Math.min(NB_NIVEAUX, n + 1); this.infos(); }, P + 2);
    for (const b of [bg, bd]) { f(b.fond); f(b.t); }
    f(texte(this, cx, fy + 74, `Niveau ${n}`, 18, OR, true, 0.5, 0.5).setDepth(P + 2));
    f(texte(this, fx + 40, fy + 124, `Runes ${rmin === rmax ? rmin : `${rmin} à ${rmax}`}★${n >= 8 ? ', grade Rare ou mieux' : ''}`, 15, '#d9b3ff', true, 0, 0.5).setDepth(P + 2));
    d.sets.forEach((s, k) => {
      const y = fy + 162 + k * 46;
      f(this.add.image(fx + 62, y, `rune_set_${s}`).setDisplaySize(36, 36).setDepth(P + 2));
      f(texte(this, fx + 94, y - 9, `${SETS[s].dieu} · ${SETS[s].nom} (${SETS[s].pieces} pièces)`, 14, '#ffffff', true, 0, 0.5).setDepth(P + 2));
      f(texte(this, fx + 94, y + 11, SETS[s].effet, 12, '#c9cfc4', false, 0, 0.5).setDepth(P + 2));
    });
    const autres: [string | null, string][] = [
      ['kamas_tas', 'Kamas'], ['pierre_ame', 'Pierre d\'âme (rare)'],
      ...(n >= 6 ? [['pierre_parfaite', 'Pierre parfaite (très rare)'] as [string, string]] : []),
      ...(n >= 3 ? [[this.textures.exists(`icone_symbole_${d.id}`) ? `icone_symbole_${d.id}` : null, d.symbole] as [string | null, string]] : []),
    ];
    autres.forEach(([ic, l], k) => {
      const x = fx + 40 + (k % 2) * 310, y = fy + 420 + Math.floor(k / 2) * 44;
      if (ic) f(this.add.image(x + 18, y, ic).setDisplaySize(34, 34).setDepth(P + 2));
      f(texte(this, x + 44, y, l, 14, '#e9efe6', false, 0, 0.5).setDepth(P + 2));
    });
    void CHANCES;
    const bf = bouton(this, cx + 270, fy + 30, 40, 36, '✕', false, fermer, P + 2);
    f(bf.fond); f(bf.t);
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

/** Étoiles du boss (texte doré). */
function etoilesTexte(scene: Phaser.Scene, x: number, y: number, n: number, ok: boolean) {
  return texte(scene, x, y, '★'.repeat(n), 13, ok ? '#ffcf4a' : '#5f6a5c', true, 0, 0.5);
}
