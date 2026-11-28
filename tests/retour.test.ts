import { describe, expect, it } from 'vitest';
import { lireSauvegarde, nouveauJoueur } from '../src/sim/joueur';
import { noterMission } from '../src/sim/missions';
import { JOURS_RETOUR, aRecevoirRetour, avancementRetour, jourRetour, lancerRetour, recevoirRetour, retourActif } from '../src/sim/retour';

const JOUR = 86_400_000;
const T0 = Date.UTC(2026, 10, 1, 12); // 1er nov. 2026, 13 h à Paris

describe('Missions Retour', () => {
  it('se lancent après 7 jours d\'absence, pas avant', () => {
    const j = { ...nouveauJoueur(), derniereVisite: T0 };
    expect(lancerRetour(j, T0 + 6 * JOUR).missionsRetour).toBeUndefined();
    const r = lancerRetour(j, T0 + 7 * JOUR);
    expect(r.missionsRetour?.debut).toBe(T0 + 7 * JOUR);
    expect(retourActif(r, T0 + 7 * JOUR)).toBe(true);
    expect(lancerRetour({ ...nouveauJoueur() }, T0).missionsRetour).toBeUndefined(); // nouveau joueur : rien
  });

  it('ouvrent un jour par jour et comptent depuis le retour', () => {
    const t = T0 + 8 * JOUR;
    let j = lancerRetour({ ...nouveauJoueur(), derniereVisite: T0, compteurs: { histoire: 50 } }, t);
    expect(jourRetour(j, t)).toBe(1);
    expect(jourRetour(j, t + JOUR)).toBe(2);
    expect(jourRetour(j, t + 30 * JOUR)).toBe(7);
    expect(aRecevoirRetour(j, t)).toBe(true); // cadeau de connexion
    const h = JOURS_RETOUR[0][1];
    expect(avancementRetour(j, h)).toBe(0); // les 50 victoires d'avant ne comptent pas
    j = noterMission(noterMission(noterMission(j, 'histoire', 1, t), 'histoire', 1, t), 'histoire', 1, t);
    expect(avancementRetour(j, h)).toBe(3);
    const k0 = j.kamas;
    j = recevoirRetour(j, 1, 'connexion', t);
    expect(j.kamas).toBe(k0 + 20_000);
    expect(() => recevoirRetour(j, 1, 'connexion', t)).toThrow();
    expect(() => recevoirRetour(j, 2, 'connexion', t)).toThrow(); // jour 2 pas encore ouvert
    expect(recevoirRetour(j, 2, 'connexion', t + JOUR).missionsRetour?.recues).toContain('2:connexion');
  });

  it('se ferment au bout de 14 jours et survivent à la sauvegarde', () => {
    const t = T0 + 8 * JOUR;
    const j = lancerRetour({ ...nouveauJoueur(), derniereVisite: T0 }, t);
    expect(retourActif(j, t + 14 * JOUR)).toBe(false);
    expect(lireSauvegarde(JSON.parse(JSON.stringify(j)))?.missionsRetour).toEqual(j.missionsRetour);
  });
});
