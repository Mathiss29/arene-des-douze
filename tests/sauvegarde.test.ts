import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { lireSauvegarde, nouveauJoueur, VERSION_SAUVEGARDE, type Joueur } from '../src/sim/joueur';
import { charger, effacer, exporter, importer, sauver } from '../src/render/sauvegarde';

const CLE = 'arene-des-douze:joueur';
const SECOURS = 'arene-des-douze:secours';

/** Stockage du navigateur simulé (localStorage n'existe pas sous Node). */
class Stockage {
  m = new Map<string, string>();
  panne = false;
  getItem(k: string) { if (this.panne) throw new Error('indisponible'); return this.m.get(k) ?? null; }
  setItem(k: string, v: string) { if (this.panne) throw new Error('plein'); this.m.set(k, String(v)); }
  removeItem(k: string) { if (this.panne) throw new Error('indisponible'); this.m.delete(k); }
  cles() { return [...this.m.keys()]; }
}
let stockage: Stockage;
beforeEach(() => { stockage = new Stockage(); (globalThis as { localStorage?: unknown }).localStorage = stockage; });
afterEach(() => { delete (globalThis as { localStorage?: unknown }).localStorage; });

/** Une partie en cours, sauvegardée par la version 1 (avant le 15 nov. 2026) : Astrub en partie fait, des runes, des missions. */
const partieV1 = () => ({
  version: 1, prochainUid: 7, kamas: 48_250, pierresAme: 3,
  monstres: [
    { uid: 1, id: 'piou_vert', etoiles: 2, niveau: 18, xp: 120 }, { uid: 2, id: 'kwak_de_flamme', etoiles: 2, niveau: 15, xp: 0 },
    { uid: 3, id: 'piou_bleu', etoiles: 2, niveau: 20, xp: 0 }, { uid: 4, id: 'piou_rouge', etoiles: 1, niveau: 15, xp: 40 },
    { uid: 6, id: 'scarafeuille_bleu', etoiles: 3, niveau: 1, xp: 0 },
  ],
  equipe: [3, 1, 2, 4], stagesFinis: ['astrub-1', 'astrub-2', 'astrub-3'], equipesStages: { 'astrub-3': [3, 1, 2, 4] },
  mine: 1_731_600_000_000, energie: { n: 41, depuis: 1_731_650_000_000 }, recompensesZones: [], pierres: { parfaite: 1 }, fragments: 12,
  decouverts: ['piou_vert', 'kwak_de_flamme', 'piou_bleu', 'piou_rouge', 'scarafeuille_bleu'], places: 50, vus: ['zone:astrub', 'tuto:zaap'],
  missions: { jour: '2026-11-14', compte: { histoire: 4 }, recues: ['histoire'], coffres: [] },
  cadeauxDonnes: ['bienvenue'], compteurs: { victoires: 9, invocations: 2 }, chemin: ['q1'],
  runes: [
    { uid: 1, set: 'iop', emplacement: 1, etoiles: 2, grade: 1, niveau: 3, principale: 'atq_fixe', sous: [{ stat: 'vit', valeur: 2, montees: 0 }], porteur: 3 },
    { uid: 2, set: 'iop', emplacement: 2, etoiles: 1, grade: 0, niveau: 0, principale: 'pv', sous: [] },
  ],
  prochainUidRune: 3, cree: 1_731_000_000_000, derniereVisite: 1_731_650_000_000,
});

describe('sauvegarde versionnée', () => {
  it('une sauvegarde d\'une version plus ancienne est lue et passée à la version actuelle', () => {
    const v1 = { ...nouveauJoueur(), version: 1, places: 50 };
    const l = lireSauvegarde(JSON.parse(JSON.stringify(v1)))!;
    expect(l.version).toBe(VERSION_SAUVEGARDE);
    expect(l.places).toBe(120);
  });
  it('une partie en cours de la version 1 garde tout : monstres, équipe, stages, runes, ressources', () => {
    const v1 = partieV1();
    const l = lireSauvegarde(JSON.parse(JSON.stringify(v1)))!;
    expect(l.version).toBe(VERSION_SAUVEGARDE);
    expect(l.monstres).toEqual(v1.monstres);
    expect(l.equipe).toEqual(v1.equipe);
    expect(l.stagesFinis).toEqual(v1.stagesFinis);
    expect(l.runes).toEqual(v1.runes);
    expect(l.kamas).toBe(v1.kamas);
    expect(l.pierres).toEqual(v1.pierres);
    expect(l.energie).toEqual(v1.energie);
    expect(l.compteurs).toEqual(v1.compteurs);
    expect(l.missions).toEqual(v1.missions);
    expect(l.prochainUid).toBe(7);
  });
  it('une version du futur ou un objet abîmé ne sont pas lus', () => {
    expect(lireSauvegarde({ ...nouveauJoueur(), version: VERSION_SAUVEGARDE + 1 })).toBeNull();
    expect(lireSauvegarde({ version: 2, monstres: 'x' })).toBeNull();
    expect(lireSauvegarde(null)).toBeNull();
    expect(lireSauvegarde('texte')).toBeNull();
  });
  it('les morceaux abîmés sont retirés sans perdre le reste', () => {
    const v = partieV1() as ReturnType<typeof partieV1> & { monstres: unknown[]; runes: unknown[] };
    v.monstres.push({ uid: 9, id: 'monstre_disparu', etoiles: 3, niveau: 1, xp: 0 }, { uid: 10, id: 'piou_vert', etoiles: 2, niveau: 99, xp: 0 });
    v.equipe = [3, 9, 1];
    v.runes.push(
      { uid: 5, set: 'set_inconnu', emplacement: 1, etoiles: 2, grade: 0, niveau: 0, principale: 'atq', sous: [] },
      { uid: 6, set: 'iop', emplacement: 7, etoiles: 2, grade: 0, niveau: 0, principale: 'atq', sous: [] },
      { uid: 7, set: 'iop', emplacement: 2, etoiles: 2, grade: 0, niveau: 0, principale: 'stat_inconnue', sous: [] },
      { uid: 8, set: 'iop', emplacement: 3, etoiles: 2, grade: 0, niveau: 0, principale: 'def', sous: [], porteur: 9 },
    );
    const l = lireSauvegarde(JSON.parse(JSON.stringify(v)))!;
    expect(l.monstres.map((m) => m.uid)).toEqual([1, 2, 3, 4, 6]);
    expect(l.equipe).toEqual([3, 1]);
    expect(l.runes!.map((r) => r.uid)).toEqual([1, 2, 8]);
    expect(l.runes!.find((r) => r.uid === 8)!.porteur).toBeUndefined(); // son porteur a disparu : elle revient dans l'inventaire
  });
});

describe('sauvegarde dans le navigateur', () => {
  it('sans sauvegarde : un nouveau joueur', () => {
    expect(charger()).toEqual(nouveauJoueur());
  });
  it('sauver puis charger rend la même partie', () => {
    const j = lireSauvegarde(partieV1())!;
    sauver(j);
    expect(charger()).toEqual(j);
  });
  it('une sauvegarde illisible n\'est jamais effacée : elle est mise de côté', () => {
    stockage.setItem(CLE, '{pas du json');
    expect(charger()).toEqual(nouveauJoueur());
    const cote = stockage.cles().find((k) => k.startsWith(`${CLE}:illisible:`));
    expect(cote).toBeDefined();
    expect(stockage.getItem(cote!)).toBe('{pas du json');
  });
  it('au changement de version, l\'ancienne sauvegarde est gardée en secours', () => {
    const v1 = JSON.stringify(partieV1());
    stockage.setItem(CLE, v1);
    sauver(charger());
    expect(stockage.getItem(SECOURS)).toBe(v1);
    expect(JSON.parse(stockage.getItem(CLE)!).version).toBe(VERSION_SAUVEGARDE);
  });
  it('« Recommencer » garde la partie en secours', () => {
    const j = lireSauvegarde(partieV1())!;
    sauver(j);
    effacer();
    expect(stockage.getItem(CLE)).toBeNull();
    expect(JSON.parse(stockage.getItem(SECOURS)!)).toEqual(j);
  });
  it('stockage indisponible (navigation privée, plein) : on joue quand même', () => {
    stockage.panne = true;
    expect(charger()).toEqual(nouveauJoueur());
    expect(() => sauver(nouveauJoueur())).not.toThrow();
    expect(() => effacer()).not.toThrow();
  });
});

describe('export et import par code', () => {
  const avecAccents = (): Joueur => ({
    ...lireSauvegarde(partieV1())!,
    reception: [{ id: 'cadeau-1', titre: 'Cadeau de l\'équipe — merci ! ✨ 🐑', contenu: { kamas: 1000 }, arrive: 1 }],
  });
  it('le code redonne exactement la même partie, accents et emojis compris', () => {
    const j = avecAccents();
    const code = exporter(j);
    expect(code.startsWith('AD1:')).toBe(true);
    expect(importer(code)).toEqual(j);
    expect(importer(`  ${code}\n`)).toEqual(j); // copié avec des espaces
    expect(importer(code.slice(4))).toEqual(j); // sans le préfixe
  });
  it('un code faux ou coupé est refusé', () => {
    const code = exporter(avecAccents());
    expect(importer('')).toBeNull();
    expect(importer('bonjour')).toBeNull();
    expect(importer(code.slice(0, code.length / 2))).toBeNull();
  });
  it('une très grosse partie (120 monstres, 5 000 runes) s\'exporte', () => {
    const base = lireSauvegarde(partieV1())!;
    const monstres = Array.from({ length: 120 }, (_, i) => ({ uid: i + 1, id: 'piou_vert', etoiles: 2 as const, niveau: 1, xp: 0 }));
    const runes = Array.from({ length: 5000 }, (_, i) => ({ ...base.runes![0], uid: i + 1, porteur: undefined }));
    const j = lireSauvegarde({ ...base, monstres, equipe: [1], runes })!;
    expect(importer(exporter(j))).toEqual(j);
  });
});
