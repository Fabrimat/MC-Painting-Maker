import { zipSync, strToU8 } from 'fflate';
import { get } from 'svelte/store';
import type { ProjectState, Painting } from '../paintings/types';
import { ensurePackUUIDs } from '../paintings/defaults';
import { devLog } from '../util/devlog';
import { devMode } from '../stores/devMode';
import { rasterize, rasterizeWithInfo } from '../paintings/rasterize';
import { buildBpManifest, buildRpManifest } from './manifest';
import { buildEntityBehavior } from './entity';
import { buildClientEntity } from './client_entity';
import { buildGeometry } from './geometry';
import { buildRenderController } from './render_controller';
import { buildItemTexture } from './item_texture';
import { buildItem } from './item';
import { buildCatalog } from './catalog';
import { buildBpLang, buildRpLang, LANGUAGES_JSON } from './lang';
import { buildMainJs } from './script';
import { buildVersionMcfunction } from './version';
import {
  buildOrientAnimations, buildOrientAnimationController, ORIENT_ANIMATION_FILE,
} from './orient_animation';
import {
  paintingFileBase, paintingIconTextureKey, spawnEggTextureKey, usesPlacerItems,
} from './identifiers';
import { base64ToUint8 } from '../util/base64';
import { buildBackTexturePng, BACK_TEXTURE_FILENAME } from './back_texture';
import { buildBackRenderController } from './back_render_controller';

// `hasTransparency` is true when the final texture has any pixel with alpha < 255.
export type Textures = { texture: Uint8Array; iconTexture: Uint8Array; hasTransparency?: boolean };

function json(obj: unknown): Uint8Array {
  return strToU8(JSON.stringify(obj, null, 2));
}

export async function assembleArchive(
  state: ProjectState,
  textures: Map<string, Textures>,
  backTexture: Uint8Array,
  opts: { debug?: boolean; buildSha?: string; buildDate?: string } = {},
): Promise<Uint8Array> {
  const ns = state.pack.namespace;
  const bp = `BP_${ns}/`;
  const rp = `RP_${ns}/`;
  const files: Record<string, Uint8Array> = {};
  const buildSha = opts.buildSha || 'unknown';
  const buildDate = opts.buildDate || new Date().toISOString();

  files[`${bp}manifest.json`] = json(buildBpManifest(state));
  files[`${bp}scripts/main.js`] = strToU8(buildMainJs(ns, {
    debug: opts.debug, buildSha, buildDate,
    breakInSurvival: state.pack.breakInSurvival, breakInAdventure: state.pack.breakInAdventure,
  }));
  files[`${bp}functions/${ns}/version.mcfunction`] = strToU8(buildVersionMcfunction({ buildSha, buildDate }));
  files[`${bp}texts/en_US.lang`] = strToU8(buildBpLang(state));
  files[`${bp}texts/languages.json`] = strToU8(LANGUAGES_JSON);
  const cat = buildCatalog(state);
  if (cat) files[`${bp}item_catalog/crafting_item_catalog.json`] = json(cat);
  if (state.pack.iconPngBase64) {
    files[`${bp}pack_icon.png`] = base64ToUint8(state.pack.iconPngBase64);
  }
  const placerItems = usesPlacerItems(state);
  for (const p of state.paintings) {
    const fb = paintingFileBase(p);
    files[`${bp}entities/${fb}.behavior.json`] = json(buildEntityBehavior(state, p));
    // v3 ships one .item.json per painting; v2 relies on the auto spawn-egg
    // pipeline and has no behavior-pack item file at all.
    if (placerItems) {
      files[`${bp}items/${fb}.item.json`] = json(buildItem(state, p));
    }
  }

  files[`${rp}manifest.json`] = json(buildRpManifest(state));
  files[`${rp}texts/en_US.lang`] = strToU8(buildRpLang(state));
  files[`${rp}texts/languages.json`] = strToU8(LANGUAGES_JSON);
  files[`${rp}textures/item_texture.json`] = json(buildItemTexture(state));
  if (state.pack.iconPngBase64) {
    files[`${rp}pack_icon.png`] = base64ToUint8(state.pack.iconPngBase64);
  }
  for (const p of state.paintings) {
    const fb = paintingFileBase(p);
    files[`${rp}entity/${fb}.entity.json`] = json(buildClientEntity(state, p, textures.get(p.id)?.hasTransparency ?? false));
    files[`${rp}models/entity/${fb}.geo.json`] = json(buildGeometry(p));
    files[`${rp}render_controllers/${fb}.rc.json`] = json(buildRenderController(p));
    const tx = textures.get(p.id);
    if (tx) {
      files[`${rp}textures/entity/${fb}.png`] = tx.texture;
      // The PNG path has to match the texture key registered in
      // item_texture.json. v3 uses `<slug>_icon`, v2 uses `<slug>_egg`.
      const iconKey = placerItems ? paintingIconTextureKey(p) : spawnEggTextureKey(p);
      files[`${rp}textures/items/${iconKey}.png`] = tx.iconTexture;
    }
  }

  // Pack-shared back texture + render controller
  files[`${rp}textures/entity/${BACK_TEXTURE_FILENAME}.png`] = backTexture;
  files[`${rp}render_controllers/${BACK_TEXTURE_FILENAME}.rc.json`] = json(buildBackRenderController());

  // Pack-shared orient animation + controller. Every painting's client_entity
  // references the same short names, so one file pair covers every entity.
  files[`${rp}animations/${ORIENT_ANIMATION_FILE}.animation.json`] = json(buildOrientAnimations());
  files[`${rp}animation_controllers/${ORIENT_ANIMATION_FILE}.ac.json`] = json(buildOrientAnimationController());

  return zipSync(files);
}

export function archiveFilename(state: ProjectState): string {
  const safe = state.pack.name.replace(/[^a-zA-Z0-9_\- ]+/g, '').trim() || 'paintings';
  return `${safe}.mcaddon`;
}

function fitContain(p: Painting, w16: number, h16: number) {
  if (!p.source) {
    return { x16: 0, y16: 0, w16, h16, rotation: 0 as const, flipX: false, flipY: false };
  }
  const srcRatio = p.source.naturalW / p.source.naturalH;
  const dstRatio = w16 / h16;
  let dw: number, dh: number;
  if (srcRatio >= dstRatio) {
    dw = w16;
    dh = Math.max(1, Math.round(w16 / srcRatio));
  } else {
    dh = h16;
    dw = Math.max(1, Math.round(h16 * srcRatio));
  }
  return {
    x16: Math.round((w16 - dw) / 2),
    y16: Math.round((h16 - dh) / 2),
    w16: dw, h16: dh, rotation: 0 as const, flipX: false, flipY: false,
  };
}

async function rasterizeIcon(p: Painting): Promise<Uint8Array> {
  const iconPainting: Painting = {
    ...p,
    canvasW16: 16,
    canvasH16: 16,
    textureDensity: 1,
    transform: fitContain(p, 16, 16),
  };
  return await rasterize(iconPainting);
}

export async function buildMcaddonBlob(state: ProjectState): Promise<Blob> {
  const t0 = performance.now();
  const debug = get(devMode);
  // Vite-injected globals. Same values the PackDrawer footer displays, so
  // the in-game /function <ns>/version output matches the web UI's build
  // stamp 1:1, making cache-vs-code mismatches easy to spot.
  const buildSha = typeof __BUILD_SHA__ === 'string' ? __BUILD_SHA__ : 'unknown';
  const buildDate = typeof __BUILD_DATE__ === 'string' ? __BUILD_DATE__ : new Date().toISOString();
  devLog('build', 'start', { paintings: state.paintings.length, namespace: state.pack.namespace, debug, buildSha, buildDate });
  // Defensive: if the caller somehow gets here with empty UUIDs (e.g. a project loaded
  // from an external JSON that predates ensurePackUUIDs), populate them now.
  const ready = ensurePackUUIDs(state);
  const textures = new Map<string, Textures>();
  for (const p of ready.paintings) {
    const { png: texture, hasTransparency } = await rasterizeWithInfo(p);
    const iconTexture = await rasterizeIcon(p);
    textures.set(p.id, { texture, iconTexture, hasTransparency });
  }
  const backTexture = await buildBackTexturePng();
  const bytes = await assembleArchive(ready, textures, backTexture, { debug, buildSha, buildDate });
  devLog('build', 'done', {
    paintings: ready.paintings.length,
    bytes: bytes.byteLength,
    ms: Math.round(performance.now() - t0),
    debug,
    buildSha,
  });
  return new Blob([bytes.buffer as ArrayBuffer], { type: 'application/octet-stream' });
}
