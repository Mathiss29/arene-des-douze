/**
 * Missions Retour (maquette « Missions : » 2A, 28 nov. 2026), comme l'onglet « Missions Retour » de SW ✓ (vidéo de Mathis) :
 * un joueur absent 7 jours ou plus reçoit 7 jours de missions, un onglet par jour qui s'ouvre chaque jour à 6 h (heure de Paris).
 * Chaque jour : un cadeau de connexion et deux missions, comptées depuis le retour. Contenus et durée (14 jours) : les nôtres ⚠.
 * Pur : le temps est passé en argument (ms).
 */
import { type Joueur } from './joueur';
import { appliquerContenu, type Contenu } from './reception';
import { jourMissions } from './missions';

const JOUR = 86_400_000;
export const ABSENCE_MISSIONS_RETOUR = 7 * JOUR;
/** Les missions restent ouvertes 14 jours après le retour. */
export const DUREE_MISSIONS_RETOUR = 14;

export interface MissionRetour { id: string; nom: string; cle?: string; objectif: number; recompense: Contenu }

/** Une mission sans `cle` est le cadeau de connexion du jour. Les clés sont celles des compteurs de toute la partie. */
export const JOURS_RETOUR: MissionRetour[][] = [
  [
    { id: 'connexion', nom: 'Bon retour, invocateur !', objectif: 1, recompense: { kamas: 20_000, pierresAme: 5 } },
    { id: 'histoire', nom: 'Gagner 3 combats d\'histoire', cle: 'histoire', objectif: 3, recompense: { energie: 30 } },
    { id: 'ameliorer', nom: 'Améliorer un monstre', cle: 'ameliorer', objectif: 1, recompense: { kamas: 10_000 } },
  ],
  [
    { id: 'connexion', nom: 'Deuxième jour', objectif: 1, recompense: { pierres: { parfaite: 1 } } },
    { id: 'invoquer', nom: 'Invoquer 3 monstres', cle: 'invoquer', objectif: 3, recompense: { pierresAme: 5 } },
    { id: 'mine', nom: 'Récolter la mine de kamas', cle: 'mine', objectif: 1, recompense: { kamas: 10_000 } },
  ],
  [
    { id: 'connexion', nom: 'Troisième jour', objectif: 1, recompense: { runes: [{ etoiles: 4 }] } },
    { id: 'donjon', nom: 'Gagner 3 combats de donjon', cle: 'donjon', objectif: 3, recompense: { energie: 30 } },
    { id: 'rune', nom: 'Améliorer une rune', cle: 'rune', objectif: 1, recompense: { kamas: 15_000 } },
  ],
  [
    { id: 'connexion', nom: 'Quatrième jour', objectif: 1, recompense: { energie: 50 } },
    { id: 'histoire', nom: 'Gagner 10 combats d\'histoire', cle: 'histoire', objectif: 10, recompense: { pierres: { parfaite: 1 } } },
    { id: 'energie', nom: 'Dépenser 100 points d\'énergie', cle: 'energie1', objectif: 100, recompense: { pierresAme: 5 } },
  ],
  [
    { id: 'connexion', nom: 'Cinquième jour', objectif: 1, recompense: { kamas: 30_000 } },
    { id: 'donjon', nom: 'Gagner 10 combats de donjon', cle: 'donjon', objectif: 10, recompense: { runes: [{ etoiles: 5 }] } },
    { id: 'ameliorer', nom: 'Améliorer 5 fois un monstre', cle: 'ameliorer', objectif: 5, recompense: { energie: 30 } },
  ],
  [
    { id: 'connexion', nom: 'Sixième jour', objectif: 1, recompense: { pierresAme: 10 } },
    { id: 'invoquer', nom: 'Invoquer 10 monstres', cle: 'invoquer', objectif: 10, recompense: { fragments: 5 } },
    { id: 'rune', nom: 'Améliorer 5 fois une rune', cle: 'rune', objectif: 5, recompense: { kamas: 30_000 } },
  ],
  [
    { id: 'connexion', nom: 'Septième jour : bon retour pour de bon !', objectif: 1, recompense: { pierres: { legendaire: 1 } } },
    { id: 'histoire', nom: 'Gagner 20 combats d\'histoire', cle: 'histoire', objectif: 20, recompense: { fragments: 10 } },
    { id: 'donjon', nom: 'Gagner 20 combats de donjon', cle: 'donjon', objectif: 20, recompense: { pierres: { parfaite: 2 } } },
  ],
];

const cle = (jour: number, id: string) => `${jour}:${id}`;
/** Jours (date de Paris, remise à 6 h) écoulés entre deux instants. */
const ecart = (a: number, b: number) => Math.round((Date.parse(jourMissions(b)) - Date.parse(jourMissions(a))) / JOUR);

/** À appeler avant de noter la visite : lance les Missions Retour après 7 jours d'absence. */
export function lancerRetour(j: Joueur, maintenant: number): Joueur {
  if (j.derniereVisite === undefined || maintenant - j.derniereVisite < ABSENCE_MISSIONS_RETOUR) return j;
  if (retourActif(j, maintenant)) return j;
  return { ...j, missionsRetour: { debut: maintenant, depart: { ...(j.compteurs ?? {}) }, recues: [] } };
}

/** Jour ouvert (1 à 7), 0 si pas de retour. */
export function jourRetour(j: Joueur, maintenant: number): number {
  const r = j.missionsRetour;
  return r ? Math.min(JOURS_RETOUR.length, ecart(r.debut, maintenant) + 1) : 0;
}

/** Jours qui restent avant la fermeture de l'onglet. */
export const joursRestants = (j: Joueur, maintenant: number) => (j.missionsRetour ? DUREE_MISSIONS_RETOUR - ecart(j.missionsRetour.debut, maintenant) : 0);

export const toutRecu = (j: Joueur) => JOURS_RETOUR.every((l, i) => l.every((m) => j.missionsRetour?.recues.includes(cle(i + 1, m.id))));

/** L'onglet reste là 14 jours, ou jusqu'à ce que tout soit reçu. */
export function retourActif(j: Joueur, maintenant: number): boolean {
  const r = j.missionsRetour;
  return !!r && ecart(r.debut, maintenant) < DUREE_MISSIONS_RETOUR && !toutRecu(j);
}

export function avancementRetour(j: Joueur, m: MissionRetour): number {
  if (!m.cle) return 1;
  const r = j.missionsRetour;
  return Math.min(m.objectif, Math.max(0, (j.compteurs?.[m.cle] ?? 0) - (r?.depart[m.cle] ?? 0)));
}

export const recueRetour = (j: Joueur, jour: number, m: MissionRetour) => !!j.missionsRetour?.recues.includes(cle(jour, m.id));

export function peutRecevoirRetour(j: Joueur, jour: number, m: MissionRetour, maintenant: number): boolean {
  return retourActif(j, maintenant) && jour <= jourRetour(j, maintenant) && !recueRetour(j, jour, m) && avancementRetour(j, m) >= m.objectif;
}

export function recevoirRetour(j: Joueur, jour: number, id: string, maintenant: number): Joueur {
  const m = JOURS_RETOUR[jour - 1]?.find((x) => x.id === id);
  if (!m || !peutRecevoirRetour(j, jour, m, maintenant)) throw new Error('Mission Retour pas finie ou déjà reçue');
  const k = appliquerContenu(j, m.recompense, maintenant);
  return { ...k, missionsRetour: { ...k.missionsRetour!, recues: [...k.missionsRetour!.recues, cle(jour, m.id)] } };
}

export function aRecevoirRetour(j: Joueur, maintenant: number): boolean {
  return JOURS_RETOUR.some((l, i) => l.some((m) => peutRecevoirRetour(j, i + 1, m, maintenant)));
}
