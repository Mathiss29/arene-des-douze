import Phaser from 'phaser';
/**
 * Adresses des planches de monstres.
 * - Les atlas JSON sont dans public/assets/sprites (copiés depuis Diablofus).
 * - Les images AVIF restent sur le R2 de Diablofus. En dév, Vite les relaie sous /r2 (vite.config.ts) ;
 *   en ligne, le build lit VITE_ASSETS_URL (https://assets.diablofus.com).
 */
const DISTANT = ((import.meta.env.VITE_ASSETS_URL as string | undefined) || '/r2').replace(/\/+$/, '');

/** Dossier où Phaser va chercher les pages d'images d'un multi-atlas. */
import PLANCHES_HD from '../data/planches_hd.json';
/** Planches refaites en grand (nettes) : elles sont dans le jeu ; les autres restent sur le R2 de Diablofus. */
export const dossierPlanche = (atlas: string) => (atlas in PLANCHES_HD ? 'assets/sprites/' : `${DISTANT}/sprites/`);

/** Atlas JSON d'une planche. */
export const atlasPlanche = (cle: string) => `assets/sprites/${cle}.json`;

/** Fichier lourd hébergé sur le R2 (décors d'arène…), ex. « mondes/astrub/sol_arene_kwakwa.webp ». */
export const distant = (chemin: string) => `${DISTANT}/${chemin}`;

/** Arène de combat : celles du jeu (« arenes/kwakwa.webp », recomposées avec leur décor) sont dans le dépôt, les autres sur le R2. */
export const imageArene = (chemin: string) => (chemin.startsWith('arenes/') ? `assets/${chemin}` : distant(chemin));

/** Pose l'arène en plein écran : nos arènes sont déjà cadrées en 16/9 ; les anciennes du R2 gardent leur recadrage. */
export function poserArene(scene: Phaser.Scene, chemin: string, largeur: number, hauteur: number) {
  if (chemin.startsWith('arenes/')) return scene.add.image(0, 0, `arene:${chemin}`).setOrigin(0).setDisplaySize(largeur, hauteur);
  const s = largeur / 2300;
  return scene.add.image(-520 * s, -600 * s, `arene:${chemin}`).setOrigin(0).setScale(s);
}
