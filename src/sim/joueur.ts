/**
 * État du joueur : monstres possédés, équipe, ressources et progression. Pur et sérialisable (sauvegarde).
 * Toutes les opérations renvoient un nouvel état ou lèvent une erreur explicite ; rien n'est modifié en place.
 */
import type { Exploration, Repetition, ResumeRepetition } from './repetition';
import { CHANCE_BONUS_XP, COUT_EVOLUTION, COUT_NOURRIR, NIVEAU_MAX, NOURRITURE_MAX, POINTS_NOURRITURE, XP_NIVEAU, ajouterXp, pointsRequis, xpDonnee, type Etoiles } from './progression';
import type { Rng } from './rng';
import { fiche } from './fiches';
import { memeFamille, monterCompetences } from './competences';
import { ELEMENTS } from './types';
import type { Cadeau } from './reception';
import { NOM_STAT_RUNE, SETS, type Rune } from './runes';

/** Version de la sauvegarde : une version plus ancienne est lue et complétée (les champs ajoutés depuis sont facultatifs). */
export const VERSION_SAUVEGARDE = 2;

export interface MonstrePossede {
  uid: number;
  id: string;
  etoiles: Etoiles;
  niveau: number;
  /** XP accumulée dans le niveau en cours. */
  xp: number;
  /** Niveau de chaque sort (absent = 1 partout) ; voir `competences.ts`. */
  sorts?: number[];
}

export interface Joueur {
  version: number;
  prochainUid: number;
  kamas: number;
  pierresAme: number;
  monstres: MonstrePossede[];
  /** Équipe de l'histoire (uids), le leader en premier ; 4 monstres au plus. */
  equipe: number[];
  /** Stages déjà gagnés (ids). */
  stagesFinis: string[];
  /** Dernière équipe utilisée sur chaque stage (comme SW, qui la propose à nouveau). */
  equipesStages: Record<string, number[]>;
  /** Mine de kamas : moment (ms) depuis lequel elle produit ; absent tant que l'île n'a pas été ouverte. */
  mine?: number;
  /** Énergie : n unités au moment depuis (ms) ; absente = pleine. */
  energie?: { n: number; depuis: number };
  /** Zones dont la récompense a été donnée. */
  recompensesZones: string[];
  /** Pierres d'invocation autres que la pierre d'âme (parfaite, élémentaires, Bonta/Brâkmar, légendaire, transcendante). */
  pierres: Record<string, number>;
  /** Fragments de pierre transcendante (missions du jour). */
  fragments: number;
  /** Monstres déjà eus au moins une fois (bestiaire). */
  decouverts: string[];
  /** Places de la collection (comme le stockage de SW). */
  places: number;
  /** Ce que le joueur a déjà vu : « zone:astrub », « dif:astrub@1 », « tuto:zaap »… (pastilles « Nouveau ! », textes, tutoriel). */
  vus: string[];
  /** Missions du jour (jour, avancement, points reçus, coffres ouverts) ; absentes tant qu'aucune mission n'a bougé. */
  missions?: { jour: string; compte: Record<string, number>; recues: string[]; coffres: number[] };
  /** Réception : cadeaux qui attendent (voir reception.ts). */
  reception?: Cadeau[];
  /** Cadeaux de mise à jour et codes déjà donnés. */
  cadeauxDonnes?: string[];
  /** Compteurs depuis le début (invocations, victoires, runes montées…), pour le Chemin de l'invocateur. */
  compteurs?: Record<string, number>;
  /** Chemin de l'invocateur : quêtes, coffres de palier et défis déjà reçus. */
  chemin?: string[];
  /** Symboles des donjons (pour fabriquer plus tard). */
  symboles?: Record<string, number>;
  /** Runes possédées (portées ou non) et prochain numéro. */
  runes?: Rune[];
  prochainUidRune?: number;
  /** Préréglages de runes par monstre (uid → jusqu'à 3 listes de runes). */
  prereglages?: Record<number, { nom: string; runes: number[] }[]>;
  /** Monstres verrouillés (uid) : ils ne peuvent pas servir de nourriture (✓ cadenas de SW). */
  verrous?: number[];
  /** Première visite, dernière visite, fin des avantages de retour (ms) : retrait de rune gratuit (maquette « Runes : » 6A). */
  cree?: number;
  derniereVisite?: number;
  retour?: number;
  /** Missions Retour (absent 7 jours ou plus) : début (ms), compteurs au début, récompenses reçues (« 3:connexion »). */
  missionsRetour?: { debut: number; depart: Record<string, number>; recues: string[] };
  /** Combats à répétition (en cours ou derniers finis), leur historique et la meilleure moyenne par niveau (ms). */
  repetition?: Repetition;
  historiqueRepetition?: ResumeRepetition[];
  tempsRepetition?: Record<string, number>;
  /** Combat d'exploration en cours. */
  exploration?: Exploration;
}

export const TAILLE_EQUIPE = 4;

/** Ajoute n à un compteur de toute la partie. */
export const compter = (j: Joueur, cle: string, n = 1): Joueur => (n > 0 ? { ...j, compteurs: { ...(j.compteurs ?? {}), [cle]: (j.compteurs?.[cle] ?? 0) + n } } : j);

/** Monstres de départ : trois Pious et un Kwak de Flamme, le Piou Vert en leader. */
const DEPART = ['piou_vert', 'kwak_de_flamme', 'piou_bleu', 'piou_rouge'];

export function nouveauJoueur(): Joueur {
  const monstres = DEPART.map((id, i): MonstrePossede => ({ uid: i + 1, id, etoiles: fiche(id).etoiles as Etoiles, niveau: 1, xp: 0 }));
  return { version: VERSION_SAUVEGARDE, prochainUid: monstres.length + 1, kamas: 5000, pierresAme: 0, monstres, equipe: monstres.map((m) => m.uid), stagesFinis: [], equipesStages: {}, recompensesZones: [], vus: [], pierres: {}, fragments: 0, decouverts: [...new Set(DEPART)], places: PLACES_DEPART };
}

export function monstre(j: Joueur, uid: number): MonstrePossede {
  const m = j.monstres.find((x) => x.uid === uid);
  if (!m) throw new Error(`Monstre ${uid} introuvable`);
  return m;
}

/** Ajoute un monstre (invocation, butin) au niveau 1 de ses étoiles naturelles. */
export function ajouterMonstre(j: Joueur, id: string): { joueur: Joueur; uid: number } {
  const m: MonstrePossede = { uid: j.prochainUid, id, etoiles: fiche(id).etoiles as Etoiles, niveau: 1, xp: 0 };
  const decouverts = j.decouverts.includes(id) ? j.decouverts : [...j.decouverts, id];
  return { joueur: { ...j, prochainUid: j.prochainUid + 1, monstres: [...j.monstres, m], decouverts }, uid: m.uid };
}

/** Places de la collection au départ ⚠ (SW a aussi un stockage limité qu'on agrandit ; ses chiffres restent à vérifier). */
/** ✓ SW (depuis v7.1.9) : 120 places d'office, sans achat ; les anciennes sauvegardes passent à 120. */
export const PLACES_DEPART = 120;

/** Change l'équipe (le premier est le leader) ; retenue pour ce stage si on le précise. */
export function definirEquipe(j: Joueur, uids: number[], stageId?: string): Joueur {
  if (uids.length < 1 || uids.length > TAILLE_EQUIPE) throw new Error(`Une équipe compte de 1 à ${TAILLE_EQUIPE} monstres`);
  if (new Set(uids).size !== uids.length) throw new Error('Un monstre ne peut pas être deux fois dans l\'équipe');
  for (const u of uids) monstre(j, u);
  return { ...j, equipe: [...uids], equipesStages: stageId ? { ...j.equipesStages, [stageId]: [...uids] } : j.equipesStages };
}

/** Équipe proposée pour un stage : celle utilisée la dernière fois (sans les monstres disparus), sinon l'équipe courante. */
export function equipePourStage(j: Joueur, stageId: string): number[] {
  const uids = new Set(j.monstres.map((m) => m.uid));
  const retenue = (j.equipesStages[stageId] ?? []).filter((u) => uids.has(u));
  return retenue.length ? retenue : j.equipe.filter((u) => uids.has(u));
}

/** Le monstre a-t-il atteint le niveau max de ses étoiles ? */
export const auNiveauMax = (m: MonstrePossede) => m.niveau >= NIVEAU_MAX[m.etoiles];

/** Points d'évolution apportés par des monstres donnés en nourriture (SW : 1★ = 1, 2★ = 2, 3★ = 6…). */
export const pointsNourriture = (j: Joueur, uids: readonly number[]) => uids.reduce((s, u) => s + POINTS_NOURRITURE[monstre(j, u).etoiles as Etoiles], 0);

/**
 * Peut-il évoluer tout de suite ? Assez de points avec les monstres d'autant ou moins d'étoiles
 * qui ne sont pas dans l'équipe (on ne propose jamais de sacrifier l'équipe), et assez de kamas.
 */
export function peutEvoluer(j: Joueur, uid: number): boolean {
  const m = monstre(j, uid);
  if (m.etoiles >= 6) return false;
  const e = m.etoiles as 1 | 2 | 3 | 4 | 5;
  const dispo = j.monstres.filter((x) => x.uid !== uid && x.etoiles <= e && !j.equipe.includes(x.uid)).map((x) => x.uid);
  return pointsNourriture(j, dispo) >= pointsRequis(e) && j.kamas >= COUT_EVOLUTION[e];
}

export type Tri = 'etoiles' | 'niveau' | 'element';

/** Collection triée : par étoiles, par niveau, ou par élément (Feu, Air, Eau, Bonta, Brâkmar), puis du plus fort au plus faible. */
export function trierMonstres(monstres: readonly MonstrePossede[], tri: Tri): MonstrePossede[] {
  const force = (a: MonstrePossede, b: MonstrePossede) => b.etoiles - a.etoiles || b.niveau - a.niveau;
  const cmp: Record<Tri, (a: MonstrePossede, b: MonstrePossede) => number> = {
    etoiles: force,
    niveau: (a, b) => b.niveau - a.niveau || b.etoiles - a.etoiles,
    element: (a, b) => ELEMENTS.indexOf(fiche(a.id).element) - ELEMENTS.indexOf(fiche(b.id).element) || force(a, b),
  };
  return [...monstres].sort((a, b) => cmp[tri](a, b) || a.uid - b.uid);
}

/** Donne de l'XP à des monstres ; renvoie aussi les niveaux gagnés par chacun. */
export function donnerXp(j: Joueur, uids: number[], gain: number): { joueur: Joueur; niveaux: Record<number, number> } {
  const niveaux: Record<number, number> = {};
  const monstres = j.monstres.map((m) => {
    if (!uids.includes(m.uid)) return m;
    const r = ajouterXp(m.etoiles, m.niveau, m.xp, gain);
    niveaux[m.uid] = r.niveau - m.niveau;
    return { ...m, ...r };
  });
  return { joueur: { ...j, monstres }, niveaux };
}

/** Retire des monstres sacrifiés (collection, équipe, équipes retenues). */
function sacrifier(j: Joueur, uids: readonly number[], garder: number): Joueur {
  const equipe = j.equipe.filter((u) => !uids.includes(u));
  const equipesStages = Object.fromEntries(Object.entries(j.equipesStages).map(([k, v]) => [k, v.filter((u) => !uids.includes(u))]));
  // les runes des monstres sacrifiés reviennent dans l'inventaire (gratuitement)
  const runes = j.runes?.map((r) => (r.porteur !== undefined && uids.includes(r.porteur) ? { ...r, porteur: undefined } : r));
  return { ...j, monstres: j.monstres.filter((x) => !uids.includes(x.uid)), equipe: equipe.length ? equipe : [garder], equipesStages, ...(runes ? { runes } : {}) };
}

/** XP et kamas qu'apporterait cette nourriture (sans le bonus aléatoire). */
export function apercuNourrir(j: Joueur, uids: readonly number[]) {
  const ms = uids.map((u) => monstre(j, u));
  return { xp: ms.reduce((s, m) => s + xpDonnee(m.etoiles as Etoiles, m.niveau), 0), kamas: ms.reduce((s, m) => s + COUT_NOURRIR[m.etoiles as Etoiles], 0) };
}

/**
 * ✓ Nourrir au Cercle d'amélioration (SW) : jusqu'à 5 monstres sacrifiés donnent leur XP ; ~20 % de chances de ×1,5.
 * Le hasard passe par le Rng (combat et serveur déterministes).
 */
export const verrouille = (j: Joueur, uid: number) => (j.verrous ?? []).includes(uid);

/** Pose ou retire le cadenas d'un monstre. */
export function basculerVerrou(j: Joueur, uid: number): Joueur {
  monstre(j, uid);
  const v = j.verrous ?? [];
  return { ...j, verrous: v.includes(uid) ? v.filter((u) => u !== uid) : [...v, uid] };
}

/** ✓ Chaque monstre de la même famille donné en nourriture monte une compétence d'un niveau (au hasard parmi celles qui peuvent monter). */
function avecCompetences(j: Joueur, uid: number, nourriture: number[], rng: Rng): { joueur: Joueur; montes: number[] } {
  const m = monstre(j, uid);
  const fois = nourriture.filter((u) => memeFamille(monstre(j, u).id, m.id)).length;
  if (!fois) return { joueur: j, montes: [] };
  const r = monterCompetences(m, fois, rng);
  if (!r.montes.length) return { joueur: j, montes: [] };
  return { joueur: { ...j, monstres: j.monstres.map((x) => (x.uid === uid ? { ...x, sorts: r.sorts } : x)) }, montes: r.montes };
}

export function nourrir(j: Joueur, uid: number, nourriture: number[], rng: Rng): { joueur: Joueur; xp: number; bonus: boolean; niveaux: number; competences: number[] } {
  monstre(j, uid); // vérifie qu'il existe
  if (!nourriture.length || nourriture.length > NOURRITURE_MAX) throw new Error(`De 1 à ${NOURRITURE_MAX} monstres`);
  if (new Set(nourriture).size !== nourriture.length || nourriture.includes(uid)) throw new Error('Nourriture invalide');
  if (nourriture.some((u) => verrouille(j, u))) throw new Error('Monstre verrouillé');
  const { xp: base, kamas } = apercuNourrir(j, nourriture);
  if (j.kamas < kamas) throw new Error(`Il faut ${kamas} kamas`);
  const bonus = rng.suivant() < CHANCE_BONUS_XP;
  const xp = bonus ? Math.round(base * 1.5) : base;
  const r = donnerXp({ ...j, kamas: j.kamas - kamas }, [uid], xp);
  const c = avecCompetences(r.joueur, uid, nourriture, rng);
  return { joueur: sacrifier(c.joueur, nourriture, uid), xp, bonus, niveaux: r.niveaux[uid] ?? 0, competences: c.montes };
}

/**
 * ✓ Évolution façon SW actuel (RELOADED) : pas de condition de niveau ; la nourriture (autant ou moins d'étoiles)
 * apporte des points ; on paie des kamas ; le monstre gagne une étoile et garde son niveau.
 */
export function evoluer(j0: Joueur, uid: number, nourriture: number[], rng?: Rng): Joueur {
  // la nourriture de la même famille monte aussi les compétences pendant une évolution
  const j = rng ? avecCompetences(j0, uid, nourriture, rng).joueur : j0;
  const m = monstre(j, uid);
  if (m.etoiles >= 6) throw new Error('Déjà 6★');
  const e = m.etoiles as 1 | 2 | 3 | 4 | 5;
  if (!nourriture.length || new Set(nourriture).size !== nourriture.length || nourriture.includes(uid)) throw new Error('Nourriture invalide');
  for (const u of nourriture) if (monstre(j, u).etoiles > e) throw new Error(`La nourriture doit avoir ${e}★ ou moins`);
  if (nourriture.some((u) => verrouille(j, u))) throw new Error('Monstre verrouillé');
  const points = pointsNourriture(j, nourriture), requis = pointsRequis(e);
  if (points < requis) throw new Error(`Il faut ${requis} points de nourriture (${points} donnés)`);
  const cout = COUT_EVOLUTION[e];
  if (j.kamas < cout) throw new Error(`Il faut ${cout} kamas`);
  // SW (RELOADED) : le niveau est gardé ; l'XP en cours est gardée sans dépasser le palier suivant
  const etoiles = (e + 1) as Etoiles;
  const restants = j.monstres.filter((x) => !nourriture.includes(x.uid)).map((x) =>
    x.uid === uid ? { ...x, etoiles, xp: Math.min(x.niveau >= NIVEAU_MAX[e] ? 0 : x.xp, XP_NIVEAU[etoiles][x.niveau - 1] - 1) } : x);
  return sacrifier({ ...j, kamas: j.kamas - cout, monstres: restants }, nourriture, uid);
}

/** Une rune abîmée (set ou stat inconnus, valeurs hors limites) ferait planter les écrans de runes : elle n'est pas relue. */
function runeLisible(r: Rune): boolean {
  const stat = (x: unknown) => typeof x === 'string' && x in NOM_STAT_RUNE;
  return !!r && Number.isInteger(r.uid) && typeof r.set === 'string' && r.set in SETS
    && Number.isInteger(r.emplacement) && r.emplacement >= 1 && r.emplacement <= 6
    && Number.isInteger(r.etoiles) && r.etoiles >= 1 && r.etoiles <= 6
    && Number.isInteger(r.grade) && r.grade >= 0 && r.grade <= 4
    && Number.isInteger(r.niveau) && r.niveau >= 0 && r.niveau <= 15 && stat(r.principale)
    && Array.isArray(r.sous) && r.sous.length <= 4 && r.sous.every((x) => x && stat(x.stat) && Number.isFinite(x.valeur));
}

/** Relit une sauvegarde : renvoie un joueur valide, ou null si elle est illisible (on repart alors d'un joueur neuf). */
export function lireSauvegarde(brut: unknown): Joueur | null {
  if (!brut || typeof brut !== 'object') return null;
  const j = brut as Partial<Joueur>;
  if (typeof j.version !== 'number' || j.version < 1 || j.version > VERSION_SAUVEGARDE || !Array.isArray(j.monstres) || !Array.isArray(j.equipe)) return null;
  const monstres = j.monstres.filter((m): m is MonstrePossede => {
    try {
      return !!m && Number.isInteger(m.uid) && !!fiche(m.id) && m.etoiles >= 1 && m.etoiles <= 6 && m.niveau >= 1 && m.niveau <= NIVEAU_MAX[m.etoiles] && m.xp >= 0;
    } catch {
      return false;
    }
  });
  if (!monstres.length) return null;
  const uids = new Set(monstres.map((m) => m.uid));
  const equipe = j.equipe.filter((u) => uids.has(u)).slice(0, TAILLE_EQUIPE);
  return {
    version: VERSION_SAUVEGARDE,
    prochainUid: Math.max(Number(j.prochainUid) || 0, ...monstres.map((m) => m.uid + 1)),
    kamas: Math.max(0, Number(j.kamas) || 0),
    pierresAme: Math.max(0, Number(j.pierresAme) || 0),
    monstres,
    equipe: equipe.length ? equipe : [monstres[0].uid],
    stagesFinis: Array.isArray(j.stagesFinis) ? j.stagesFinis.filter((s) => typeof s === 'string') : [],
    equipesStages: Object.fromEntries(
      Object.entries(j.equipesStages && typeof j.equipesStages === 'object' ? j.equipesStages : {})
        .filter((e): e is [string, number[]] => Array.isArray(e[1]))
        .map(([k, v]) => [k, v.filter((u) => uids.has(u)).slice(0, TAILLE_EQUIPE)]),
    ),
    ...(Number.isFinite(j.mine) ? { mine: Number(j.mine) } : {}),
    ...(j.energie && Number.isFinite(j.energie.n) && Number.isFinite(j.energie.depuis) ? { energie: { n: Math.max(0, j.energie.n), depuis: j.energie.depuis } } : {}),
    recompensesZones: Array.isArray(j.recompensesZones) ? j.recompensesZones.filter((s) => typeof s === 'string') : [],
    vus: Array.isArray(j.vus) ? j.vus.filter((s) => typeof s === 'string') : [],
    pierres: Object.fromEntries(Object.entries(j.pierres && typeof j.pierres === 'object' ? j.pierres : {}).filter(([, n]) => Number.isInteger(n) && n > 0)),
    fragments: Math.max(0, Math.floor(Number(j.fragments) || 0)),
    decouverts: [...new Set([...(Array.isArray(j.decouverts) ? j.decouverts.filter((s) => typeof s === 'string') : []), ...monstres.map((m) => m.id)])],
    places: Math.max(PLACES_DEPART, Math.floor(Number(j.places) || 0)),
    ...(j.missions && typeof j.missions.jour === 'string' ? { missions: {
      jour: j.missions.jour,
      compte: Object.fromEntries(Object.entries(j.missions.compte ?? {}).filter(([, n]) => Number.isFinite(n) && n > 0)),
      recues: Array.isArray(j.missions.recues) ? [...new Set(j.missions.recues.filter((s) => typeof s === 'string'))] : [],
      coffres: Array.isArray(j.missions.coffres) ? [...new Set(j.missions.coffres.filter((n) => Number.isInteger(n)))] : [],
    } } : {}),
    ...(Array.isArray(j.reception) ? { reception: j.reception.filter((c) => c && typeof c.id === 'string' && typeof c.titre === 'string' && c.contenu && typeof c.contenu === 'object' && Number.isFinite(c.arrive))
      .map((c): Cadeau => ({ id: c.id, titre: c.titre, contenu: c.contenu, arrive: c.arrive, ...(Number.isFinite(c.expire) ? { expire: c.expire } : {}), ...(c.vu ? { vu: true } : {}) })) } : {}),
    ...(Array.isArray(j.cadeauxDonnes) ? { cadeauxDonnes: j.cadeauxDonnes.filter((s) => typeof s === 'string') } : {}),
    ...(Array.isArray(j.runes) ? { runes: j.runes.filter(runeLisible)
      .map((r) => (r.porteur !== undefined && !uids.has(r.porteur) ? { ...r, porteur: undefined } : r)) } : {}),
    ...(j.compteurs && typeof j.compteurs === 'object' ? { compteurs: Object.fromEntries(Object.entries(j.compteurs).filter(([, n]) => Number.isFinite(n) && n > 0)) } : {}),
    ...(Array.isArray(j.chemin) ? { chemin: j.chemin.filter((s) => typeof s === 'string') } : {}),
    ...(Number.isInteger(j.prochainUidRune) ? { prochainUidRune: j.prochainUidRune } : {}),
    ...(j.symboles && typeof j.symboles === 'object' ? { symboles: Object.fromEntries(Object.entries(j.symboles).filter(([, n]) => Number.isInteger(n) && n > 0)) } : {}),
    ...(j.prereglages && typeof j.prereglages === 'object' ? { prereglages: j.prereglages } : {}),
    ...(Number.isFinite(j.cree) ? { cree: j.cree } : {}),
    ...(Number.isFinite(j.derniereVisite) ? { derniereVisite: j.derniereVisite } : {}),
    ...(Number.isFinite(j.retour) ? { retour: j.retour } : {}),
    ...(j.missionsRetour && Number.isFinite(j.missionsRetour.debut) ? { missionsRetour: {
      debut: j.missionsRetour.debut,
      depart: Object.fromEntries(Object.entries(j.missionsRetour.depart ?? {}).filter(([, n]) => Number.isFinite(n) && n >= 0)),
      recues: Array.isArray(j.missionsRetour.recues) ? j.missionsRetour.recues.filter((s) => typeof s === 'string') : [],
    } } : {}),
    // répétition, historique, exploration : gardés tels quels s'ils ont la bonne forme
    ...(j.repetition && typeof j.repetition.cle === 'string' && Array.isArray(j.repetition.combats) && j.repetition.butin ? { repetition: j.repetition } : {}),
    ...(Array.isArray(j.historiqueRepetition) ? { historiqueRepetition: j.historiqueRepetition.filter((h) => h && typeof h.cle === 'string').slice(0, 10) } : {}),
    ...(j.tempsRepetition && typeof j.tempsRepetition === 'object' ? { tempsRepetition: Object.fromEntries(Object.entries(j.tempsRepetition).filter(([, n]) => Number.isFinite(n))) } : {}),
    ...(j.exploration && typeof j.exploration.cle === 'string' && Number.isFinite(j.exploration.fin) ? { exploration: j.exploration } : {}),
  };
}
