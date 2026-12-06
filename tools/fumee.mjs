/**
 * Test de fumée : lance le jeu (serveur de dév Vite, planches relayées sous /r2) dans Chrome sans tête
 * et échoue à la moindre erreur JavaScript. Lancé avant chaque mise en ligne (`npm run fumee`, workflow de déploiement).
 * 1. Parcours d'un nouveau joueur, joué au doigt (vrais clics) : île, préparation, « Combattre », ×3 et Auto jusqu'à la victoire,
 *    invocation, rune portée, puis la page est rechargée et la sauvegarde vérifiée (et l'export/import).
 * 2. Chaque écran ouvert sur PC (1280 × 720), avec une partie de test : Astrub fini, une équipe 6★ avec des runes, des pierres, des cadeaux.
 * 3. Les mêmes écrans sur téléphone en paysage (844 × 390, écran tactile, densité 2).
 * Les zones et donjons pas encore faits sont aussi ouverts, pour vérifier qu'ils restent fermés sans planter.
 * CAPTURES=dossier : enregistre une capture de chaque écran.
 */
import { mkdirSync } from 'node:fs';
import { createServer } from 'vite';
import { chromium } from 'playwright';

const PORT = 5299;
const CAPTURES = process.env.CAPTURES;
if (CAPTURES) mkdirSync(CAPTURES, { recursive: true });
const serveur = await createServer({ server: { port: PORT, host: '127.0.0.1' }, logLevel: 'error' });
await serveur.listen();
const navigateur = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });
const CLE = 'arene-des-douze:joueur';
const erreurs = [];
let page, passe = '', tactile = false;

async function ouvrir(nom, options) {
  passe = nom;
  tactile = !!options.hasTouch;
  if (page) await page.context().close();
  const contexte = await navigateur.newContext(options);
  page = await contexte.newPage();
  page.on('pageerror', (e) => erreurs.push(`[${passe}] ${e}`));
  page.on('console', (m) => { if (m.type() === 'error' && /Fichier introuvable/.test(m.text())) erreurs.push(`[${passe}] ${m.text()}`); });
}
const attendre = (ms) => page.waitForTimeout(ms);
const capture = async (nom) => { if (CAPTURES) await page.screenshot({ path: `${CAPTURES}/${passe}-${nom.replace(/[^a-z0-9]+/gi, '_')}.png` }); };
const joueur = () => page.evaluate((k) => JSON.parse(localStorage.getItem(k) || 'null'), CLE);
const verifier = (ok, texte) => { console.log(`${ok ? '✓' : '✗'} ${texte}`); if (!ok) erreurs.push(`[${passe}] ${texte}`); };
const sceneActive = () => page.evaluate(() => window.game.scene.getScenes(true).map((s) => s.scene.key));

/** Touche (ou clique) le texte visible `libelle` de la scène active, à sa vraie place à l'écran. */
async function toucher(libelle) {
  const pos = await page.evaluate((l) => {
    const g = window.game, r = g.canvas.getBoundingClientRect();
    for (const s of g.scene.getScenes(true)) {
      const t = s.children.list.find((o) => o.type === 'Text' && o.visible && o.active && o.text === l);
      if (t) {
        const b = t.getBounds();
        return { x: r.left + ((b.centerX) / 1280) * r.width, y: r.top + ((b.centerY) / 720) * r.height };
      }
    }
    return null;
  }, libelle);
  if (!pos) throw new Error(`[${passe}] bouton « ${libelle} » introuvable (scènes : ${await sceneActive()})`);
  if (tactile) await page.touchscreen.tap(pos.x, pos.y);
  else await page.mouse.click(pos.x, pos.y);
  await attendre(400);
}

const texteVisible = (l) => page.evaluate((l) => window.game.scene.getScenes(true).some((s) => s.children.list.some((o) => o.type === 'Text' && o.visible && o.active && o.text === l)), l);

const ecran = async (nom, cle, data) => {
  const avant = erreurs.length;
  await page.evaluate(([c, d]) => {
    const g = window.game;
    for (const s of g.scene.getScenes(false)) if (s.scene.isActive() || s.scene.isPaused() || s.scene.isSleeping()) g.scene.stop(s.scene.key);
    g.scene.start(c, d);
  }, [cle, data ?? {}]);
  await attendre(cle === 'combat' ? 6000 : 2500);
  await capture(nom);
  console.log(`${erreurs.length > avant ? '✗' : '✓'} ${nom}`);
};

/** Parcours d'un nouveau joueur, au doigt. */
async function parcours() {
  await page.goto(`http://127.0.0.1:${PORT}/`);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await attendre(6000);
  await capture('ile-nouveau-joueur');
  const j0 = await joueur();
  verifier(!!j0 && j0.monstres.length === 4, 'Nouveau joueur : 4 monstres de départ, partie sauvegardée');

  // le premier stage se gagne à tous les coups en auto (choix de Mathis) ; une défaite est notée, puis on rejoue (3 essais au plus)
  const debut = Date.now();
  let j = await joueur(), essais = 0;
  while (!j.stagesFinis.includes('astrub-1') && essais < 3) {
    essais++;
    await ecran(`Préparation (nouveau joueur, essai ${essais})`, 'preparation', { stage: 'astrub-1' });
    await toucher('Combattre');
    await attendre(5000);
    verifier((await sceneActive()).includes('combat'), '« Combattre » lance le combat');
    // vitesse ×3 et Auto (le jeu garde les réglages du combat d'avant : on touche seulement ce qui manque)
    for (const v of ['×1', '×2']) if (await texteVisible(v)) await toucher(v);
    if (await texteVisible('▶ Auto')) await toucher('▶ Auto');
    const t0 = Date.now();
    let fini = false;
    // la machine de GitHub dessine sans carte graphique : un combat peut y prendre plusieurs minutes
    while (!fini && Date.now() - t0 < 420_000) {
      await attendre(2000);
      j = await joueur();
      // une victoire n'est écrite qu'à l'écran de fin : seule une vraie défaite (ou un nul) arrête l'attente
      fini = j.stagesFinis.includes('astrub-1') || await page.evaluate(() => { const c = window.game.scene.getScene('combat').combat; return !!c?.fini && c.vainqueur !== 'A'; });
    }
    if (!j.stagesFinis.includes('astrub-1')) {
      await capture(`defaite-${essais}`);
      if (!fini) { verifier(false, `Combat du premier stage pas fini en ${Math.round((Date.now() - t0) / 1000)} s`); break; }
      verifier(false, `Défaite au premier stage (essai ${essais}) : il doit se gagner à tous les coups`);
    }
  }
  await attendre(2000);
  await capture('victoire');
  verifier(j.stagesFinis.includes('astrub-1'), `Premier stage gagné en auto (${essais} essai${essais > 1 ? 's' : ''}, ${Math.round((Date.now() - debut) / 1000)} s)`);
  verifier(j.kamas > j0.kamas && j.pierresAme >= 1, 'Butin reçu : kamas et pierre d\'âme');
  // (l'énergie gagnée en butin peut ramener la jauge à 500 : on regarde l'énergie dépensée, comptée par les missions)
  verifier((j.missions?.compte?.energie1 ?? 0) >= 3, 'Énergie payée au départ');

  await ecran('Invocation (nouveau joueur)', 'invocation');
  await toucher('Invoquer');
  await attendre(6000);
  await capture('invocation-faite');
  const ji = await joueur();
  verifier(ji.monstres.length === j.monstres.length + 1 && ji.pierresAme === j.pierresAme - 1, 'Invocation : un monstre de plus, une pierre d\'âme de moins');

  // une rune portée par le leader (donnée par le jeu lui-même), puis sa fiche
  await page.evaluate(async () => {
    const { charger, sauver } = await import('/src/render/sauvegarde.ts');
    const { donnerRune, equiper } = await import('/src/sim/inventaire.ts');
    const j = charger();
    const d = donnerRune(j, { etoiles: 2, set: 'iop', emplacement: 1 }, 7);
    sauver(equiper(d.joueur, d.rune.uid, j.equipe[0], Date.now()));
  });
  const leader = (await joueur()).equipe[0];
  await ecran('Fiche du leader (rune portée)', 'monstre', { uid: leader, retour: { scene: 'ile' } });

  // la page est rechargée : tout est encore là
  const avantRecharge = await joueur();
  await page.reload();
  await attendre(6000);
  const apres = await joueur();
  verifier(JSON.stringify(apres.stagesFinis) === JSON.stringify(avantRecharge.stagesFinis) && apres.monstres.length === avantRecharge.monstres.length
    && apres.runes?.some((r) => r.porteur === leader), 'Après rechargement : stages, monstres et rune portée sont gardés');
  const export_ok = await page.evaluate(async () => {
    const { charger, exporter, importer } = await import('/src/render/sauvegarde.ts');
    const j = charger();
    return JSON.stringify(importer(exporter(j))) === JSON.stringify(j);
  });
  verifier(export_ok, 'Export puis import par code : même partie');
}

/** Chaque écran, avec la partie de test. */
async function ecrans() {
  await page.goto(`http://127.0.0.1:${PORT}/`);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  const avantIle = erreurs.length;
  await attendre(6000);
  console.log(erreurs.length > avantIle ? '✗ Île' : '✓ Île');
  // partie de test
  await page.evaluate(() => {
    const k = 'arene-des-douze:joueur';
    const j = JSON.parse(localStorage.getItem(k));
    j.stagesFinis = ['astrub-1', 'astrub-2', 'astrub-3', 'astrub-4', 'astrub-5', 'astrub-6', 'astrub-7'];
    j.monstres = [
      { uid: 1, id: 'dragoss_argile', etoiles: 6, niveau: 40, xp: 0 }, { uid: 2, id: 'koalak_indigo', etoiles: 6, niveau: 40, xp: 0 },
      { uid: 3, id: 'gelee_royale_menthe', etoiles: 6, niveau: 40, xp: 0 }, { uid: 4, id: 'bouftou_nuageux', etoiles: 4, niveau: 1, xp: 0 },
    ];
    j.equipe = [1, 2, 3, 4]; j.equipesStages = {}; j.pierresAme = 20; j.pierres = { parfaite: 2 }; j.kamas = 500000;
    j.energie = { n: 300, depuis: Date.now() };
    j.runes = [1, 2, 3, 4, 5, 6].map((e) => ({ uid: e, set: e < 5 ? 'sram' : 'steamer', emplacement: e, etoiles: 5, grade: 2, niveau: 6, principale: e === 1 ? 'atq_fixe' : e === 3 ? 'def_fixe' : e === 5 ? 'pv_fixe' : 'atq', sous: [], porteur: 1 }));
    j.prochainUidRune = 7;
    localStorage.setItem(k, JSON.stringify(j));
  });
  await ecran('Île (partie de test)', 'ile');
  await ecran('Zaap', 'zaap');
  await ecran('Zaap · Astrub', 'zaap', { zone: 'astrub' });
  await ecran('Préparation', 'preparation', { stage: 'astrub-1' });
  await ecran('Combat d\'histoire', 'combat', { stage: 'astrub-1' });
  await ecran('Donjons', 'donjons');
  await ecran('Combat de donjon', 'combat', { stage: 'donjon:bouftous-1', repetition: { total: 2, fait: 0, arret: false, historique: [], cumul: { kamas: 0, pierresAme: 0, parfaites: 0, energie: 0, runes: {}, symboles: 0, monstres: 0 } } });
  await ecran('Invocation', 'invocation');
  await ecran('Cercle d\'amélioration', 'cercle');
  await ecran('Fiche et runes', 'monstre', { uid: 1, retour: { scene: 'ile' } });
  await ecran('Missions', 'missions');
  await ecran('Réception', 'reception');
  await ecran('Chemin de l\'invocateur', 'chemin');
  await ecran('Bestiaire', 'bestiaire');
  await ecran('Monstres (grille)', 'monstres');
  await ecran('Monstres (détail)', 'monstres', { uid: 1, vue: 'detail' });
  await ecran('Options', 'options');
  await ecran('Combats à répétition', 'ile', { ouvrir: 'repetition' });
  await ecran('Combat d\'exploration', 'ile', { ouvrir: 'exploration' });
  // contenu pas encore fait : fermé, sans planter
  await ecran('Zaap · Madrestam (à venir)', 'zaap', { zone: 'madrestam' });
  await ecran('Donjons · Dragon Cochon (à venir)', 'donjons', { donjon: 'dragon_cochon' });
  const energieAvant = (await joueur()).energie.n;
  await page.evaluate(async () => {
    const { lancerCombat } = await import('/src/render/lancement.ts');
    lancerCombat(window.game.scene.getScene('donjons'), 'donjon:dragon_cochon-1');
  });
  await attendre(2500);
  const scenes = await sceneActive(), energieApres = (await joueur()).energie.n;
  verifier(!scenes.includes('combat') && energieApres >= energieAvant, 'Un donjon pas encore fait ne se lance pas (retour à la carte, énergie gardée)');
}
try {
  await ouvrir('pc', { viewport: { width: 1280, height: 720 } });
  console.log('— Parcours d\'un nouveau joueur (PC)');
  await parcours();
  console.log('— Écrans (PC 1280 × 720)');
  await ecrans();
  await ouvrir('telephone', { viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  console.log('— Parcours d\'un nouveau joueur (téléphone, au doigt)');
  await parcours();
  console.log('— Écrans (téléphone 844 × 390, paysage)');
  await ecrans();
} catch (e) {
  erreurs.push(`[${passe}] ${e?.message ?? e}`);
} finally {
  await navigateur.close();
  await serveur.close();
}
if (erreurs.length) {
  console.error(`\n${erreurs.length} erreur(s) :\n` + erreurs.join('\n'));
  process.exit(1);
}
console.log('\nAucune erreur.');
