import Phaser from 'phaser';
import { bandeauPierre, chargerIdentite, decorVivant } from './identite';
import { charger, sauver } from './sauvegarde';
import type { Joueur } from '../sim/joueur';
import {
  COFFRES, MISSIONS, avantRemise, coffreOuvrable, compte, etatMissions, finie, ouvrirCoffre, peutRecevoir, points, recevoirMission, recevoirTout,
  type Coffre,
} from '../sim/missions';
import {
  JOURS_RETOUR, avancementRetour, jourRetour, joursRestants, peutRecevoirRetour, recevoirRetour, recueRetour, retourActif, type MissionRetour,
} from '../sim/retour';
import { OR, POLICE, W, bouton, chargerUi, fmt, iconeContenu, panneau, texte, texteContenu } from './ui';

/**
 * Missions, disposées comme SW (maquette « Missions : » 1B 2A 3A 4A, 28 nov. 2026) : trois onglets en haut,
 * Missions Retour (7 jours, seulement après une absence), Mission quotidienne (jauge de 100 points et 5 coffres,
 * une ligne par mission avec sa jauge et « Recevoir »), Trophées (grisé, plus tard).
 */
const X0 = 110, LARG = W - 220;
type Onglet = 'retour' | 'jour';

/** Écran où aller pour une mission Retour (clé de compteur). */
const ECRAN: Record<string, string> = { histoire: 'zaap', energie1: 'zaap', donjon: 'donjons', invoquer: 'invocation', ameliorer: 'cercle', rune: 'cercle', mine: 'ile' };

export class MissionsScene extends Phaser.Scene {
  private joueur!: Joueur;
  private onglet: Onglet = 'jour';
  private jour = 1;
  private calque: Phaser.GameObjects.GameObject[] = [];
  private avis?: Phaser.GameObjects.Container;

  constructor() { super('missions'); }

  init(data?: { onglet?: Onglet }) {
    this.joueur = charger(); this.calque = [];
    const now = Date.now();
    this.onglet = data?.onglet ?? (retourActif(this.joueur, now) ? 'retour' : 'jour');
    // le premier jour où il reste quelque chose à recevoir
    const ouvert = jourRetour(this.joueur, now);
    const k = JOURS_RETOUR.findIndex((l, i) => i < ouvert && l.some((m) => !recueRetour(this.joueur, i + 1, m)));
    this.jour = k < 0 ? Math.max(1, ouvert) : k + 1;
  }

  preload() {
    chargerUi(this, []);
    chargerIdentite(this);
  }

  create() {
    decorVivant(this);
    bandeauPierre(this, 'Incarnam', () => this.scene.start('ile'));
    texte(this, W / 2, 25, 'Missions', 21, '#eef2e4', true, 0.5, 0.5).setDepth(2001);
    this.dessiner();
    this.time.addEvent({ delay: 30_000, loop: true, callback: () => this.dessiner() });
  }

  private g<T extends Phaser.GameObjects.GameObject>(o: T): T { this.calque.push(o); return o; }

  private faire(f: (j: Joueur) => Joueur, msg?: string) {
    try { this.joueur = f(this.joueur); sauver(this.joueur); if (msg) this.message(msg); } catch (e) { this.message((e as Error).message); }
    this.dessiner();
  }

  private dessiner() {
    for (const o of this.calque) o.destroy();
    this.calque = [];
    const now = Date.now();
    if (this.onglet === 'retour' && !retourActif(this.joueur, now)) this.onglet = 'jour';

    // onglets, comme SW : Missions Retour (s'il y en a), Mission quotidienne, Trophées
    const onglets: [string, Onglet | null][] = [
      ...(retourActif(this.joueur, now) ? [['Missions Retour', 'retour'] as [string, Onglet]] : []),
      ['Mission quotidienne', 'jour'], ['Trophées', null],
    ];
    const lo = 230, x0 = W / 2 - (onglets.length * (lo + 12) - 12) / 2 + lo / 2;
    onglets.forEach(([nom, o], i) => {
      const x = x0 + i * (lo + 12);
      const b = bouton(this, x, 84, lo, 40, o ? nom : `${nom} · bientôt`, this.onglet === o, () => {
        if (!o) return this.message('Les Trophées arriveront plus tard : de grands objectifs pour toute la partie.');
        this.onglet = o; this.dessiner();
      });
      b.t.setFontSize(16); this.g(b.fond); this.g(b.t);
      if (!o) { b.fond.setAlpha(0.5); b.t.setAlpha(0.55); }
      if (o === 'retour' && JOURS_RETOUR.some((l, k) => l.some((m) => peutRecevoirRetour(this.joueur, k + 1, m, now)))) this.pastille(x + lo / 2 - 6, 68);
      if (o === 'jour' && (MISSIONS.some((m) => peutRecevoir(etatMissions(this.joueur, now), m.id)) || COFFRES.some((_, k) => coffreOuvrable(etatMissions(this.joueur, now), k)))) this.pastille(x + lo / 2 - 6, 68);
    });

    this.g(panneau(this, X0, 112, LARG, 596));
    if (this.onglet === 'retour') this.retour(now); else this.quotidienne(now);
  }

  // ───────────── Mission quotidienne ─────────────

  private quotidienne(now: number) {
    const e = etatMissions(this.joueur, now), pts = points(e);
    this.g(texte(this, X0 + 28, 140, `${pts} points de mission atteints`, 18, '#ffffff', true, 0, 0.5));
    const r = avantRemise(now), h = Math.floor(r / 3_600_000), m = Math.floor((r % 3_600_000) / 60_000);
    this.g(texte(this, X0 + LARG - 28, 140, `Nouvelles missions dans ${h} h ${String(m).padStart(2, '0')}`, 13, '#c9cfc4', false, 1, 0.5));

    // jauge de 100 points et ses 5 coffres
    const bx = X0 + 60, bw = LARG - 150, by = 196;
    this.g(this.add.rectangle(bx, by, bw, 14, 0x0b1210).setOrigin(0, 0.5).setStrokeStyle(1.5, 0x4e5e52).setDepth(1000));
    this.g(this.add.rectangle(bx + 2, by, Math.max(0, ((bw - 4) * Math.min(100, pts)) / 100), 10, 0x7fd05a).setOrigin(0, 0.5).setDepth(1001));
    COFFRES.forEach((c, i) => {
      const x = bx + (bw * c.points) / 100, ouvert = e.coffres.includes(i), pret = coffreOuvrable(e, i);
      const g = this.g(this.add.graphics().setDepth(1003));
      coffre(g, ouvert ? 'ouvert' : pret ? 'pret' : 'ferme');
      g.setPosition(x, by - 4);
      this.g(texte(this, x, by + 22, `${c.points}`, 12, pret ? OR : '#c9cfc4', true, 0.5, 0));
      this.g(texte(this, x, by + 38, ouvert ? 'Reçu' : contenu(c), 10.5, ouvert ? '#7f8a7c' : '#e9efe6', false, 0.5, 0).setAlign('center'));
      if (pret) {
        this.tweens.add({ targets: g, scale: 1.12, yoyo: true, repeat: -1, duration: 500 });
        const z = this.g(this.add.zone(x, by - 8, 56, 46).setDepth(1004).setInteractive({ useHandCursor: true }));
        z.on('pointerdown', () => this.faire((j) => ouvrirCoffre(j, i, Date.now()), `Coffre ouvert : ${contenu(c).replace(/\n/g, ', ')}`));
      }
    });

    // une ligne par mission : jauge, points, « Recevoir » (4A)
    const y0 = 300, pas = 36;
    MISSIONS.forEach((mi, k) => {
      const y = y0 + k * pas, fini = finie(e, mi.id), recue = e.recues.includes(mi.id), grise = !!mi.bientot;
      this.ligne(y, pas - 4, k, {
        nom: mi.nom, fait: grise ? 0 : compte(e, mi.id), objectif: mi.objectif, recompense: `+${mi.points} points`,
        etat: grise ? 'bientot' : recue ? 'recu' : fini ? 'pret' : 'encours',
        recevoir: () => this.faire((j) => recevoirMission(j, mi.id, Date.now())),
        aller: () => (grise ? this.message(mi.bientot!) : this.scene.start(mi.ecran ?? 'ile')),
      });
    });

    const nb = MISSIONS.filter((mi) => peutRecevoir(e, mi.id)).length;
    this.g(texte(this, X0 + 28, 676, `${pts} / 100 points · 180 possibles chaque jour`, 13, '#93a89b', false, 0, 0.5));
    if (nb) {
      const b = bouton(this, X0 + LARG - 120, 676, 190, 38, `Tout recevoir (${nb})`, true, () => this.faire((j) => recevoirTout(j, Date.now())));
      b.t.setFontSize(15); this.g(b.fond); this.g(b.t);
    }
  }

  // ───────────── Missions Retour ─────────────

  private retour(now: number) {
    const j = this.joueur, ouvert = jourRetour(j, now);
    // onglets Jour 1…7
    const lj = (LARG - 56 - 6 * 8) / 7;
    JOURS_RETOUR.forEach((l, i) => {
      const n = i + 1, x = X0 + 28 + i * (lj + 8) + lj / 2, dispo = n <= ouvert;
      const fait = l.every((m) => recueRetour(j, n, m));
      const b = bouton(this, x, 146, lj, 38, dispo ? `${fait ? '✓ ' : ''}Jour ${n}` : `🔒 Jour ${n}`, n === this.jour, () => {
        if (!dispo) return this.message(`Le jour ${n} s'ouvre ${n - ouvert === 1 ? 'demain' : `dans ${n - ouvert} jours`}, à 6 h.`);
        this.jour = n; this.dessiner();
      });
      b.t.setFontSize(15); this.g(b.fond); this.g(b.t);
      if (!dispo) { b.fond.setAlpha(0.5); b.t.setAlpha(0.6); }
      if (l.some((m) => peutRecevoirRetour(j, n, m, now))) this.pastille(x + lj / 2 - 6, 130);
    });

    const reste = joursRestants(j, now);
    this.g(texte(this, X0 + 28, 202, 'Bon retour, invocateur ! Chaque jour à 6 h, un nouveau jour de missions s\'ouvre.', 15, '#ffe9b0', true, 0, 0.5));
    this.g(texte(this, X0 + LARG - 28, 202, `Encore ${Math.max(1, reste)} jour${reste > 1 ? 's' : ''}`, 13, '#c9cfc4', false, 1, 0.5));

    JOURS_RETOUR[this.jour - 1].forEach((m, k) => this.ligneRetour(250 + k * 112, m));
  }

  private ligneRetour(y: number, m: MissionRetour) {
    const j = this.joueur, now = Date.now(), n = this.jour;
    const fait = avancementRetour(j, m), recue = recueRetour(j, n, m), prete = peutRecevoirRetour(j, n, m, now);
    this.g(this.add.rectangle(X0 + 28, y, LARG - 56, 100, recue ? 0x121a16 : 0x17221c).setOrigin(0).setStrokeStyle(1.5, prete ? 0xb9e61c : 0x34443a).setDepth(999));
    // récompense en grand à gauche
    const ic = iconeContenu(m.recompense);
    this.g(this.add.rectangle(X0 + 82, y + 50, 76, 76, 0x0b1210).setStrokeStyle(1.5, 0x4e5e52).setDepth(1000));
    if (ic) this.g(this.add.image(X0 + 82, y + 50, ic).setDisplaySize(60, 60).setDepth(1001).setAlpha(recue ? 0.4 : 1));
    else this.g(texte(this, X0 + 82, y + 50, '⬢', 40, '#c58cff', true, 0.5, 0.5).setAlpha(recue ? 0.4 : 1));
    this.g(texte(this, X0 + 140, y + 24, m.nom, 17, recue ? '#8a9488' : '#ffffff', true, 0, 0.5));
    this.g(texte(this, X0 + 140, y + 50, texteContenu(m.recompense), 13, recue ? '#6f7a6c' : '#d9b3ff', false, 0, 0.5));
    if (m.cle) this.jauge(X0 + 140, y + 76, 360, fait, m.objectif);
    const bx = X0 + LARG - 120, by = y + 50;
    if (recue) this.g(texte(this, bx, by, 'Reçu', 16, '#7fd05a', true, 0.5, 0.5));
    else if (prete) {
      const b = bouton(this, bx, by, 150, 42, 'Recevoir', true, () => this.faire((k) => recevoirRetour(k, n, m.id, Date.now()), `Reçu : ${texteContenu(m.recompense)}`));
      this.g(b.fond); this.g(b.t);
    } else {
      const b = bouton(this, bx, by, 150, 42, 'Y aller', false, () => this.scene.start(ECRAN[m.cle ?? ''] ?? 'ile'));
      this.g(b.fond); this.g(b.t);
    }
  }

  // ───────────── outils ─────────────

  private ligne(y: number, h: number, k: number, o: { nom: string; fait: number; objectif: number; recompense: string; etat: 'bientot' | 'recu' | 'pret' | 'encours'; recevoir: () => void; aller: () => void }) {
    const grise = o.etat === 'bientot', recu = o.etat === 'recu';
    this.g(this.add.rectangle(X0 + 28, y, LARG - 56, h, o.etat === 'pret' ? 0x223020 : k % 2 ? 0x16211c : 0x1a2620).setOrigin(0, 0.5).setStrokeStyle(o.etat === 'pret' ? 1.5 : 0, 0xb9e61c).setDepth(999));
    this.g(texte(this, X0 + 48, y, o.nom, 15, grise ? '#6f7a6c' : recu ? '#8a9488' : '#ffffff', false, 0, 0.5));
    if (grise) this.g(texte(this, X0 + 470, y, 'Bientôt', 13, '#6f7a6c', false, 0, 0.5));
    else this.jauge(X0 + 470, y, 250, o.fait, o.objectif, recu);
    this.g(texte(this, X0 + 780, y, o.recompense, 14, grise ? '#6f7a6c' : OR, true, 0, 0.5));
    const bx = X0 + LARG - 100;
    if (recu) this.g(texte(this, bx, y, 'Reçu', 14, '#7fd05a', true, 0.5, 0.5));
    else if (o.etat === 'pret') { const b = bouton(this, bx, y, 130, h - 4, 'Recevoir', true, o.recevoir); b.t.setFontSize(14); this.g(b.fond); this.g(b.t); }
    else { const b = bouton(this, bx, y, 130, h - 4, grise ? 'Bientôt' : 'Y aller', false, o.aller); b.t.setFontSize(14); this.g(b.fond); this.g(b.t); if (grise) { b.fond.setAlpha(0.5); b.t.setAlpha(0.6); } }
  }

  /** Jauge d'avancement avec « n / N » dessus. */
  private jauge(x: number, y: number, l: number, fait: number, objectif: number, terne = false) {
    const v = Math.min(1, fait / objectif);
    this.g(this.add.rectangle(x, y, l, 16, 0x0b1210).setOrigin(0, 0.5).setStrokeStyle(1, 0x4e5e52).setDepth(1000));
    if (v > 0) this.g(this.add.rectangle(x + 2, y, (l - 4) * v, 12, terne ? 0x4a5a50 : v >= 1 ? 0x7fd05a : 0x4ab8f0).setOrigin(0, 0.5).setDepth(1001));
    this.g(texte(this, x + l / 2, y, `${fmt(fait)} / ${fmt(objectif)}`, 11.5, '#ffffff', true, 0.5, 0.5).setDepth(1002));
  }

  private pastille(x: number, y: number) {
    this.g(this.add.circle(x, y, 10, 0xe8673f).setStrokeStyle(2, 0xffffff).setDepth(1010));
    this.g(texte(this, x, y, '!', 13, '#ffffff', true, 0.5, 0.5).setDepth(1011));
  }

  private message(s: string) {
    this.avis?.destroy();
    const tx = this.add.text(0, 0, s, { fontFamily: POLICE, fontSize: '15px', color: '#ffffff', wordWrap: { width: 560 }, align: 'center' }).setOrigin(0.5);
    const f = this.add.rectangle(0, 0, tx.width + 36, tx.height + 22, 0x0c1410, 0.95).setStrokeStyle(1.5, 0xb08a3a);
    const c = this.add.container(W / 2, 250, [f, tx]).setDepth(5000);
    this.avis = c;
    this.tweens.add({ targets: c, alpha: 0, delay: 2200, duration: 500, onComplete: () => c.destroy() });
  }
}

/** Coffre dessiné (centré sur 0, 0) : fermé, prêt (doré), ouvert. */
function coffre(g: Phaser.GameObjects.Graphics, etat: 'ferme' | 'pret' | 'ouvert') {
  const bois = etat === 'ouvert' ? 0x4a4036 : 0x8a5a2c, cercle = etat === 'pret' ? 0xffd35a : etat === 'ouvert' ? 0x6b6457 : 0xc9a24a;
  if (etat === 'pret') g.fillStyle(0xffe08a, 0.25).fillCircle(0, 0, 30);
  g.fillStyle(0x1a0f06, 1).fillRoundedRect(-22, -12, 44, 28, 4);
  g.fillStyle(bois, 1).fillRoundedRect(-20, -4, 40, 18, 3);
  if (etat === 'ouvert') g.fillStyle(0x24170b, 1).fillRect(-18, -8, 36, 5);
  g.fillStyle(bois, 1).fillRoundedRect(-20, etat === 'ouvert' ? -22 : -14, 40, 11, { tl: 8, tr: 8, bl: 2, br: 2 });
  g.fillStyle(cercle, 1).fillRect(-20, -4, 40, 3).fillRect(-3, -6, 6, 10);
  g.lineStyle(2, 0x1a0f06, 1).strokeRoundedRect(-20, -4, 40, 18, 3);
}

function contenu(c: Coffre): string {
  const l: string[] = [];
  if (c.kamas) l.push(`${fmt(c.kamas)} kamas`);
  if (c.pierresAme) l.push(`${c.pierresAme} pierres d'âme`);
  if (c.parfaites) l.push(`${c.parfaites} pierre parfaite`);
  if (c.energie) l.push(`${c.energie} énergie`);
  if (c.fragments) l.push(`${c.fragments} fragments`);
  if (c.rune) l.push(`1 rune ${c.rune}★`);
  return l.join('\n');
}
