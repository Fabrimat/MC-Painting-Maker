import { describe, it, expect } from 'vitest';
import { createEmptyProject, createPaintingFromImage } from '../paintings/defaults';
import { buildClientEntity } from './client_entity';
import { paintingFileBase } from './identifiers';

describe('buildClientEntity', () => {
  it('v3: maps geometry, textures, render controllers and omits spawn_egg', () => {
    const proj = createEmptyProject();
    const p = createPaintingFromImage('A', { pngBase64: '', naturalW: 32, naturalH: 32 });
    proj.paintings.push(p);
    const j = buildClientEntity(proj, p);
    const d = j['minecraft:client_entity'].description;
    const fb = paintingFileBase(p);
    expect(d.identifier).toBe(`paintings:${fb}`);
    expect(d.materials.default).toBe('entity_alphatest');
    expect(d.materials.back).toBe('entity_alphatest');
    expect(d.textures.default).toBe(`textures/entity/${fb}`);
    expect(d.textures.back).toBe('textures/entity/painting_back');
    expect(d.geometry.default).toBe(`geometry.${fb}`);
    expect(d.render_controllers).toEqual([
      `controller.render.${fb}`,
      'controller.render.painting_back',
    ]);
    // The custom placer item replaces the auto-generated spawn egg.
    expect((d as { spawn_egg?: unknown }).spawn_egg).toBeUndefined();
  });

  it('uses entity_alphablend when material is alphablend', () => {
    const proj = createEmptyProject();
    const p = createPaintingFromImage('A', { pngBase64: '', naturalW: 32, naturalH: 32 });
    p.material = 'alphablend';
    proj.paintings.push(p);
    const j = buildClientEntity(proj, p);
    expect(j['minecraft:client_entity'].description.materials.default).toBe('entity_alphablend');
    expect(j['minecraft:client_entity'].description.materials.back).toBe('entity_alphablend');
  });

  it('wires the shared orient animation controller in scripts.animate', () => {
    const proj = createEmptyProject();
    const p = createPaintingFromImage('A', { pngBase64: '', naturalW: 32, naturalH: 32 });
    proj.paintings.push(p);
    const j = buildClientEntity(proj, p);
    const d = j['minecraft:client_entity'].description as any;
    expect(d.animations.orient).toBe('controller.animation.painting_orient');
    expect(d.animations.orient_floor).toBe('animation.painting_orient.floor');
    expect(d.animations.orient_ceiling).toBe('animation.painting_orient.ceiling');
    expect(d.scripts.animate).toContain('orient');
  });

  it('v2 (legacy): adds spawn_egg block referencing the egg texture key', () => {
    const proj = { ...createEmptyProject(), version: 2 as const };
    const p = createPaintingFromImage('A', { pngBase64: '', naturalW: 32, naturalH: 32 });
    proj.paintings.push(p);
    const j = buildClientEntity(proj, p);
    const d = j['minecraft:client_entity'].description as { spawn_egg?: { texture: string; texture_index: number } };
    expect(d.spawn_egg).toEqual({ texture: `${paintingFileBase(p)}_egg`, texture_index: 0 });
  });

  describe('frame (back render controller)', () => {
    const BACK = 'controller.render.painting_back';
    function rcs(frame: 'auto' | 'show' | 'hide', hasTransparency?: boolean) {
      const proj = createEmptyProject();
      const p = createPaintingFromImage('A', { pngBase64: '', naturalW: 32, naturalH: 32 });
      p.frame = frame;
      proj.paintings.push(p);
      const j = buildClientEntity(proj, p, hasTransparency);
      return j['minecraft:client_entity'].description.render_controllers;
    }
    it('auto + transparent drops the back controller', () => {
      expect(rcs('auto', true)).not.toContain(BACK);
    });
    it('auto + opaque keeps it', () => {
      expect(rcs('auto', false)).toContain(BACK);
    });
    it('auto with no texture info is treated as opaque', () => {
      expect(rcs('auto')).toContain(BACK);
    });
    it('show keeps it even when transparent', () => {
      expect(rcs('show', true)).toContain(BACK);
    });
    it('hide drops it even when opaque', () => {
      expect(rcs('hide', false)).not.toContain(BACK);
    });
  });
});
