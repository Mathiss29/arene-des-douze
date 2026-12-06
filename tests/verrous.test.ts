import { describe, expect, it } from 'vitest';
import { nouveauJoueur, type Joueur } from '../src/sim/joueur';
import { ZONES, brecheOuverte, prochainStage, stageAccessible, zoneOuverte } from '../src/sim/stages';
import { DONJONS, donjonOuvert, NB_NIVEAUX, cleDonjon } from '../src/sim/donjons';
import { lancerRepetition, peutExplorer } from '../src/sim/repetition';

/** Les zones et donjons pas encore faits restent fermés partout, même quand tout le reste est fini. */
const toutFini = (): Joueur => {
  const j = nouveauJoueur();
  const finis = ZONES.flatMap((z) => z.stages.flatMap((s) => [s, `${s}@1`, `${s}@2`]));
  const donjons = DONJONS.flatMap((d) => Array.from({ length: NB_NIVEAUX }, (_, i) => cleDonjon(d.id, i + 1)));
  return { ...j, stagesFinis: [...finis, ...donjons], recompensesZones: ZONES.map((z) => z.id) };
};
const T = Date.UTC(2026, 11, 6);

describe('contenu pas encore fait', () => {
  const vides = ZONES.filter((z) => !z.stages.length);
  const sansBoss = DONJONS.filter((d) => !d.boss);

  it('il y a bien des zones et des donjons à venir (sinon ce test ne sert plus)', () => {
    expect(vides.length + sansBoss.length).toBeGreaterThan(0);
  });

  it('une zone sans stages reste fermée, même avec tout fini', () => {
    const j = toutFini();
    for (const z of vides) expect(zoneOuverte(j, z), z.id).toBe(false);
  });

  it('un donjon sans boss reste fermé, même avec tout fini, et ses niveaux ne se lancent pas', () => {
    const j = { ...toutFini(), energie: { n: 500, depuis: T } };
    for (const d of sansBoss) {
      expect(donjonOuvert(j, d), d.id).toBe(false);
      for (let n = 1; n <= NB_NIVEAUX; n++) expect(stageAccessible(j, cleDonjon(d.id, n))).toBe(false);
      expect(() => lancerRepetition(j, cleDonjon(d.id, 1), 10, 1, T)).toThrow(/pas encore ouvert/);
    }
  });

  it('la Brèche ne s\'ouvre pas et « Continuer » ne propose rien de vide', () => {
    const j = toutFini();
    expect(brecheOuverte(j)).toBe(false);
    expect(prochainStage(j)).toBeNull();
  });
});

describe('stages verrouillés', () => {
  const j = { ...nouveauJoueur(), energie: { n: 500, depuis: T } };
  it('un nouveau joueur ne peut lancer que le premier stage', () => {
    expect(stageAccessible(j, 'astrub-1')).toBe(true);
    expect(stageAccessible(j, 'astrub-2')).toBe(false);
    expect(stageAccessible(j, 'astrub-1@1')).toBe(false);
    expect(stageAccessible(j, 'donjon:bouftous-1')).toBe(false);
  });
  it('les clés inconnues ou mal écrites sont refusées', () => {
    for (const c of ['', 'astrub-99', 'astrub-1@3', 'astrub-1@-1', 'astrub-1@1.5', 'astrub-1@01', 'donjon:bouftous-11', 'donjon:inconnu-1', 'madrestam-1'])
      expect(stageAccessible(j, c), c).toBe(false);
  });
  it('les combats à répétition et l\'exploration refusent un stage fermé', () => {
    expect(() => lancerRepetition(j, 'astrub-3', 10, 1, T)).toThrow(/pas encore ouvert/);
    expect(peutExplorer(j, 'donjon:bouftous-1')).toBe(false);
  });
});
