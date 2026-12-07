import Phaser from 'phaser';

/**
 * Écrans chargés à la demande : au démarrage, le téléphone ne télécharge que l'île (et la fenêtre des combats à répétition).
 * Chaque autre écran est d'abord une « scène d'attente » qui porte sa clé ; dès que son code arrive, elle cède la place
 * à la vraie scène (même clé, mêmes données). Après l'ouverture de l'île, `prechargerEcrans()` les télécharge tous
 * en arrière-plan : la plupart du temps, l'écran est déjà là quand on le demande.
 */
type Charger = () => Promise<typeof Phaser.Scene>;

const chargeurs = new Map<string, Charger>();
const enCours = new Map<string, Promise<typeof Phaser.Scene>>();
let brancher: (s: Phaser.Scene) => void = () => undefined;

/** Réglages communs à chaque scène (netteté, musique), appliqués aussi aux scènes arrivées plus tard. */
export function quandSceneAjoutee(f: (s: Phaser.Scene) => void) { brancher = f; }

function charger(cle: string) {
  let p = enCours.get(cle);
  if (!p) {
    p = chargeurs.get(cle)!();
    // en cas d'échec (réseau), on pourra réessayer à la prochaine demande
    p.catch(() => enCours.delete(cle));
    enCours.set(cle, p);
  }
  return p;
}

/** Remplace la scène d'attente `cle` par la vraie ; la démarre avec `data` si l'attente était ouverte. */
function remplacer(jeu: Phaser.Game, cle: string, Vraie: typeof Phaser.Scene, attente: Phaser.Scene) {
  const mgr = jeu.scene;
  if (mgr.getScene(cle) !== attente) return;
  const ouverte = attente.sys.isActive() || attente.sys.isPaused() || attente.sys.isSleeping();
  const data = attente.sys.settings.data;
  mgr.remove(cle);
  const s = mgr.add(cle, Vraie, false);
  if (!s) return;
  brancher(s);
  if (ouverte) mgr.start(cle, data);
}

export function sceneDifferee(cle: string, chargeur: Charger): typeof Phaser.Scene {
  chargeurs.set(cle, chargeur);
  return class Attente extends Phaser.Scene {
    constructor() { super(cle); }
    create() {
      charger(cle).then(
        (Vraie) => remplacer(this.game, cle, Vraie, this),
        (e) => {
          console.error(`Écran « ${cle} » : chargement impossible (${String(e)})`);
          // on rend la main à l'île plutôt que de rester sur un écran vide
          if (this.sys.isActive()) this.scene.start('ile');
        },
      );
    }
  };
}

/** Télécharge en arrière-plan les écrans pas encore chargés, puis met en place les vraies scènes. */
export function prechargerEcrans(jeu: Phaser.Game) {
  for (const cle of chargeurs.keys()) {
    charger(cle).then((Vraie) => {
      const attente = jeu.scene.getScene(cle);
      // une scène d'attente ouverte se remplace elle-même (dans son create)
      const statut = attente?.sys.settings.status ?? -1;
      if (attente && (statut === Phaser.Scenes.PENDING || statut === Phaser.Scenes.INIT || statut === Phaser.Scenes.SHUTDOWN)) {
        remplacer(jeu, cle, Vraie, attente);
      }
    }, () => undefined);
  }
}
