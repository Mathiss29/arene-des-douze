import Phaser from 'phaser';
import { IleScene } from './render/IleScene';
import { cameraNette, facteurNettete, textesNets } from './render/nettete';
import { prechargerEcrans, quandSceneAjoutee, sceneDifferee } from './render/scenesDifferees';
import { RepetitionScene } from './render/RepetitionScene';
import { jouerMusique, pisteDe } from './render/musique';
import { noterErreur } from './render/sauvegarde';

// erreurs gardées pour « Signaler un bug » (Options)
window.addEventListener('error', (e) => noterErreur(`${e.message} @ ${e.filename}:${e.lineno}`));
window.addEventListener('unhandledrejection', (e) => noterErreur(`promesse : ${String(e.reason)}`));
const erreurConsole = console.error.bind(console);
console.error = (...a: unknown[]) => { noterErreur(a.map(String).join(' ')); erreurConsole(...a); };

// Écrans chargés à la demande (voir scenesDifferees.ts) : au démarrage, seuls l'île et la fenêtre des combats à répétition sont téléchargées
const CombatScene = sceneDifferee('combat', () => import('./render/CombatScene').then((m) => m.CombatScene));
const PreparationScene = sceneDifferee('preparation', () => import('./render/PreparationScene').then((m) => m.PreparationScene));
const CercleScene = sceneDifferee('cercle', () => import('./render/CercleScene').then((m) => m.CercleScene));
const ZaapScene = sceneDifferee('zaap', () => import('./render/ZaapScene').then((m) => m.ZaapScene));
const InvocationScene = sceneDifferee('invocation', () => import('./render/InvocationScene').then((m) => m.InvocationScene));
const MissionsScene = sceneDifferee('missions', () => import('./render/MissionsScene').then((m) => m.MissionsScene));
const ReceptionScene = sceneDifferee('reception', () => import('./render/ReceptionScene').then((m) => m.ReceptionScene));
const MonstreScene = sceneDifferee('monstre', () => import('./render/MonstreScene').then((m) => m.MonstreScene));
const DonjonsScene = sceneDifferee('donjons', () => import('./render/DonjonsScene').then((m) => m.DonjonsScene));
const CheminScene = sceneDifferee('chemin', () => import('./render/CheminScene').then((m) => m.CheminScene));
const BestiaireScene = sceneDifferee('bestiaire', () => import('./render/BestiaireScene').then((m) => m.BestiaireScene));
const VitrineScene = sceneDifferee('vitrine', () => import('./render/VitrineScene').then((m) => m.VitrineScene));
const OptionsScene = sceneDifferee('options', () => import('./render/OptionsScene').then((m) => m.OptionsScene));
const MonstresScene = sceneDifferee('monstres', () => import('./render/MonstresScene').then((m) => m.MonstresScene));

// Polices de Dofus 3 (Lexend pour l'interface, Rowdies pour les chiffres), chargées avant le premier texte
await Promise.all(['400 16px Fredoka', '600 16px Fredoka', '400 16px Lexend', '600 16px Lexend', '16px Rowdies'].map((f) => document.fonts.load(f).catch(() => undefined)));

// #vitrine : vitrine des planches ; #maquette-<nom> : maquette jouable avec son panneau de questions ; sinon l'île d'Incarnam
// (chargées seulement quand on les demande : les joueurs ne téléchargent pas les maquettes)
const MAQUETTES: Record<string, () => Promise<typeof Phaser.Scene>> = {
  '#maquette-eveils': () => import('./render/maquettes/MaquetteEveils').then((m) => m.MaquetteEveils),
  '#maquette-ecrans': () => import('./render/maquettes/MaquetteEcrans').then((m) => m.MaquetteEcrans),
};
const maquette = await MAQUETTES[location.hash]?.();
if (maquette) document.getElementById('jeu')!.style.width = 'calc(100% - min(380px, 42vw))';
const scenes = maquette ? [maquette] : location.hash === '#vitrine' ? [VitrineScene, IleScene, ZaapScene, InvocationScene, MissionsScene, PreparationScene, CombatScene, CercleScene] : [IleScene, ZaapScene, InvocationScene, MissionsScene, ReceptionScene, MonstreScene, DonjonsScene, CheminScene, BestiaireScene, OptionsScene, MonstresScene, PreparationScene, CombatScene, CercleScene, VitrineScene, RepetitionScene];

// Netteté : canevas à la taille réelle de l'écran (voir nettete.ts)
const K = facteurNettete(document.getElementById('jeu')!);
textesNets(K);

const jeu = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'jeu',
  backgroundColor: '#0e1916',
  // Les planches et les arènes viennent du R2 de Diablofus : images demandées en CORS
  loader: { crossOrigin: 'anonymous' },
  // Paysage uniquement (maquette « Combat : » 5A) : écran de 1280 × 720 mis à l'échelle
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH, width: 1280 * K, height: 720 * K },
  scene: scenes,
});

// Accès depuis la console du navigateur (débogage) : window.game.scene.getScene('combat')

(window as unknown as { game: Phaser.Game }).game = jeu;

// Chaque scène, y compris celles chargées plus tard : netteté (voir nettete.ts) et musique
// (chaque écran lance sa piste en s'ouvrant, en fondu ; rien ne change si c'est déjà la bonne ; pas dans les maquettes).
const brancherScene = (s: Phaser.Scene) => {
  cameraNette(s, K);
  if (!maquette) s.events.on(Phaser.Scenes.Events.CREATE, () => jouerMusique(s, pisteDe(s.scene.key)));
};
quandSceneAjoutee(brancherScene);
// Les scènes n'existent qu'une fois le jeu prêt (textures de base chargées) ; les autres écrans se téléchargent ensuite.
jeu.events.once(Phaser.Core.Events.READY, () => {
  for (const s of jeu.scene.getScenes(false)) brancherScene(s);
  if (!maquette) setTimeout(() => prechargerEcrans(jeu), 1500);
});
