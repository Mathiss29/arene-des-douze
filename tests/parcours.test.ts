import { describe, expect, it } from 'vitest';
import { nouveauJoueur, type Joueur } from '../src/sim/joueur';
import { appliquerVictoire, stage, stageAccessible, tirerButin, zone } from '../src/sim/stages';
import { simulerCombat } from '../src/sim/repetition';
import { invoquer } from '../src/sim/invocation';
import { donnerRune, equiper, runesDe } from '../src/sim/inventaire';
import { lireSauvegarde } from '../src/sim/joueur';

/**
 * Parcours d'un nouveau joueur, de bout en bout, sans écran : gagner les stages d'Astrub dans l'ordre avec l'équipe de départ
 * (combats simulés en auto), recevoir le butin, invoquer, porter une rune, puis relire la sauvegarde.
 * Si une règle casse la boucle de jeu (stage impossible à gagner, butin perdu, sauvegarde qui oublie quelque chose), ce test tombe.
 */
const T0 = Date.UTC(2026, 11, 6, 10);

/**
 * Gagne un stage. Après une défaite, comme un joueur, on refait le stage d'avant pour faire monter l'équipe.
 * Au-delà de 40 défaites, la progression est cassée (stage trop dur, XP qui n'arrive plus…).
 */
function gagner(j0: Joueur, cle: string, graine: number): { joueur: Joueur; essais: number } {
  let j = j0;
  expect(stageAccessible(j, cle), `${cle} devrait être ouvert`).toBe(true);
  const s = stage(cle);
  const z = zone(s.zone), prec = z.stages[z.stages.indexOf(s.base) - 1];
  for (let essai = 0; essai < 40; essai++) {
    const g = graine + essai * 7919;
    if (simulerCombat(j, s, j.equipe, g).victoire) {
      return { joueur: appliquerVictoire(j, s, tirerButin(j, s, g), T0).joueur, essais: essai + 1 };
    }
    if (prec) {
      const p = stage(prec);
      if (simulerCombat(j, p, j.equipe, g + 1).victoire) j = appliquerVictoire(j, p, tirerButin(j, p, g + 1), T0).joueur;
    }
  }
  throw new Error(`${cle} : 40 défaites de suite, même en refaisant le stage d'avant`);
}

describe('parcours d\'un nouveau joueur', () => {
  it('gagne le premier stage d\'Astrub avec l\'équipe de départ, et le butin arrive', () => {
    const j0 = nouveauJoueur();
    const { joueur: j } = gagner(j0, 'astrub-1', 1);
    expect(j.stagesFinis).toContain('astrub-1');
    expect(j.kamas).toBeGreaterThan(j0.kamas);
    expect(j.pierresAme).toBeGreaterThanOrEqual(1); // première victoire : une pierre d'âme offerte
    expect(j.monstres.some((m) => m.niveau > 1 || m.xp > 0)).toBe(true);
    expect(stageAccessible(j, 'astrub-2')).toBe(true);
  });

  it('les 3 premiers stages se gagnent à tous les coups en auto, dans l\'ordre, avec l\'équipe de départ (choix de Mathis)', () => {
    let j = nouveauJoueur();
    for (const id of ['astrub-1', 'astrub-2', 'astrub-3']) {
      const s = stage(id);
      const defaites = Array.from({ length: 1500 }, (_, g) => g * 7919 + 3).filter((g) => !simulerCombat(j, s, j.equipe, g).victoire);
      expect(defaites, `${id} : graines perdues`).toEqual([]);
      j = appliquerVictoire(j, s, tirerButin(j, s, 3), T0).joueur;
    }
  });

  it('puis une pente douce jusqu\'au boss d\'Astrub, en gagnant chaque stage une seule fois (choix de Mathis : ~90 → ~60 %)', () => {
    const attendu: Record<string, [number, number]> = { 'astrub-4': [76, 95], 'astrub-5': [68, 90], 'astrub-6': [60, 85], 'astrub-7': [48, 72] };
    let j = nouveauJoueur();
    for (let k = 1; k <= 7; k++) {
      const s = stage(`astrub-${k}`), graines = Array.from({ length: 800 }, (_, g) => g * 7919 + 3);
      const gagnees = graines.filter((g) => simulerCombat(j, s, j.equipe, g).victoire);
      const [min, max] = attendu[s.id] ?? [100, 100];
      const taux = (100 * gagnees.length) / graines.length;
      expect(taux, `${s.id} : ${taux.toFixed(1)} % de victoires`).toBeGreaterThanOrEqual(min);
      expect(taux, `${s.id} : ${taux.toFixed(1)} % de victoires`).toBeLessThanOrEqual(max);
      j = appliquerVictoire(j, s, tirerButin(j, s, gagnees[0]), T0).joueur;
    }
  });

  it('finit Astrub en Normal en montant d\'équipe, invoque, porte une rune, et tout survit à la sauvegarde', () => {
    let j = nouveauJoueur();
    const z = zone('astrub');
    for (const [i, id] of z.stages.entries()) j = gagner(j, id, 100 + i).joueur;
    expect(z.stages.every((s) => j.stagesFinis.includes(s))).toBe(true);
    // récompense de zone donnée, Difficile ouvert, donjon des Bouftous ouvert
    expect(j.recompensesZones).toContain('astrub');
    expect(stageAccessible(j, 'astrub-1@1')).toBe(true);
    expect(stageAccessible(j, 'donjon:bouftous-1')).toBe(true);

    // invoquer avec les pierres d'âme gagnées
    expect(j.pierresAme).toBeGreaterThanOrEqual(1);
    const avant = j.monstres.length;
    const inv = invoquer(j, 'ame', 1, 42);
    j = inv.joueur;
    expect(j.monstres.length).toBe(avant + 1);

    // une rune portée par le leader
    const d = donnerRune(j, { etoiles: 3, set: 'iop', emplacement: 1 }, 7);
    j = equiper(d.joueur, d.rune.uid, j.equipe[0], T0);
    expect(runesDe(j, j.equipe[0]).map((r) => r.uid)).toContain(d.rune.uid);

    // la sauvegarde relue est identique
    const relu = lireSauvegarde(JSON.parse(JSON.stringify(j)))!;
    expect(relu).toEqual(JSON.parse(JSON.stringify(j)));
  });
});
