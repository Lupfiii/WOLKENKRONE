// 3D-Höhepunkte des TV (three.js, per dynamischem Import nur bei Bedarf geladen).
// Modelle: ZatAmazer Voxel Treasure Pack, CHERIAT Dungeon Kit (siehe ASSET_MANIFEST.md), Meshopt-komprimiert.
// Hintergrund transparent: die 2D-Himmelsbühne bleibt sichtbar. Jede Szene unterstützt „settled“ (Endzustand ohne Animation).
import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';

export type SceneKind = 'reward' | 'final-unlock' | 'crown' | 'arena' | 'trophy' | 'vault';
export interface SceneOptions {
  kind: SceneKind;
  chest?: string;
  color?: string;
  keys?: string[];
  settled?: boolean;
  quality: 'cinema' | 'low';
}
export interface SceneHandle { dispose(): void }

const urls = import.meta.glob<string>('../models/*.glb', { eager: true, import: 'default', query: '?url' });
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const cache = new Map<string, Promise<GLTF>>();
function load(name: string): Promise<GLTF> {
  const url = urls[`../models/${name}.glb`];
  if (!url) return Promise.reject(new Error(`Modell fehlt: ${name}`));
  if (!cache.has(name)) cache.set(name, loader.loadAsync(url).catch(error => { cache.delete(name); throw error; }));
  return cache.get(name)!;
}
/** Lädt Modelle vorab (z. B. die Truhe der nächsten Insel während des Inselintros). */
export function preload(names: string[]) { for (const name of names) void load(name).catch(() => undefined); }

interface Ctx { scene: THREE.Scene; camera: THREE.PerspectiveCamera; renderer: THREE.WebGLRenderer; options: SceneOptions; team: THREE.Color; disposables: { dispose(): void }[] }
interface Director { update(dt: number, t: number): void }

const ease = (x: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, x)), 3);

function fit(object: THREE.Object3D, size: number) {
  const box = new THREE.Box3().setFromObject(object);
  const extent = box.getSize(new THREE.Vector3());
  const scale = size / Math.max(extent.x, extent.y, extent.z, 1e-6);
  object.scale.multiplyScalar(scale);
  const fitted = new THREE.Box3().setFromObject(object);
  const center = fitted.getCenter(new THREE.Vector3());
  object.position.x -= center.x; object.position.z -= center.z; object.position.y -= fitted.min.y;
  return fitted.getSize(new THREE.Vector3());
}

function instance(gltf: GLTF, skinned = false) {
  const root = skinned ? cloneSkinned(gltf.scene) : gltf.scene.clone(true);
  root.traverse(child => {
    const mesh = child as THREE.Mesh;
    if (mesh.isMesh) { mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = false; }
  });
  return root;
}

function plinth(ctx: Ctx, radius = 4.6) {
  const group = new THREE.Group();
  const stone = new THREE.MeshStandardMaterial({ color: 0x2a2430, roughness: 0.85, metalness: 0.1 });
  const top = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius * 1.06, 0.5, 72), stone);
  top.position.y = -0.25; top.receiveShadow = true;
  const gold = new THREE.MeshStandardMaterial({ color: 0xe6c98a, metalness: 1, roughness: 0.28, emissive: 0x3a2508, emissiveIntensity: 0.4 });
  const rim = new THREE.Mesh(new THREE.TorusGeometry(radius * 1.02, 0.07, 12, 120), gold);
  rim.rotation.x = Math.PI / 2; rim.position.y = 0.01;
  const glow = new THREE.Mesh(new THREE.RingGeometry(radius * 1.05, radius * 1.45, 96), new THREE.MeshBasicMaterial({ color: ctx.team, transparent: true, opacity: 0.18, blending: THREE.AdditiveBlending, depthWrite: false }));
  glow.rotation.x = -Math.PI / 2; glow.position.y = -0.2;
  group.add(top, rim, glow);
  ctx.scene.add(group);
  ctx.disposables.push(top.geometry, rim.geometry, glow.geometry, stone, gold, glow.material as THREE.Material);
  return group;
}

/** Instanzierter Münzregen mit einfacher Physik (Schwerkraft, Aufprall, Drehung). */
async function coinBurst(ctx: Ctx, count: number, origin: THREE.Vector3, { settled = false, rain = false, spread = 4 } = {}) {
  const gltf = await load('coin');
  let geometry: THREE.BufferGeometry | undefined; let material: THREE.Material | THREE.Material[] | undefined;
  gltf.scene.updateMatrixWorld(true);
  gltf.scene.traverse(child => {
    const mesh = child as THREE.Mesh;
    if (!mesh.isMesh || geometry) return;
    // Quantisierte Attribute (Meshopt/KHR_mesh_quantization) dequantisieren und die Knotentransformation einrechnen.
    geometry = new THREE.BufferGeometry();
    for (const [name, attribute] of Object.entries(mesh.geometry.attributes)) {
      const source = attribute as THREE.BufferAttribute;
      const values = new Float32Array(source.count * source.itemSize);
      for (let i = 0; i < source.count; i++) for (let k = 0; k < source.itemSize; k++) values[i * source.itemSize + k] = source.getComponent(i, k);
      geometry.setAttribute(name, new THREE.BufferAttribute(values, source.itemSize));
    }
    if (mesh.geometry.index) geometry.setIndex(mesh.geometry.index.clone());
    geometry.applyMatrix4(mesh.matrixWorld);
    material = mesh.material;
  });
  ctx.disposables.push({ dispose: () => geometry?.dispose() });
  if (!geometry || !material) return { update: () => undefined };
  const mesh = new THREE.InstancedMesh(geometry, material, count);
  mesh.castShadow = true; mesh.frustumCulled = false;
  const scale = 7;
  const items = Array.from({ length: count }, () => ({
    p: origin.clone().add(new THREE.Vector3((Math.random() - .5) * .6, Math.random() * .3, (Math.random() - .5) * .6)),
    v: new THREE.Vector3((Math.random() - .5) * spread, 6 + Math.random() * 5, (Math.random() - .5) * spread),
    r: new THREE.Euler(Math.random() * 6, Math.random() * 6, Math.random() * 6), w: new THREE.Vector3(Math.random() * 9, Math.random() * 9, Math.random() * 9),
    delay: rain ? Math.random() * 4 : Math.random() * .35, resting: false,
  }));
  if (rain) for (const item of items) { item.p.set((Math.random() - .5) * 12, 9 + Math.random() * 6, (Math.random() - .5) * 6); item.v.set(0, -Math.random() * 2, 0); }
  const matrix = new THREE.Matrix4(), quaternion = new THREE.Quaternion(), size = new THREE.Vector3(scale, scale, scale);
  if (settled) for (const item of items) {
    const angle = Math.random() * Math.PI * 2, radius = 1.5 + Math.random() * 2.6;
    item.p.set(Math.cos(angle) * radius, 0.03, Math.sin(angle) * radius); item.r.set(Math.PI / 2 * (Math.random() > .5 ? 1 : 0), Math.random() * 6, 0); item.resting = true;
  }
  ctx.scene.add(mesh);
  ctx.disposables.push({ dispose: () => mesh.dispose() });
  let elapsed = 0;
  return {
    update(dt: number) {
      elapsed += dt;
      items.forEach((item, index) => {
        if (!item.resting && elapsed > item.delay) {
          item.v.y -= 14 * dt;
          item.p.addScaledVector(item.v, dt);
          item.r.x += item.w.x * dt; item.r.y += item.w.y * dt; item.r.z += item.w.z * dt;
          if (item.p.y < 0.03) {
            if (rain) { item.p.set((Math.random() - .5) * 12, 9 + Math.random() * 4, (Math.random() - .5) * 6); item.v.set(0, -Math.random() * 2, 0); }
            else { item.p.y = 0.03; item.v.y *= -0.32; item.v.x *= 0.6; item.v.z *= 0.6; item.w.multiplyScalar(0.5); if (Math.abs(item.v.y) < 0.6) { item.resting = true; item.r.x = Math.PI / 2; } }
          }
        }
        const visible = item.resting || elapsed > item.delay;
        quaternion.setFromEuler(item.r);
        matrix.compose(item.p, quaternion, visible ? size : new THREE.Vector3(0, 0, 0));
        mesh.setMatrixAt(index, matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}

/** Aufsteigende Glut-/Goldfunken (Points, additiv). */
function sparks(ctx: Ctx, count: number, area: THREE.Vector3, origin = new THREE.Vector3(), color = 0xffc266, rise = 1.2) {
  const positions = new Float32Array(count * 3), speeds = new Float32Array(count);
  const reset = (i: number, initial: boolean) => {
    positions[i * 3] = origin.x + (Math.random() - .5) * area.x;
    positions[i * 3 + 1] = origin.y + (initial ? Math.random() * area.y : 0);
    positions[i * 3 + 2] = origin.z + (Math.random() - .5) * area.z;
    speeds[i] = (0.4 + Math.random()) * rise;
  };
  for (let i = 0; i < count; i++) reset(i, true);
  const geometry = new THREE.BufferGeometry(); geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const material = new THREE.PointsMaterial({ color, size: 0.09, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true });
  const points = new THREE.Points(geometry, material);
  ctx.scene.add(points);
  ctx.disposables.push(geometry, material);
  return {
    update(dt: number, t: number) {
      for (let i = 0; i < count; i++) {
        positions[i * 3 + 1] += speeds[i] * dt;
        positions[i * 3] += Math.sin(t * 1.3 + i) * dt * 0.15;
        if (positions[i * 3 + 1] > origin.y + area.y) reset(i, false);
      }
      geometry.attributes.position.needsUpdate = true;
    },
  };
}

function baseLights(ctx: Ctx, { key = 2.6, warm = 0xffe2b0, rim = 2.2 } = {}) {
  ctx.scene.add(new THREE.HemisphereLight(0xbfd6e6, 0x2a1d12, 0.8));
  const keyLight = new THREE.DirectionalLight(warm, key);
  keyLight.position.set(5, 9, 7); keyLight.castShadow = ctx.options.quality === 'cinema';
  keyLight.shadow.mapSize.set(1024, 1024); keyLight.shadow.camera.near = 1; keyLight.shadow.camera.far = 30;
  Object.assign(keyLight.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8 }); keyLight.shadow.bias = -0.0008;
  const rimLight = new THREE.DirectionalLight(ctx.team, rim);
  rimLight.position.set(-6, 4, -6);
  ctx.scene.add(keyLight, rimLight);
  return { keyLight, rimLight };
}

const builders: Record<SceneKind, (ctx: Ctx) => Promise<Director>> = {
  async reward(ctx) {
    const { settled } = ctx.options;
    baseLights(ctx);
    plinth(ctx);
    const gltf = await load(`chest-${ctx.options.chest ?? 'classic'}`);
    const chest = instance(gltf, true);
    fit(chest, 4.2);
    ctx.scene.add(chest);
    const glow = new THREE.PointLight(0xffc266, 0, 9, 1.6); glow.position.set(0, 2.2, 0.2); ctx.scene.add(glow);
    const mixer = new THREE.AnimationMixer(chest);
    const clip = gltf.animations.find(item => /open/i.test(item.name)) ?? gltf.animations[0];
    const action = clip ? mixer.clipAction(clip) : undefined;
    if (action) { action.setLoop(THREE.LoopOnce, 1); action.clampWhenFinished = true; }
    if (settled && action && clip) { action.play(); mixer.setTime(clip.duration); glow.intensity = 30; }
    const burst = await coinBurst(ctx, ctx.options.quality === 'cinema' ? 70 : 28, new THREE.Vector3(0, 2.2, 0), { settled });
    const pile = instance(await load('coin-pile')); fit(pile, 1.6); pile.position.set(2.9, 0, 1.2); pile.rotation.y = -0.6; ctx.scene.add(pile);
    const glitter = sparks(ctx, ctx.options.quality === 'cinema' ? 140 : 50, new THREE.Vector3(3, 4.5, 3), new THREE.Vector3(0, 1.4, 0), 0xffd889, 0.8);
    ctx.camera.position.set(0, 5.2, 15); ctx.camera.lookAt(0, 2.2, 0);
    let opened = settled;
    return {
      update(dt, t) {
        mixer.update(dt);
        if (!opened && t > 0.6 && action) { action.play(); opened = true; }
        if (!settled && t > 1.25) { glow.intensity = Math.min(30, glow.intensity + dt * 60); burst.update(dt); }
        else if (settled) burst.update(0);
        glitter.update(dt, t);
        const angle = Math.sin(t * 0.18) * 0.5;
        ctx.camera.position.set(Math.sin(angle) * 15, 5.2 - Math.min(t, 4) * 0.15, Math.cos(angle) * 15);
        ctx.camera.lookAt(0, 2.2, 0);
        glow.intensity *= 1 + Math.sin(t * 9) * 0.01;
      },
    };
  },

  async 'final-unlock'(ctx) {
    const { settled } = ctx.options;
    baseLights(ctx, { key: 2.2, rim: 3 });
    plinth(ctx, 5);
    const gltf = await load('chest-royal-key');
    const chest = instance(gltf, true);
    fit(chest, 4.4);
    ctx.scene.add(chest);
    const mixer = new THREE.AnimationMixer(chest);
    const clip = gltf.animations.find(item => /withkey/i.test(item.name)) ?? gltf.animations[0];
    const action = clip ? mixer.clipAction(clip) : undefined;
    if (action) { action.setLoop(THREE.LoopOnce, 1); action.clampWhenFinished = true; action.play(); if (settled && clip) mixer.setTime(clip.duration); }
    const ringMaterial = new THREE.MeshStandardMaterial({ color: 0xffe7a8, emissive: 0xffb347, emissiveIntensity: 1.6, metalness: 0.9, roughness: 0.3 });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(4.2, 0.09, 16, 160), ringMaterial);
    const ring2 = new THREE.Mesh(new THREE.TorusGeometry(3.7, 0.04, 12, 140), ringMaterial);
    ring.position.set(0, 3.2, -3.2); ring2.position.copy(ring.position);
    const portalMaterial = new THREE.MeshBasicMaterial({ color: 0xfff1cf, transparent: true, opacity: settled ? 0.35 : 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    const portal = new THREE.Mesh(new THREE.CircleGeometry(4.1, 96), portalMaterial); portal.position.copy(ring.position);
    ctx.scene.add(ring, ring2, portal);
    ctx.disposables.push(ring.geometry, ring2.geometry, ringMaterial, portal.geometry, portalMaterial);
    const beam = new THREE.PointLight(0xfff0c4, settled ? 40 : 0, 14, 1.5); beam.position.set(0, 2.5, 0); ctx.scene.add(beam);
    const glitter = sparks(ctx, ctx.options.quality === 'cinema' ? 220 : 70, new THREE.Vector3(9, 8, 4), new THREE.Vector3(0, 0, -2.5), 0xfff0c4, 0.7);
    ctx.camera.position.set(0, 4, 15); ctx.camera.lookAt(0, 2.4, 0);
    return {
      update(dt, t) {
        mixer.update(dt);
        ring.rotation.z += dt * 0.25; ring2.rotation.z -= dt * 0.4;
        const k = settled ? 1 : ease((t - 3.2) / 1.6);
        portalMaterial.opacity = 0.05 + k * 0.32 + Math.sin(t * 2.4) * 0.03;
        beam.intensity = k * 40;
        glitter.update(dt, t);
        const push = settled ? 1 : ease(t / 6);
        ctx.camera.position.set(Math.sin(t * 0.1) * 1.2, 4 - push * 0.6, 15 - push * 3);
        ctx.camera.lookAt(0, 2.4, 0);
      },
    };
  },

  async crown(ctx) {
    const { settled, quality } = ctx.options;
    baseLights(ctx, { key: 2, rim: 3.2 });
    const spot = new THREE.SpotLight(0xfff1cf, 220, 30, 0.35, 0.6, 1.3);
    spot.position.set(0, 14, 4); spot.target.position.set(0, 2, 0); spot.castShadow = quality === 'cinema';
    ctx.scene.add(spot, spot.target);
    plinth(ctx, 3.6);
    const cushionMaterial = new THREE.MeshStandardMaterial({ color: ctx.team, roughness: 0.95, metalness: 0 });
    const cushion = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 1.9, 0.7, 48), cushionMaterial);
    cushion.position.y = 0.35; cushion.castShadow = true; cushion.receiveShadow = true;
    const tassel = new THREE.Mesh(new THREE.TorusGeometry(1.75, 0.06, 8, 64), new THREE.MeshStandardMaterial({ color: 0xe6c98a, metalness: 1, roughness: 0.3 }));
    tassel.rotation.x = Math.PI / 2; tassel.position.y = 0.7;
    ctx.scene.add(cushion, tassel);
    ctx.disposables.push(cushion.geometry, cushionMaterial, tassel.geometry, tassel.material as THREE.Material);
    const crown = instance(await load('crown'));
    fit(crown, 2.6);
    const holder = new THREE.Group(); holder.add(crown); ctx.scene.add(holder);
    const crownLight = new THREE.PointLight(0xffd889, 25, 8, 1.6); crownLight.position.set(0, 2.6, 1.5); ctx.scene.add(crownLight);
    // Gebietsschlüssel des Siegerteams kreisen um die Krone.
    const keyGroup = new THREE.Group(); ctx.scene.add(keyGroup);
    const keys = ctx.options.keys ?? [];
    await Promise.all(keys.map(async (name, index) => {
      try {
        const key = instance(await load(`key-${name}`));
        fit(key, 1.1);
        const pivot = new THREE.Group(); pivot.add(key);
        const angle = (index / Math.max(1, keys.length)) * Math.PI * 2;
        pivot.position.set(Math.cos(angle) * 3.4, 1.4 + (index % 2) * 0.5, Math.sin(angle) * 3.4);
        pivot.rotation.y = -angle;
        keyGroup.add(pivot);
      } catch { /* Schlüssel optional */ }
    }));
    const rain = quality === 'cinema' ? await coinBurst(ctx, 60, new THREE.Vector3(0, 9, 0), { rain: true }) : undefined;
    const glitter = sparks(ctx, quality === 'cinema' ? 160 : 60, new THREE.Vector3(6, 6, 4), new THREE.Vector3(0, 0.6, 0), 0xffe7a8, 0.6);
    ctx.camera.position.set(0, 3.6, 10.5); ctx.camera.lookAt(0, 2, 0);
    return {
      update(dt, t) {
        const descent = settled ? 1 : ease((t - 0.2) / 2.4);
        holder.position.y = 0.72 + (1 - descent) * 3.8 + Math.sin(t * 1.6) * 0.06 * descent;
        holder.rotation.y = t * 0.5;
        keyGroup.rotation.y = -t * 0.25;
        crownLight.intensity = 10 + descent * 25;
        rain?.update(dt);
        glitter.update(dt, t);
        ctx.camera.position.set(Math.sin(t * 0.12) * 2, 3.6, 10.5 - Math.min(t, 6) * 0.25);
        ctx.camera.lookAt(0, 2, 0);
      },
    };
  },

  async arena(ctx) {
    ctx.scene.environmentIntensity = 0.12;
    ctx.renderer.toneMappingExposure = 0.92;
    ctx.scene.fog = new THREE.Fog(0x0e0a12, 12, 26);
    ctx.scene.add(new THREE.HemisphereLight(0x51627a, 0x120a06, 0.22));
    const moon = new THREE.DirectionalLight(0x8fb3c7, 0.45); moon.position.set(-4, 8, 6); ctx.scene.add(moon);
    const wall = instance(await load('dungeon-wall'));
    fit(wall, 5.2);
    const left = wall.clone(true), right = wall.clone(true);
    left.position.x -= 5.1; right.position.x += 5.1; left.position.z = right.position.z = -0.4;
    ctx.scene.add(wall, left, right);
    const brazierModel = await load('dungeon-brazier');
    const fires: THREE.PointLight[] = [];
    for (const x of [-3.4, 3.4]) {
      const brazier = instance(brazierModel); fit(brazier, 2.1); brazier.position.x += x; brazier.position.z = 2.2; ctx.scene.add(brazier);
      const fire = new THREE.PointLight(0xff8a2b, 26, 12, 1.3); fire.position.set(x, 2.4, 2.6); fire.castShadow = false;
      ctx.scene.add(fire); fires.push(fire);
    }
    const floorMaterial = new THREE.MeshStandardMaterial({ color: 0x1d1922, roughness: 0.95 });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(30, 14), floorMaterial); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true;
    ctx.scene.add(floor); ctx.disposables.push(floor.geometry, floorMaterial);
    const embersLeft = sparks(ctx, ctx.options.quality === 'cinema' ? 90 : 30, new THREE.Vector3(0.8, 4, 0.8), new THREE.Vector3(-3.4, 2.2, 2.4), 0xff9d4a, 1.4);
    const embersRight = sparks(ctx, ctx.options.quality === 'cinema' ? 90 : 30, new THREE.Vector3(0.8, 4, 0.8), new THREE.Vector3(3.4, 2.2, 2.4), 0xff9d4a, 1.4);
    ctx.camera.position.set(0, 2.6, 13); ctx.camera.lookAt(0, 2.2, 0);
    return {
      update(dt, t) {
        fires.forEach((fire, index) => { fire.intensity = 24 + Math.sin(t * 11 + index * 2) * 3 + Math.sin(t * 23 + index) * 2 + Math.random() * 1.5; });
        embersLeft.update(dt, t); embersRight.update(dt, t);
        const push = ctx.options.settled ? 1 : ease(t / 5);
        ctx.camera.position.set(Math.sin(t * 0.15) * 0.6, 2.6, 13 - push * 1.8);
        ctx.camera.lookAt(0, 2.2, 0);
      },
    };
  },

  async trophy(ctx) {
    baseLights(ctx, { rim: 3.4 });
    plinth(ctx, 2.6);
    const goblet = instance(await load('goblet'));
    fit(goblet, 3);
    const holder = new THREE.Group(); holder.add(goblet); ctx.scene.add(holder);
    const glow = new THREE.PointLight(ctx.team, 30, 9, 1.4); glow.position.set(0, 3.6, 1.6); ctx.scene.add(glow);
    const glitter = sparks(ctx, ctx.options.quality === 'cinema' ? 120 : 40, new THREE.Vector3(4, 5, 3), new THREE.Vector3(0, 0.5, 0), 0xffe7a8, 0.7);
    ctx.camera.position.set(0, 3.4, 9); ctx.camera.lookAt(0, 1.6, 0);
    return {
      update(dt, t) {
        const rise = ctx.options.settled ? 1 : ease(t / 1.4);
        holder.position.y = (1 - rise) * -3;
        holder.rotation.y = t * 0.6;
        glitter.update(dt, t);
      },
    };
  },

  async vault(ctx) {
    baseLights(ctx, { key: 2.4, rim: 2.6 });
    plinth(ctx, 6.5);
    const layout: [string, number, number, number, number][] = [
      ['treasure-cauldron', 2.4, 0, -1.6, 0.3], ['treasure-safe', 2.2, -3.4, -1.2, 0.5], ['coin-crate', 1.8, 3.4, -1.1, -0.4],
      ['gold-barrel', 1.8, 5, 0.4, -0.8], ['gold-sack', 1.7, -4.8, 0.6, 0.9], ['money-pouch', 1.1, -2, 1.8, 0.2],
      ['coin-pile', 1.8, 1.4, 1.6, 0], ['coins-scattered', 2.4, -0.6, 2.4, 0.4], ['gold-ingot', 0.9, 2.9, 2.3, 0.7],
    ];
    const rotating: THREE.Object3D[] = [];
    await Promise.all(layout.map(async ([name, size, x, z, rotation]) => {
      try {
        const prop = instance(await load(name)); fit(prop, size);
        const holder = new THREE.Group(); holder.add(prop); holder.position.set(x, 0, z); holder.rotation.y = rotation;
        ctx.scene.add(holder); rotating.push(holder);
      } catch { /* optional */ }
    }));
    const glitter = sparks(ctx, ctx.options.quality === 'cinema' ? 200 : 60, new THREE.Vector3(12, 5, 6), new THREE.Vector3(0, 0.3, 0), 0xffe7a8, 0.5);
    ctx.camera.position.set(0, 5, 14); ctx.camera.lookAt(0, 1.2, 0);
    return {
      update(dt, t) {
        glitter.update(dt, t);
        ctx.camera.position.set(Math.sin(t * 0.12) * 4, 5, 14 - Math.sin(t * 0.08) * 1.5);
        ctx.camera.lookAt(0, 1.2, 0);
      },
    };
  },
};

export function webglAvailable() {
  try {
    const canvas = document.createElement('canvas');
    return !!(canvas.getContext('webgl2') || canvas.getContext('webgl'));
  } catch { return false; }
}

export async function mountScene(canvas: HTMLCanvasElement, options: SceneOptions): Promise<SceneHandle> {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: options.quality === 'cinema', alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, options.quality === 'cinema' ? 1.75 : 1));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = options.quality === 'cinema';
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.setClearColor(0x000000, 0);
  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = environment;
  const camera = new THREE.PerspectiveCamera(32, 16 / 9, 0.1, 200);
  const ctx: Ctx = { scene, camera, renderer, options, team: new THREE.Color(options.color ?? '#e6c98a'), disposables: [] };
  const director = await builders[options.kind](ctx);
  const resize = () => {
    const parent = canvas.parentElement;
    const width = parent?.clientWidth || canvas.clientWidth || 1280, height = parent?.clientHeight || canvas.clientHeight || 720;
    renderer.setSize(width, height, false);
    camera.aspect = width / Math.max(1, height); camera.updateProjectionMatrix();
  };
  resize();
  const observer = new ResizeObserver(resize);
  if (canvas.parentElement) observer.observe(canvas.parentElement);
  const clock = new THREE.Clock();
  let frame = 0, elapsed = 0, running = true;
  // Dynamische Qualität: fällt die Bildrate dauerhaft unter ~30 fps, sinkt die Renderauflösung schrittweise (min. 0,6×).
  let budget = 0, frames = 0, ratio = renderer.getPixelRatio();
  const loop = () => {
    if (!running) return;
    const raw = clock.getDelta();
    const dt = Math.min(raw, 0.25);
    elapsed += dt;
    budget += raw; frames++;
    if (budget > 2) {
      const fps = frames / budget;
      if (fps < 30 && ratio > 0.6) { ratio = Math.max(0.6, ratio * 0.8); renderer.setPixelRatio(ratio); renderer.shadowMap.enabled = false; resize(); }
      budget = 0; frames = 0;
    }
    director.update(dt, elapsed);
    renderer.render(scene, camera);
    frame = requestAnimationFrame(loop);
  };
  if (options.settled) director.update(0, 0);
  loop();
  return {
    dispose() {
      running = false;
      cancelAnimationFrame(frame);
      observer.disconnect();
      for (const item of ctx.disposables) item.dispose();
      environment.dispose(); pmrem.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
