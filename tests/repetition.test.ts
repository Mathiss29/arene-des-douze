import { describe, expect, it } from 'vitest';
import { lireSauvegarde, nouveauJoueur, type Joueur } from '../src/sim/joueur';
import { energie } from '../src/sim/energie';
import { stage } from '../src/sim/stages';
import {
  avancerRepetition, combatsExploration, demanderArret, lancerExploration, lancerRepetition, recevoirExploration, repetitionActive, resume,
} from '../src/sim/repetition';

const T0 = 1_000_000_000_000;
const H = 3_600_000;
/** Une équipe niveau max, pour gagner les premiers stages. */
const fort = (): Joueur => {
  const j = nouveauJoueur();
  return { ...j, monstres: j.monstres.map((m) => ({ ...m, etoiles: 6, niveau: 40 })) };
};

describe('Combats à répétition', () => {
  it('tournent en arrière-plan : les combats tombent avec le temps, énergie payée à chacun', () => {
    let j = lancerRepetition(fort(), 'astrub-1', 10, 42, T0);
    expect(repetitionActive(j)).toBe(true);
    const e0 = energie(j, T0);
    j = avancerRepetition(j, T0 + 1000); // rien n'est fini en une seconde
    expect(j.repetition!.combats.length).toBe(0);
    j = avancerRepetition(j, T0 + 2 * H);
    const r = j.repetition!;
    expect(r.combats.length).toBe(10);
    expect(r.arret).toBe('fini');
    expect(repetitionActive(j)).toBe(false);
    expect(r.combats.every((c) => c.victoire)).toBe(true);
    expect(r.butin.kamas).toBeGreaterThan(0);
    expect(j.stagesFinis).toContain('astrub-1');
    expect(j.historiqueRepetition?.[0].fois).toBe(10);
    expect(energie(j, T0 + 2 * H)).toBeLessThan(e0 + 24); // 10 combats payés, la recharge ne rattrape pas tout
    // déterministe : même graine, même résultat, et rattraper en plusieurs fois donne pareil
    let k = lancerRepetition(fort(), 'astrub-1', 10, 42, T0);
    for (let t = T0; t <= T0 + 2 * H; t += 7000) k = avancerRepetition(k, t);
    expect(resume(k.repetition!)).toEqual(resume(r));
  });

  it('s\'arrêtent faute d\'énergie, ou après le combat en cours', () => {
    const pauvre = { ...fort(), energie: { n: 7, depuis: T0 } };
    let j = avancerRepetition(lancerRepetition(pauvre, 'astrub-1', 30, 1, T0), T0 + 3 * H);
    expect(j.repetition!.arret).toBe('energie');
    expect(j.repetition!.combats.length).toBeLessThan(30);
    j = demanderArret(lancerRepetition(fort(), 'astrub-1', 30, 1, T0));
    j = avancerRepetition(j, T0 + H);
    expect(j.repetition!.combats.length).toBe(1);
    expect(j.repetition!.arret).toBe('demande');
  });

  it('une seule série à la fois, et elle survit à la sauvegarde', () => {
    const j = lancerRepetition(fort(), 'astrub-1', 10, 1, T0);
    expect(() => lancerRepetition(j, 'astrub-1', 10, 2, T0)).toThrow();
    expect(lireSauvegarde(JSON.parse(JSON.stringify(j)))?.repetition).toEqual(j.repetition);
  });
});

describe('Combat d\'exploration', () => {
  const cle = 'donjon:bouftous-1';
  it('coûte 125 / 250 / 500 d\'énergie, dure 2 / 4 / 8 h et donne le butin sans kamas', () => {
    expect(() => lancerExploration(fort(), cle, 0, 1, T0)).toThrow(); // niveau pas encore gagné
    const j0 = { ...fort(), stagesFinis: ['astrub-1', cle] };
    expect(combatsExploration(j0, cle, 0)).toBe(45);
    expect(combatsExploration({ ...j0, tempsRepetition: { [cle]: 45_000 } }, cle, 2)).toBe(210);
    let j = lancerExploration(j0, cle, 0, 7, T0);
    expect(energie(j, T0)).toBe(energie(j0, T0) - 125);
    expect(() => recevoirExploration(j, T0 + H)).toThrow();
    const kamas = j.kamas, runes = (j.runes ?? []).length;
    const r = recevoirExploration(j, T0 + 2 * H);
    j = r.joueur;
    expect(j.exploration).toBeUndefined();
    expect(j.kamas).toBe(kamas);
    expect((j.runes ?? []).length - runes).toBe(r.runes.length);
    expect(r.runes.length).toBeGreaterThan(20); // 75 % de chances par combat, 45 combats
    expect(stage(cle).donjon).toBe('bouftous');
  });
});
