import Phaser from 'phaser';
import { chargerIdentite, runeMedaillon } from './identite';
import { charger, sauver } from './sauvegarde';
import type { Joueur } from '../sim/joueur';
import { ENERGIE, energie } from '../sim/energie';
import { DIFFICULTES, stage, zone } from '../sim/stages';
import { DONJONS, NB_NIVEAUX, cleDonjon, niveauFini } from '../sim/donjons';
import { selection, vendreRunes } from '../sim/inventaire';
import {
  EXPLORATIONS, SEUILS_EXPLORATION, combatsExploration, demanderArret, lancerExploration, lancerRepetition, recevoirExploration, repetitionActive, resume,
  type Repetition,
} from '../sim/repetition';
import { OR, POLICE, W, bouton, boutonOr, chargerUi, coutBouton, fmt, panneau, plaqueRessource, texte } from './ui';

/**
 * Fenêtres « Combats à répétition » et « Combat d'exploration », par-dessus l'île, disposées comme SW
 * (maquette « Répétition : » 1C 2A 3 4A 5A, 29 nov. 2026 ; vidéo de Mathis).
 * Répétition : à gauche les résultats (nombre de fois, défaites, temps total / moyen / meilleur), « Sélection du donjon » et
 * « Rejouer » ; à droite le butin (runes en grille), « Historique », « Vente sélective ».
 * Exploration : à gauche l'exploration en cours ; à droite les donjons, le niveau, la durée (2 / 4 / 8 h) et « Démarrer le combat ».
 */
type Mode = 'repetition' | 'exploration';
const FX = 70, FY = 64, FL = W - 140, FH = 600, P = 100;
const GX = FX + 24, GL = 520, DX = FX + 570, DL = FL - 594;

export const nomStage = (cle: string) => {
  const s = stage(cle);
  return s.donjon ? s.nom : `${zone(s.zone).nom} ${s.numero} · ${DIFFICULTES[s.dif]}`;
};
const duree = (ms: number) => {
  const s = Math.round(ms / 1000), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
  return h ? `${h} h ${String(m).padStart(2, '0')} min` : `${m}:${String(s % 60).padStart(2, '0')}`;
};

export class RepetitionScene extends Phaser.Scene {
  private joueur!: Joueur;
  private mode: Mode = 'repetition';
  /** Côté droit de la répétition : butin, historique ou choix du lieu. */
  private droite: 'butin' | 'historique' | 'choix' = 'butin';
  private page = 0;
  /** Exploration : donjon, niveau, durée choisis ; butin reçu à montrer. */
  private choixDonjon = 0;
  private choixNiveau = 1;
  private choixDuree: 0 | 1 | 2 = 0;
  private recu?: { runes: number[]; parfaites: number; pierresAme: number; symboles: number; cle: string };
  private calque: Phaser.GameObjects.GameObject[] = [];
  private fenetre: Phaser.GameObjects.GameObject[] = [];
  private avis?: Phaser.GameObjects.Container;

  constructor() { super('repetition'); }

  init(data: { mode?: Mode }) {
    this.mode = data?.mode ?? 'repetition';
    this.joueur = charger();
    this.droite = this.joueur.repetition ? 'butin' : 'choix';
    this.page = 0; this.recu = undefined; this.calque = []; this.fenetre = [];
    const d = DONJONS.findIndex((x) => niveauFini(this.joueur, x, 1));
    this.choixDonjon = Math.max(0, d);
    const fin = Array.from({ length: NB_NIVEAUX }, (_, i) => i + 1).filter((n) => niveauFini(this.joueur, DONJONS[this.choixDonjon], n));
    this.choixNiveau = fin.length ? fin[fin.length - 1] : 1;
  }

  preload() {
    chargerUi(this, []);
    chargerIdentite(this);
  }

  create() {
    // voile : l'île reste derrière, comme SW
    this.add.rectangle(0, 0, W, 720, 0x000000, 0.55).setOrigin(0).setDepth(P - 1).setInteractive();
    this.dessiner();
    this.time.addEvent({ delay: 1000, loop: true, callback: () => this.rafraichir() });
  }

  private fermer() {
    this.events.emit('fermee');
    this.scene.stop();
  }

  /** Chaque seconde : rattrape les combats finis et redessine ce qui bouge. */
  private rafraichir() {
    if (this.fenetre.length) return;
    const avant = JSON.stringify([this.joueur.repetition?.combats.length, this.joueur.repetition?.arret]);
    this.joueur = charger();
    const enCours = this.mode === 'repetition' ? repetitionActive(this.joueur) : !!this.joueur.exploration;
    if (enCours || avant !== JSON.stringify([this.joueur.repetition?.combats.length, this.joueur.repetition?.arret])) this.dessiner();
  }

  private g<T extends Phaser.GameObjects.GameObject>(o: T): T { this.calque.push(o); return o; }
  private t(x: number, y: number, s: string, taille: number, couleur: string, gras = false, ox = 0, oy = 0.5) {
    return this.g(texte(this, x, y, s, taille, couleur, gras, ox, oy).setDepth(P + 2));
  }
  private bt(x: number, y: number, l: number, h: number, s: string, vert: boolean, action: () => void, taille = 15) {
    const b = bouton(this, x, y, l, h, s, vert, action, P + 3);
    b.t.setFontSize(taille); this.g(b.fond); this.g(b.t);
    return b;
  }

  private faire(f: (j: Joueur) => Joueur) {
    try { this.joueur = f(charger()); sauver(this.joueur); } catch (e) { this.message((e as Error).message); }
    this.dessiner();
  }

  private dessiner() {
    for (const o of this.calque) o.destroy();
    this.calque = [];
    const j = this.joueur, now = Date.now();
    this.g(panneau(this, FX, FY, FL, FH)).setDepth(P);
    this.g(this.add.zone(FX, FY, FL, FH).setOrigin(0).setDepth(P).setInteractive());
    this.t(FX + 28, FY + 32, this.mode === 'repetition' ? 'Combats à répétition' : 'Combat d\'exploration', 21, '#ffe9b0', true);
    this.bt(FX + FL - 34, FY + 32, 44, 40, '✕', false, () => this.fermer(), 18);
    this.g(plaqueRessource(this, FX + FL - 72, FY + 15, 'icone_energie', `${energie(j, now)} / ${ENERGIE.max}`, '#8fd3ff', 1, P + 2).c);
    // cadre gauche
    const gfx = this.g(this.add.graphics().setDepth(P + 1));
    gfx.fillStyle(0x0b1210, 0.9).fillRoundedRect(GX, FY + 70, GL, FH - 160, 10).lineStyle(1.5, 0x3c4c42, 1).strokeRoundedRect(GX, FY + 70, GL, FH - 160, 10);
    gfx.fillStyle(0x0b1210, 0.9).fillRoundedRect(DX, FY + 70, DL, FH - 94, 10).lineStyle(1.5, 0x3c4c42, 1).strokeRoundedRect(DX, FY + 70, DL, FH - 94, 10);
    if (this.mode === 'repetition') this.repetition(); else this.exploration();
  }

  // ───────────── combats à répétition ─────────────

  private repetition() {
    const j = this.joueur, r = j.repetition, now = Date.now(), cy = FY + 70;
    if (!r) this.t(GX + GL / 2, cy + (FH - 160) / 2, 'Sélectionne le donjon pour les combats à répétition.', 15, '#e9efe6', true, 0.5);
    else {
      const res = resume(r), actif = repetitionActive(j);
      this.t(GX + 20, cy + 26, `Nb de fois  ↻ ${res.fois} / ${r.total}`, 16, '#ffffff', true);
      this.t(GX + GL / 2, cy + 70, actif ? 'Combats à répétition en cours' : 'Résultats des combats à répétition', 18, '#ffe9b0', true, 0.5);
      this.t(GX + GL / 2, cy + 98, nomStage(r.cle), 14, OR, true, 0.5);
      this.t(GX + GL / 2, cy + 124, `↻ ${res.fois} / ${r.total} fois${res.defaites ? `  (Défaite en combat : ${res.defaites} fois)` : ''}`, 14, '#c9cfc4', false, 0.5);
      // combat en cours : sa jauge
      if (actif && r.enCours) {
        const v = Math.min(1, (now - r.enCours.debut) / (r.enCours.fin - r.enCours.debut));
        this.t(GX + 40, cy + 166, `Combat ${res.fois + 1} en cours…`, 13, '#8fd3ff', true);
        this.t(GX + GL - 40, cy + 166, duree(Math.max(0, r.enCours.fin - now)), 13, '#8fd3ff', true, 1);
        this.g(this.add.rectangle(GX + 40, cy + 188, GL - 80, 12, 0x060a08).setOrigin(0, 0.5).setStrokeStyle(1, 0x4e5e52).setDepth(P + 2));
        this.g(this.add.rectangle(GX + 42, cy + 188, (GL - 84) * v, 8, 0x4ab8f0).setOrigin(0, 0.5).setDepth(P + 3));
      }
      // temps, comme SW
      const lignes: [string, string][] = [['Temps de complétion total', duree(res.total)], ['Temps moyen de complétion', duree(res.moyen)], ['Meilleur temps pour 1 fois', duree(res.meilleur)]];
      lignes.forEach(([a, b], k) => {
        const y = cy + 232 + k * 30;
        this.t(GX + 60, y, a, 14, '#e9efe6');
        this.t(GX + GL - 60, y, res.fois ? b : '—', 14, '#ffffff', true, 1);
      });
      const raison = { fini: 'Les combats à répétition sont terminés.', energie: 'Arrêtés : il n\'y a plus assez d\'énergie.', demande: 'Les combats à répétition ont été interrompus.', equipe: 'Arrêtés : un monstre de l\'équipe a disparu.' };
      if (r.arret) this.t(GX + GL / 2, cy + 352, raison[r.arret], 14, r.arret === 'fini' ? '#7fd05a' : '#ffb08a', true, 0.5);
      else if (r.arreter) this.t(GX + GL / 2, cy + 352, 'Arrêt prévu après ce combat.', 14, '#ffe08a', true, 0.5);
      else this.t(GX + GL / 2, cy + 352, 'Tu peux fermer cette fenêtre : les combats continuent.', 13, '#93a89b', false, 0.5);
    }
    // boutons du bas
    const by = FY + FH - 50;
    this.bt(GX + 110, by, 210, 46, 'Sélection du donjon', this.droite === 'choix', () => { this.droite = 'choix'; this.dessiner(); });
    if (r && repetitionActive(j)) {
      if (!r.arreter) this.bt(GX + GL - 110, by, 210, 46, 'Arrêter', false, () => this.faire((k) => demanderArret(k)));
    } else if (r) {
      const b = this.bt(GX + GL - 110, by, 210, 46, 'Rejouer', true, () => this.rejouer(r));
      coutBouton(this, b, `${stage(r.cle).cout} ×${r.total}`).forEach((o) => this.g(o));
    }
    // à droite
    if (this.droite === 'choix' || !r) this.choix();
    else if (this.droite === 'historique') this.historique();
    else this.butin(r);
  }

  private rejouer(r: Repetition) {
    this.faire((k) => {
      const e = k.equipe;
      const l = lancerRepetition({ ...k, equipe: r.equipe }, r.cle, r.total, (Date.now() ^ (Math.random() * 1e9)) >>> 0, Date.now());
      return { ...l, equipe: e };
    });
    this.droite = 'butin'; this.page = 0;
    this.dessiner();
  }

  /** Choix du lieu, comme SW (Carte du monde : Scénario, Donjons). */
  private choix() {
    const cy = FY + 70;
    this.t(DX + 20, cy + 26, 'Carte du monde', 15, OR, true);
    const lieux: [string, string, string][] = [
      ['Scénario', 'Les stages d\'histoire, dans chaque zone.', 'zaap'],
      ['Donjons', 'Le Donjon des Bouftous et les autres.', 'donjons'],
    ];
    lieux.forEach(([nom, desc, ecran], k) => {
      const y = cy + 60 + k * 96;
      const f = this.g(this.add.graphics().setDepth(P + 2));
      f.fillStyle(0x24301f, 1).fillRoundedRect(DX + 20, y, DL - 40, 80, 10).lineStyle(1.5, 0xe3b54c, 0.8).strokeRoundedRect(DX + 20, y, DL - 40, 80, 10);
      this.t(DX + 44, y + 28, nom, 19, '#ffffff', true);
      this.t(DX + 44, y + 54, desc, 13, '#c9cfc4');
      this.g(this.add.zone(DX + 20, y, DL - 40, 80).setOrigin(0).setDepth(P + 4).setInteractive({ useHandCursor: true }))
        .on('pointerdown', () => { this.events.emit('fermee'); this.scene.stop(); this.scene.get('ile').scene.start(ecran); });
    });
    this.t(DX + DL / 2, cy + 300, 'Choisis un stage, coche « Combats à rép. » dans la préparation\nd\'équipe, puis lance : les combats tournent pendant que tu joues.', 13, '#93a89b', false, 0.5).setAlign('center');
    if (this.joueur.repetition) this.bt(DX + DL - 90, FY + FH - 50, 150, 40, 'Récompenses', false, () => { this.droite = 'butin'; this.dessiner(); });
  }

  private butin(r: Repetition) {
    const cy = FY + 70, b = r.butin;
    this.t(DX + 20, cy + 26, 'Récompense obtenue', 15, OR, true);
    this.bt(DX + DL - 76, cy + 26, 120, 34, 'Historique', false, () => { this.droite = 'historique'; this.dessiner(); }, 13);
    const totaux: [string, string][] = [['kamas_tas', fmt(b.kamas)], ['pierre_ame', `${b.pierresAme}`], ['pierre_parfaite', `${b.parfaites}`], ['icone_energie', `${b.energie}`]];
    if (b.symboles) totaux.push(['icone_symbole_bouftous', `${b.symboles}`]);
    totaux.forEach(([ic, n], k) => {
      const x = DX + 30 + k * 104;
      this.g(this.add.image(x + 14, cy + 66, ic).setDisplaySize(30, 30).setDepth(P + 2));
      this.t(x + 34, cy + 66, n, 15, '#ffffff', true);
    });
    if (b.monstres.length) this.t(DX + DL - 20, cy + 66, `+${b.monstres.length} monstre${b.monstres.length > 1 ? 's' : ''}`, 13, '#ffe08a', true, 1);
    // runes en grille (5 × 4), page par page
    const runes = (this.joueur.runes ?? []).filter((x) => b.runes.includes(x.uid));
    const parPage = 20, pages = Math.max(1, Math.ceil(runes.length / parPage));
    this.page = Math.min(this.page, pages - 1);
    if (!runes.length) this.t(DX + DL / 2, cy + 240, b.runes.length ? 'Les runes de cette série ont été vendues.' : 'Pas encore de rune.', 14, '#93a89b', false, 0.5);
    runes.slice(this.page * parPage, (this.page + 1) * parPage).forEach((x, k) => {
      const t = 74, px = DX + 60 + (k % 5) * 92, py = cy + 124 + Math.floor(k / 5) * 84;
      for (const o of runeMedaillon(this, x, px, py, t, { profondeur: P + 2 })) this.g(o);
    });
    if (pages > 1) {
      this.bt(DX + DL / 2 - 70, FY + FH - 92, 40, 30, '‹', false, () => { this.page = Math.max(0, this.page - 1); this.dessiner(); });
      this.t(DX + DL / 2, FY + FH - 92, `${this.page + 1} / ${pages}`, 13, '#c9cfc4', true, 0.5);
      this.bt(DX + DL / 2 + 70, FY + FH - 92, 40, 30, '›', false, () => { this.page = Math.min(pages - 1, this.page + 1); this.dessiner(); });
    }
    this.t(DX + 20, FY + FH - 50, `${b.runes.length} rune${b.runes.length > 1 ? 's' : ''} gagnée${b.runes.length > 1 ? 's' : ''}`, 13, '#d9b3ff', true);
    if (runes.length) this.bt(DX + DL - 90, FY + FH - 50, 160, 40, 'Vente sélective', false, () => this.venteSelective(runes.map((x) => x.uid)));
  }

  private historique() {
    const cy = FY + 70, h = this.joueur.historiqueRepetition ?? [];
    this.t(DX + 20, cy + 26, 'Historique', 15, OR, true);
    this.bt(DX + DL - 76, cy + 26, 120, 34, 'Récompenses', false, () => { this.droite = 'butin'; this.dessiner(); }, 13);
    if (!h.length) this.t(DX + DL / 2, cy + 200, 'Aucune série finie pour l\'instant.', 14, '#93a89b', false, 0.5);
    h.forEach((x, k) => {
      const y = cy + 60 + k * 44;
      this.g(this.add.rectangle(DX + 16, y, DL - 32, 40, k % 2 ? 0x141d18 : 0x18231d).setOrigin(0).setDepth(P + 2));
      this.t(DX + 28, y + 13, nomStage(x.cle), 13, '#ffffff', true);
      this.t(DX + 28, y + 30, new Date(x.fin).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }), 11, '#93a89b');
      this.t(DX + DL - 200, y + 13, `${x.fois} fois${x.defaites ? ` · ${x.defaites} déf.` : ''}`, 12.5, '#e9efe6', false);
      this.t(DX + DL - 200, y + 30, `moy. ${duree(x.moyen)}`, 11, '#93a89b');
      this.t(DX + DL - 28, y + 20, `${x.runes} runes`, 12.5, '#d9b3ff', true, 1);
    });
  }

  /** Vente sélective des runes de la série : jusqu'à N★ et tel grade, jamais montées ni portées. */
  private venteSelective(uids: number[], etoiles = 3, grade = 1) {
    for (const o of this.fenetre) o.destroy();
    this.fenetre = [];
    const f = <T extends Phaser.GameObjects.GameObject>(o: T): T => { this.fenetre.push(o); return o; };
    const fermer = () => { for (const o of this.fenetre) o.destroy(); this.fenetre = []; };
    const Q = P + 50, cx = W / 2;
    f(this.add.rectangle(0, 0, W, 720, 0x000000, 0.5).setOrigin(0).setDepth(Q).setInteractive()).on('pointerdown', fermer);
    f(panneau(this, cx - 260, 200, 520, 300)).setDepth(Q + 1);
    f(this.add.zone(cx - 260, 200, 520, 300).setOrigin(0).setDepth(Q + 1).setInteractive());
    f(texte(this, cx, 232, 'Vente sélective', 20, '#ffffff', true, 0.5, 0.5).setDepth(Q + 2));
    const sel = selection(this.joueur, etoiles, grade).filter((u) => uids.includes(u));
    const prix = sel.length ? vendreRunes(this.joueur, sel).kamas : 0;
    const GRADES = ['Commune', 'Magique', 'Rare', 'Héroïque', 'Légendaire'];
    const ligne = (y: number, nom: string, val: string, moins: () => void, plus: () => void) => {
      f(texte(this, cx - 200, y, nom, 15, '#e9efe6', false, 0, 0.5).setDepth(Q + 2));
      for (const [s, a, x] of [['‹', moins, cx + 30], ['›', plus, cx + 190]] as [string, () => void, number][]) {
        const b = bouton(this, x, y, 40, 32, s, false, a, Q + 2); f(b.fond); f(b.t);
      }
      f(texte(this, cx + 110, y, val, 15, OR, true, 0.5, 0.5).setDepth(Q + 2));
    };
    ligne(290, 'Étoiles, jusqu\'à', `${etoiles}★`, () => this.venteSelective(uids, Math.max(1, etoiles - 1), grade), () => this.venteSelective(uids, Math.min(6, etoiles + 1), grade));
    ligne(336, 'Grade, jusqu\'à', GRADES[grade], () => this.venteSelective(uids, etoiles, Math.max(0, grade - 1)), () => this.venteSelective(uids, etoiles, Math.min(4, grade + 1)));
    f(texte(this, cx, 386, sel.length ? `${sel.length} rune${sel.length > 1 ? 's' : ''} de cette série · ${fmt(prix)} kamas` : 'Aucune rune de cette série ne correspond.', 14, '#d9b3ff', true, 0.5, 0.5).setDepth(Q + 2));
    const b = bouton(this, cx + 120, 450, 180, 44, 'Vendre', true, () => {
      if (!sel.length) return;
      fermer();
      this.faire((k) => vendreRunes(k, sel).joueur);
      this.message(`${sel.length} rune${sel.length > 1 ? 's' : ''} vendue${sel.length > 1 ? 's' : ''} : +${fmt(prix)} kamas`);
    }, Q + 2);
    f(b.fond); f(b.t);
    if (!sel.length) b.griser();
    const a = bouton(this, cx - 120, 450, 180, 44, 'Annuler', false, fermer, Q + 2); f(a.fond); f(a.t);
  }

  // ───────────── combat d'exploration ─────────────

  private exploration() {
    const j = this.joueur, e = j.exploration, now = Date.now(), cy = FY + 70;
    // à gauche : l'exploration en cours, ou le butin reçu
    if (e) {
      const fini = now >= e.fin, v = Math.min(1, (now - e.debut) / (e.fin - e.debut));
      this.t(GX + GL / 2, cy + 60, fini ? 'Exploration terminée !' : 'Exploration en cours', 19, fini ? '#b9e61c' : '#ffe9b0', true, 0.5);
      this.t(GX + GL / 2, cy + 92, nomStage(e.cle), 15, OR, true, 0.5);
      this.t(GX + GL / 2, cy + 122, `${e.combats} combats`, 14, '#c9cfc4', false, 0.5);
      this.g(this.add.rectangle(GX + 50, cy + 170, GL - 100, 16, 0x060a08).setOrigin(0, 0.5).setStrokeStyle(1, 0x4e5e52).setDepth(P + 2));
      this.g(this.add.rectangle(GX + 52, cy + 170, (GL - 104) * v, 12, fini ? 0xb9e61c : 0x4ab8f0).setOrigin(0, 0.5).setDepth(P + 3));
      this.t(GX + GL / 2, cy + 200, fini ? 'Le butin t\'attend.' : `Fin dans ${duree(e.fin - now)}`, 14, '#ffffff', true, 0.5);
      if (fini) {
        const b = boutonOr(this, GX + GL / 2, cy + 280, 220, 54, 'Recevoir', () => {
          try {
            const r = recevoirExploration(charger(), Date.now());
            this.joueur = r.joueur; sauver(r.joueur);
            this.recu = { runes: r.runes, parfaites: r.parfaites, pierresAme: r.pierresAme, symboles: r.symboles, cle: e.cle };
          } catch (err) { this.message((err as Error).message); }
          this.dessiner();
        });
        this.g(b.fond); this.g(b.t);
      } else this.t(GX + GL / 2, cy + 280, 'Les combats d\'exploration se poursuivent même hors ligne.', 13, '#93a89b', false, 0.5);
    } else if (this.recu) {
      const r = this.recu;
      this.t(GX + GL / 2, cy + 36, `Butin de l'exploration · ${nomStage(r.cle)}`, 15, '#ffe9b0', true, 0.5);
      const tot: [string, number][] = [['pierre_ame', r.pierresAme], ['pierre_parfaite', r.parfaites], ['icone_symbole_bouftous', r.symboles]];
      tot.forEach(([ic, n], k) => {
        this.g(this.add.image(GX + 140 + k * 120, cy + 76, ic).setDisplaySize(32, 32).setDepth(P + 2));
        this.t(GX + 162 + k * 120, cy + 76, `${n}`, 15, '#ffffff', true);
      });
      const runes = (j.runes ?? []).filter((x) => r.runes.includes(x.uid)).slice(0, 20);
      runes.forEach((x, k) => { for (const o of runeMedaillon(this, x, GX + 60 + (k % 5) * 100, cy + 140 + Math.floor(k / 5) * 84, 74, { profondeur: P + 2 })) this.g(o); });
      this.t(GX + GL / 2, cy + 470, `${r.runes.length} rune${r.runes.length > 1 ? 's' : ''}${r.runes.length > 20 ? ' (les 20 premières ici, toutes dans l\'inventaire)' : ''}`, 13, '#d9b3ff', true, 0.5);
    } else this.t(GX + GL / 2, cy + (FH - 160) / 2, 'Choisis un donjon à explorer.', 15, '#e9efe6', true, 0.5);
    this.t(GX + 20, FY + FH - 50, 'Butin des combats, sans kamas, énergie ni XP.', 12.5, '#93a89b');

    // à droite : donjon, niveau, durée
    this.t(DX + 20, cy + 26, 'Liste des combats d\'exploration', 15, OR, true);
    DONJONS.forEach((d, k) => {
      const ouvert = niveauFini(j, d, 1), x = DX + 20 + k * ((DL - 40) / 3), l = (DL - 40) / 3 - 8;
      const b = this.bt(x + l / 2, cy + 66, l, 40, ouvert ? d.nom.replace('Donjon des ', '').replace('Antre du ', '').replace('Cimetière des ', '') : '🔒', k === this.choixDonjon, () => {
        if (!ouvert) return this.message('Gagne d\'abord le niveau 1 de ce donjon.');
        this.choixDonjon = k; this.choixNiveau = 1; this.dessiner();
      }, 14);
      if (!ouvert) { b.fond.setAlpha(0.5); b.t.setAlpha(0.6); }
    });
    const d = DONJONS[this.choixDonjon];
    if (!niveauFini(j, d, 1)) {
      this.t(DX + DL / 2, cy + 240, 'Gagne au moins un niveau d\'un donjon pour l\'explorer.', 14, '#93a89b', false, 0.5);
      return;
    }
    this.t(DX + 20, cy + 112, 'Niveau', 13, '#c9cfc4', true);
    for (let n = 1; n <= NB_NIVEAUX; n++) {
      const ok = niveauFini(j, d, n), x = DX + 46 + (n - 1) * ((DL - 60) / NB_NIVEAUX);
      const b = this.bt(x, cy + 142, 40, 36, `${n}`, n === this.choixNiveau, () => { if (ok) { this.choixNiveau = n; this.dessiner(); } else this.message(`Gagne le niveau ${n} pour l'explorer.`); }, 14);
      if (!ok) { b.fond.setAlpha(0.4); b.t.setAlpha(0.5); }
    }
    const cle = cleDonjon(d.id, this.choixNiveau), meilleur = j.tempsRepetition?.[cle];
    this.t(DX + DL / 2, cy + 186, `${d.nom} · niveau ${this.choixNiveau}`, 16, '#ffffff', true, 0.5);
    this.t(DX + DL / 2, cy + 212, meilleur ? `Meilleure moyenne sur 30 combats à répétition : ${duree(meilleur)}` : 'Fais 30 combats à répétition sans défaite ici pour gagner des combats en plus.', 12, '#93a89b', false, 0.5);
    // trois durées
    EXPLORATIONS.forEach((x, k) => {
      const l = (DL - 60) / 3, bx = DX + 20 + k * (l + 10), by = cy + 240, sel = k === this.choixDuree;
      const f = this.g(this.add.graphics().setDepth(P + 2));
      f.fillStyle(sel ? 0x2c3a1c : 0x18231d, 1).fillRoundedRect(bx, by, l, 92, 10).lineStyle(sel ? 3 : 1.5, sel ? 0xb9e61c : 0x3c4c42, 1).strokeRoundedRect(bx, by, l, 92, 10);
      this.t(bx + l / 2 - 34, by + 30, `${x.heures} h`, 18, '#ffffff', true, 0.5);
      this.g(this.add.image(bx + l / 2 + 4, by + 30, 'icone_energie').setDisplaySize(22, 22).setDepth(P + 3));
      this.t(bx + l / 2 + 18, by + 30, `${x.cout}`, 16, '#8fd3ff', true);
      this.t(bx + l / 2, by + 66, `${combatsExploration(j, cle, k as 0 | 1 | 2)} fois`, 15, OR, true, 0.5);
      this.g(this.add.zone(bx, by, l, 92).setOrigin(0).setDepth(P + 4).setInteractive({ useHandCursor: true }))
        .on('pointerdown', () => { this.choixDuree = k as 0 | 1 | 2; this.dessiner(); });
    });
    this.t(DX + DL / 2, cy + 358, `Pour 2 h : 45 combats, puis 47 / 50 / 52 / 55 sous ${SEUILS_EXPLORATION.map((s) => s / 1000).join(' / ')} s de moyenne.`, 11.5, '#7d9184', false, 0.5);
    const b = this.bt(DX + DL / 2, FY + FH - 50, 240, 48, 'Démarrer le combat', true, () => this.faire((k) => {
      const r = lancerExploration(k, cle, this.choixDuree, (Date.now() ^ (Math.random() * 1e9)) >>> 0, Date.now());
      this.recu = undefined;
      return r;
    }), 16);
    if (e) { b.griser(); this.t(DX + DL / 2, FY + FH - 88, 'Une exploration est déjà en cours.', 12, '#ffb08a', true, 0.5); }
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
