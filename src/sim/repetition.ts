/**
 * Combats à répétition et combat d'exploration, comme SW (maquette « Répétition : » 1C 2A 3 4A 5A, 29 nov. 2026 ; vidéo de Mathis).
 *
 * Combats à répétition ✓ (SW) : jusqu'à 30 combats en auto qui tournent en arrière-plan pendant qu'on fait autre chose ;
 * l'énergie est payée au début de chaque combat ; une défaite n'arrête pas la série ; résultats : nombre de fois, défaites,
 * temps total / moyen / meilleur, butin. On ne peut pas lancer un autre combat pendant ce temps.
 * Ici, chaque combat est simulé d'un coup (le combat est déterministe), puis « dure » un temps tiré de son nombre d'actions ⚠ ;
 * ses récompenses tombent à la fin de ce temps. `avancerRepetition()` rattrape le temps passé (même hors ligne).
 *
 * Combat d'exploration ✓ (SW) : 2 h / 4 h / 8 h pour 125 / 250 / 500 d'énergie, 45 / 90 / 180 combats ; plus si la meilleure
 * moyenne d'une série de 30 combats à répétition sur ce niveau est courte (moins de 90 / 60 / 50 / 40 s ✓, table de SW).
 * Il continue hors ligne. Récompense : le butin des combats, sans kamas ni énergie (SW : ni mana, ni énergie, ni cristaux ✓) ni XP ⚠.
 * Pour nous : donjons seulement, niveaux déjà gagnés (4A).
 *
 * Pur : le temps est passé en argument (ms), le hasard vient de la graine.
 */
import { Combat } from './combat';
import { choisirAction } from './ia';
import { changerEnergie, energie } from './energie';
import { noterMission } from './missions';
import { appliquerVictoire, equipeJoueur, stage, stageAccessible, tirerButin, vaguesEnnemies, type Stage } from './stages';
import { lireCle } from './donjons';
import type { Joueur } from './joueur';

export const REPETITIONS = [10, 20, 30] as const;
export const HISTORIQUE_MAX = 10;

export interface ResultatCombat { victoire: boolean; duree: number }
export interface Repetition {
  cle: string;
  total: number;
  graine: number;
  /** Équipe gardée pour toute la série (comme SW). */
  equipe: number[];
  debut: number;
  combats: ResultatCombat[];
  /** Combat en cours : énergie déjà payée, résultat connu, il se finit à `fin`. */
  enCours?: { debut: number; fin: number; victoire: boolean; graine: number };
  /** Raison de l'arrêt (absente tant que la série tourne). */
  arret?: 'fini' | 'energie' | 'demande' | 'equipe';
  /** Demande d'arrêt après le combat en cours. */
  arreter?: boolean;
  /** Butin cumulé : kamas, pierres d'âme, parfaites, énergie, symboles, monstres ; runes gagnées (uids). */
  butin: { kamas: number; pierresAme: number; parfaites: number; energie: number; symboles: number; monstres: string[]; runes: number[] };
}
export interface ResumeRepetition { cle: string; fin: number; fois: number; defaites: number; total: number; moyen: number; meilleur: number; runes: number }

/** Durée d'un combat « joué » en auto : 8 s, plus 1,8 s par action ⚠ (SW : un Cairos 10 auto ≈ 40 à 60 s). */
export const dureeCombat = (actions: number) => 8000 + 1800 * actions;

const melange = (graine: number, i: number) => (Math.imul(graine ^ (i + 1) * 0x9e3779b1, 0x85ebca6b) >>> 0);

/** Simule un combat entier en auto (les deux camps à l'IA). */
export function simulerCombat(j: Joueur, s: Stage, equipe: number[], graine: number): { victoire: boolean; actions: number } {
  const c = new Combat({ equipeA: equipeJoueur({ ...j, equipe }), ...vaguesEnnemies(s), graine, mode: s.donjon ? 'donjon' : 'histoire' });
  let actions = 0;
  while (c.prochainTour()) {
    const { sort, cible } = choisirAction(c);
    c.jouer(sort, cible);
    actions++;
  }
  return { victoire: c.vainqueur === 'A', actions };
}

export const repetitionActive = (j: Joueur) => !!j.repetition && !j.repetition.arret;

/** Lance une série : vérifie l'énergie du premier combat ; les suivants se paient au fur et à mesure. */
export function lancerRepetition(j: Joueur, cle: string, total: number, graine: number, maintenant: number): Joueur {
  if (repetitionActive(j)) throw new Error('Des combats à répétition sont déjà en cours');
  if (exploration(j)?.cle === cle && maintenant < exploration(j)!.fin) throw new Error('Ce niveau est déjà en exploration');
  if (!j.equipe.length) throw new Error('Choisis au moins un monstre');
  if (!stageAccessible(j, cle)) throw new Error('Ce combat n\'est pas encore ouvert');
  const s = stage(cle);
  if (energie(j, maintenant) < s.cout) throw new Error(`Pas assez d'énergie : il en faut ${s.cout}`);
  const r: Repetition = {
    cle, total: Math.max(1, Math.min(30, total)), graine, equipe: [...j.equipe], debut: maintenant, combats: [],
    butin: { kamas: 0, pierresAme: 0, parfaites: 0, energie: 0, symboles: 0, monstres: [], runes: [] },
  };
  return commencer({ ...j, repetition: r }, maintenant);
}

/** Commence le combat suivant de la série à l'instant t (paie l'énergie, simule). */
function commencer(j: Joueur, t: number): Joueur {
  const r = j.repetition!;
  const s = stage(r.cle);
  if (r.equipe.some((u) => !j.monstres.some((m) => m.uid === u))) return { ...j, repetition: { ...r, arret: 'equipe', enCours: undefined } };
  if (energie(j, t) < s.cout) return { ...j, repetition: { ...r, arret: 'energie', enCours: undefined } };
  let k = changerEnergie(j, -s.cout, t);
  k = noterMission(noterMission(k, 'energie1', s.cout, t), 'energie2', s.cout, t);
  const graine = melange(r.graine, r.combats.length);
  const { victoire, actions } = simulerCombat(k, s, r.equipe, graine);
  return { ...k, repetition: { ...r, enCours: { debut: t, fin: t + dureeCombat(actions), victoire, graine } } };
}

/** Fait tomber les combats finis avant `maintenant`, et enchaîne les suivants. */
export function avancerRepetition(j0: Joueur, maintenant: number): Joueur {
  let j = j0;
  for (let garde = 0; garde < 64; garde++) {
    const r = j.repetition;
    if (!r || r.arret || !r.enCours || r.enCours.fin > maintenant) return j;
    const e = r.enCours, s = stage(r.cle);
    const butin = { ...r.butin, monstres: [...r.butin.monstres], runes: [...r.butin.runes] };
    if (e.victoire) {
      const equipeAvant = j.equipe, runesAvant = new Set((j.runes ?? []).map((x) => x.uid));
      const avecEquipe = { ...j, equipe: r.equipe };
      const b = tirerButin(avecEquipe, s, e.graine);
      j = noterMission({ ...appliquerVictoire(avecEquipe, s, b, e.fin).joueur, equipe: equipeAvant }, s.donjon ? 'donjon' : 'histoire', 1, e.fin);
      butin.kamas += b.kamas; butin.pierresAme += b.pierresAme + (b.donjon?.pierresAme ?? 0); butin.energie += b.energie;
      butin.parfaites += (b.donjon?.parfaites ?? 0) + (b.donjon?.premiere?.parfaite ?? 0);
      if (b.donjon?.symbole) butin.symboles++;
      if (b.monstre) butin.monstres.push(b.monstre);
      butin.runes.push(...(j.runes ?? []).filter((x) => !runesAvant.has(x.uid)).map((x) => x.uid));
    }
    const combats = [...r.combats, { victoire: e.victoire, duree: e.fin - e.debut }];
    const suite: Repetition = { ...r, combats, butin, enCours: undefined };
    if (combats.length >= r.total || r.arreter) {
      j = { ...j, repetition: { ...suite, arret: combats.length >= r.total ? 'fini' : 'demande' } };
      j = archiver(j);
    } else {
      j = commencer({ ...j, repetition: suite }, e.fin);
      if (j.repetition!.arret) j = archiver(j);
    }
  }
  return j;
}

/** Arrêt après le combat en cours (SW : « interrompus de force » s'arrête tout de suite ; le combat en cours compte quand même). */
export function demanderArret(j: Joueur): Joueur {
  if (!repetitionActive(j)) return j;
  return { ...j, repetition: { ...j.repetition!, arreter: true } };
}

export function resume(r: Repetition): ResumeRepetition {
  const d = r.combats.map((c) => c.duree);
  return {
    cle: r.cle, fin: r.debut + d.reduce((a, b) => a + b, 0), fois: r.combats.length, defaites: r.combats.filter((c) => !c.victoire).length,
    total: d.reduce((a, b) => a + b, 0), moyen: d.length ? d.reduce((a, b) => a + b, 0) / d.length : 0, meilleur: d.length ? Math.min(...d) : 0,
    runes: r.butin.runes.length,
  };
}

/** Garde la série finie dans l'historique (10 dernières) et la meilleure moyenne d'une série de 30 (pour l'exploration). */
function archiver(j: Joueur): Joueur {
  const r = j.repetition!, res = resume(r);
  const temps = { ...(j.tempsRepetition ?? {}) };
  if (res.fois >= 30 && res.defaites === 0 && (!temps[r.cle] || res.moyen < temps[r.cle])) temps[r.cle] = Math.round(res.moyen);
  return { ...j, historiqueRepetition: [res, ...(j.historiqueRepetition ?? [])].slice(0, HISTORIQUE_MAX), tempsRepetition: temps };
}

// ───────────── combat d'exploration ─────────────

export const EXPLORATIONS = [
  { heures: 2, cout: 125, combats: [45, 47, 50, 52, 55] },
  { heures: 4, cout: 250, combats: [90, 95, 100, 105, 110] },
  { heures: 8, cout: 500, combats: [180, 190, 200, 210, 220] },
] as const;
/** Seuils de la meilleure moyenne (ms) : moins de 90, 60, 50, 40 secondes. */
export const SEUILS_EXPLORATION = [90_000, 60_000, 50_000, 40_000];

export interface Exploration { cle: string; debut: number; fin: number; combats: number; graine: number }
export const exploration = (j: Joueur): Exploration | undefined => j.exploration;

/** Nombre de combats d'une exploration, selon la meilleure moyenne de répétition sur ce niveau. */
export function combatsExploration(j: Joueur, cle: string, duree: 0 | 1 | 2): number {
  const t = j.tempsRepetition?.[cle];
  const palier = t ? SEUILS_EXPLORATION.filter((s) => t < s).length : 0;
  return EXPLORATIONS[duree].combats[palier];
}

export function peutExplorer(j: Joueur, cle: string): boolean {
  const l = lireCle(cle);
  return !!l && j.stagesFinis.includes(cle);
}

export function lancerExploration(j: Joueur, cle: string, duree: 0 | 1 | 2, graine: number, maintenant: number): Joueur {
  if (j.exploration) throw new Error('Une exploration est déjà en cours');
  if (!peutExplorer(j, cle)) throw new Error('Gagne d\'abord ce niveau du donjon');
  if (j.repetition && !j.repetition.arret && j.repetition.cle === cle) throw new Error('Ce niveau est en combats à répétition');
  const e = EXPLORATIONS[duree];
  if (energie(j, maintenant) < e.cout) throw new Error(`Pas assez d'énergie : il en faut ${e.cout}`);
  let k = changerEnergie(j, -e.cout, maintenant);
  k = noterMission(noterMission(k, 'energie1', e.cout, maintenant), 'energie2', e.cout, maintenant);
  return { ...k, exploration: { cle, debut: maintenant, fin: maintenant + e.heures * 3_600_000, combats: combatsExploration(j, cle, duree), graine } };
}

/** Reçoit le butin d'une exploration finie : celui de chaque combat, sans kamas, énergie ni XP. */
export function recevoirExploration(j0: Joueur, maintenant: number): { joueur: Joueur; runes: number[]; parfaites: number; pierresAme: number; symboles: number } {
  const e = j0.exploration;
  if (!e || maintenant < e.fin) throw new Error('L\'exploration n\'est pas finie');
  const s = stage(e.cle);
  let j = j0;
  const avant = new Set((j.runes ?? []).map((r) => r.uid));
  let parfaites = 0, pierresAme = 0, symboles = 0;
  for (let i = 0; i < e.combats; i++) {
    const b = tirerButin(j, s, melange(e.graine, i));
    const sans = { ...b, xp: 0, kamas: 0, energie: 0, monstre: undefined, zone: undefined };
    j = appliquerVictoire(j, s, sans, e.fin).joueur;
    parfaites += (b.donjon?.parfaites ?? 0); pierresAme += b.donjon?.pierresAme ?? 0; if (b.donjon?.symbole) symboles++;
  }
  j = noterMission(j, 'donjon', e.combats, maintenant);
  const runes = (j.runes ?? []).filter((r) => !avant.has(r.uid)).map((r) => r.uid);
  return { joueur: { ...j, exploration: undefined }, runes, parfaites, pierresAme, symboles };
}
