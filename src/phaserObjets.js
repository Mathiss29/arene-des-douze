/**
 * Objets de jeu de Phaser, sans ceux que le jeu n'utilise pas (copie allégée de `phaser/src/gameobjects/index.js`).
 * Retirés : Blitter, Bob, BitmapText, DynamicBitmapText, StaticBitmapText, RetroFont, DOMElement, Extern, PathFollower, RenderTexture, Rope, TileSprite, Video, Shader, Mesh, PointLight, Plane.
 * Il faut les importer pour s'en servir : chaque fabrique s'inscrit (`this.add.xxx`) en étant importée.
 */
import G_Events from 'phaser/src/gameobjects/events';
import G_DisplayList from 'phaser/src/gameobjects/DisplayList';
import G_GameObjectCreator from 'phaser/src/gameobjects/GameObjectCreator';
import G_GameObjectFactory from 'phaser/src/gameobjects/GameObjectFactory';
import G_UpdateList from 'phaser/src/gameobjects/UpdateList';
import G_Components from 'phaser/src/gameobjects/components';
import G_GetCalcMatrix from 'phaser/src/gameobjects/GetCalcMatrix';
import G_BuildGameObject from 'phaser/src/gameobjects/BuildGameObject';
import G_BuildGameObjectAnimation from 'phaser/src/gameobjects/BuildGameObjectAnimation';
import G_GameObject from 'phaser/src/gameobjects/GameObject';
import G_Container from 'phaser/src/gameobjects/container/Container';
import G_Graphics from 'phaser/src/gameobjects/graphics/Graphics';
import G_Group from 'phaser/src/gameobjects/group/Group';
import G_Image from 'phaser/src/gameobjects/image/Image';
import G_Layer from 'phaser/src/gameobjects/layer/Layer';
import G_Particles from 'phaser/src/gameobjects/particles';
import G_Sprite from 'phaser/src/gameobjects/sprite/Sprite';
import G_Text from 'phaser/src/gameobjects/text/Text';
import G_GetTextSize from 'phaser/src/gameobjects/text/GetTextSize';
import G_MeasureText from 'phaser/src/gameobjects/text/MeasureText';
import G_TextStyle from 'phaser/src/gameobjects/text/TextStyle';
import G_Zone from 'phaser/src/gameobjects/zone/Zone';
import G_Shape from 'phaser/src/gameobjects/shape/Shape';
import G_Arc from 'phaser/src/gameobjects/shape/arc/Arc';
import G_Curve from 'phaser/src/gameobjects/shape/curve/Curve';
import G_Ellipse from 'phaser/src/gameobjects/shape/ellipse/Ellipse';
import G_Grid from 'phaser/src/gameobjects/shape/grid/Grid';
import G_IsoBox from 'phaser/src/gameobjects/shape/isobox/IsoBox';
import G_IsoTriangle from 'phaser/src/gameobjects/shape/isotriangle/IsoTriangle';
import G_Line from 'phaser/src/gameobjects/shape/line/Line';
import G_Polygon from 'phaser/src/gameobjects/shape/polygon/Polygon';
import G_Rectangle from 'phaser/src/gameobjects/shape/rectangle/Rectangle';
import G_Star from 'phaser/src/gameobjects/shape/star/Star';
import G_Triangle from 'phaser/src/gameobjects/shape/triangle/Triangle';
import 'phaser/src/gameobjects/container/ContainerFactory';
import 'phaser/src/gameobjects/graphics/GraphicsFactory';
import 'phaser/src/gameobjects/group/GroupFactory';
import 'phaser/src/gameobjects/image/ImageFactory';
import 'phaser/src/gameobjects/layer/LayerFactory';
import 'phaser/src/gameobjects/particles/ParticleEmitterFactory';
import 'phaser/src/gameobjects/sprite/SpriteFactory';
import 'phaser/src/gameobjects/text/TextFactory';
import 'phaser/src/gameobjects/zone/ZoneFactory';
import 'phaser/src/gameobjects/shape/arc/ArcFactory';
import 'phaser/src/gameobjects/shape/curve/CurveFactory';
import 'phaser/src/gameobjects/shape/ellipse/EllipseFactory';
import 'phaser/src/gameobjects/shape/grid/GridFactory';
import 'phaser/src/gameobjects/shape/isobox/IsoBoxFactory';
import 'phaser/src/gameobjects/shape/isotriangle/IsoTriangleFactory';
import 'phaser/src/gameobjects/shape/line/LineFactory';
import 'phaser/src/gameobjects/shape/polygon/PolygonFactory';
import 'phaser/src/gameobjects/shape/rectangle/RectangleFactory';
import 'phaser/src/gameobjects/shape/star/StarFactory';
import 'phaser/src/gameobjects/shape/triangle/TriangleFactory';
import 'phaser/src/gameobjects/container/ContainerCreator';
import 'phaser/src/gameobjects/graphics/GraphicsCreator';
import 'phaser/src/gameobjects/group/GroupCreator';
import 'phaser/src/gameobjects/image/ImageCreator';
import 'phaser/src/gameobjects/layer/LayerCreator';
import 'phaser/src/gameobjects/particles/ParticleEmitterCreator';
import 'phaser/src/gameobjects/sprite/SpriteCreator';
import 'phaser/src/gameobjects/text/TextCreator';
import 'phaser/src/gameobjects/zone/ZoneCreator';
import G_NineSlice from 'phaser/src/gameobjects/nineslice/NineSlice';
import 'phaser/src/gameobjects/nineslice/NineSliceFactory';
import 'phaser/src/gameobjects/nineslice/NineSliceCreator';
import G_Light from 'phaser/src/gameobjects/lights/Light';
import G_LightsManager from 'phaser/src/gameobjects/lights/LightsManager';
import G_LightsPlugin from 'phaser/src/gameobjects/lights/LightsPlugin';

export default {
  Events: G_Events,
  DisplayList: G_DisplayList,
  GameObjectCreator: G_GameObjectCreator,
  GameObjectFactory: G_GameObjectFactory,
  UpdateList: G_UpdateList,
  Components: G_Components,
  GetCalcMatrix: G_GetCalcMatrix,
  BuildGameObject: G_BuildGameObject,
  BuildGameObjectAnimation: G_BuildGameObjectAnimation,
  GameObject: G_GameObject,
  Container: G_Container,
  Graphics: G_Graphics,
  Group: G_Group,
  Image: G_Image,
  Layer: G_Layer,
  Particles: G_Particles,
  Sprite: G_Sprite,
  Text: G_Text,
  GetTextSize: G_GetTextSize,
  MeasureText: G_MeasureText,
  TextStyle: G_TextStyle,
  Zone: G_Zone,
  Shape: G_Shape,
  Arc: G_Arc,
  Curve: G_Curve,
  Ellipse: G_Ellipse,
  Grid: G_Grid,
  IsoBox: G_IsoBox,
  IsoTriangle: G_IsoTriangle,
  Line: G_Line,
  Polygon: G_Polygon,
  Rectangle: G_Rectangle,
  Star: G_Star,
  Triangle: G_Triangle,
  NineSlice: G_NineSlice,
  Light: G_Light,
  LightsManager: G_LightsManager,
  LightsPlugin: G_LightsPlugin,
  // Fabriques (`this.add.xxx`) et créateurs (`this.make.xxx`) : ils s'inscrivent en étant importés ci-dessus.
  Factories: {},
  Creators: {},
};
