/**
 * Phaser allégé : le même Phaser 3.80.1, sans ce que le jeu n'utilise pas (physique Arcade et Matter, tuiles, Camera3D, Facebook).
 * `vite.config.ts` fait pointer `import Phaser from 'phaser'` ici (les types restent ceux du paquet `phaser`).
 * Copie de `phaser/src/phaser.js` ; les drapeaux `typeof WEBGL_RENDERER`… sont remplacés par `drapeauxPhaser` dans vite.config.ts.
 */
import 'phaser/src/polyfills/requestVideoFrame';
import CONST from 'phaser/src/const';
import Extend from 'phaser/src/utils/object/Extend';
import Actions from 'phaser/src/actions';
import Animations from 'phaser/src/animations';
import BlendModes from 'phaser/src/renderer/BlendModes';
import Cache from 'phaser/src/cache';
import Cameras from 'phaser/src/cameras';
import Core from 'phaser/src/core';
import Class from 'phaser/src/utils/Class';
import Create from 'phaser/src/create';
import Curves from 'phaser/src/curves';
import Data from 'phaser/src/data';
import Display from 'phaser/src/display';
import DOM from 'phaser/src/dom';
import Events from 'phaser/src/events';
import FX from 'phaser/src/fx';
import Game from 'phaser/src/core/Game';
import GameObjects from './phaserObjets';
import Geom from 'phaser/src/geom';
import Input from 'phaser/src/input';
import Loader from 'phaser/src/loader';
import PMath from 'phaser/src/math';
import Plugins from 'phaser/src/plugins';
import Renderer from 'phaser/src/renderer';
import Scale from 'phaser/src/scale';
import ScaleModes from 'phaser/src/renderer/ScaleModes';
import Scene from 'phaser/src/scene/Scene';
import Scenes from 'phaser/src/scene';
import Sound from 'phaser/src/sound';
import Structs from 'phaser/src/structs';
import Textures from 'phaser/src/textures';
import Time from 'phaser/src/time';
import Tweens from 'phaser/src/tweens';
import Utils from 'phaser/src/utils';

const Phaser = Extend(false, {
  Actions, Animations, BlendModes, Cache, Cameras, Core, Class, Create, Curves, Data, Display, DOM, Events, FX, Game,
  GameObjects, Geom, Input, Loader, Math: PMath, Plugins, Renderer, Scale, ScaleModes, Scene, Scenes, Sound, Structs,
  Textures, Time, Tweens, Utils,
}, CONST);

globalThis.Phaser = Phaser;
export default Phaser;
