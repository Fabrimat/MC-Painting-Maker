export type SemVer = [number, number, number];

export type PackMeta = {
  name: string;
  description: string;
  namespace: string;
  semver: SemVer;
  minEngineVersion: SemVer;
  iconPngBase64: string | null;
  creativeGroupName: string;
  // When true, the patch component of `semver` is incremented after every
  // successful .mcaddon build so Minecraft sees a fresh version on import.
  autoBumpVersion: boolean;
  // Whether players in Survival / Adventure can break placed paintings (they
  // drop their placer item). Creative players can always remove them.
  breakInSurvival: boolean;
  breakInAdventure: boolean;
};

export type PackUUIDs = {
  bpHeader: string;
  bpModule: string;
  bpScriptModule: string;
  rpHeader: string;
  rpModule: string;
};

export type Transform = {
  x16: number;
  y16: number;
  w16: number;
  h16: number;
  rotation: 0 | 90 | 180 | 270;
  flipX: boolean;
  flipY: boolean;
};

export type Source = {
  pngBase64: string;
  naturalW: number;
  naturalH: number;
};

export type Density = 'auto' | 1 | 2 | 4 | 8 | 16 | 32 | 64;
export type Resampling = 'smooth' | 'pixelated';
export type Material = 'alphatest' | 'alphablend';
// Whether the wooden back + frame edge is rendered. 'auto' hides it when the
// rasterized texture has any non-opaque pixel; 'show' / 'hide' force it.
export type Frame = 'auto' | 'show' | 'hide';

export type Painting = {
  id: string;
  name: string;
  // Internal slug used for entity identifiers, file names, geometry/render
  // controller names. When `slugLocked` is false the slug auto-derives from
  // `name`+`id`; when true it is user-owned and survives renames.
  slug: string;
  // Version of the slug-generation algorithm that produced `slug`. Stamped with
  // `CURRENT_SLUG_VERSION` whenever the slug is (re)derived.
  slugVersion: number;
  // Lock state controlling whether `slug` follows `name`. See applyPaintingPatch.
  slugLocked: boolean;
  canvasW16: number;
  canvasH16: number;
  source: Source | null;
  transform: Transform;
  resampling: Resampling;
  textureDensity: Density;
  material: Material;
  frame: Frame;
};

export type ProjectState = {
  // v2 = legacy auto spawn-egg pipeline; v3 = custom `minecraft:entity_placer`
  // items. Existing projects stay at their stored version so already-built
  // addons keep behaving identically after the editor upgrade.
  version: 2 | 3;
  pack: PackMeta;
  uuids: PackUUIDs;
  paintings: Painting[];
};
