// Optimiert die 3D-Modelle für den Browser (TV-Szenen, lazy geladen).
// Quellen (lokal, nicht im Repository): assets-src/ZatAmazer_Voxel_Treasure_Pack_32, assets-src/Ancient_Dungeon_Kit_FREE.
// Ziel: packages/graphics/models/*.glb — Meshopt-komprimiert (EXT_meshopt_compression), quantisiert, Texturen WebP ≤ 1024 px.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, weld, simplify, quantize, meshopt, resample, textureCompress, flatten, join as joinMeshes } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
import { mkdirSync, statSync, writeFileSync, existsSync, rmSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const voxel = join(root, 'assets-src/ZatAmazer_Voxel_Treasure_Pack_32/GLB');
const dungeon = join(root, 'assets-src/Ancient_Dungeon_Kit_FREE/GLB');
const out = join(root, 'packages/graphics/models');
for (const dir of [voxel, dungeon]) if (!existsSync(dir)) throw new Error('Quelle fehlt: ' + dir + ' (siehe tools/assets/README.md).');

await MeshoptEncoder.ready;
await MeshoptSimplifier.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });

// [Zielname, Quelle, Vereinfachungsfehler (0 = keine Vereinfachung)]
const chests = ['Classic', 'Royal', 'Pirate', 'Crystal', 'Ancient', 'Void', 'Jungle', 'Ice', 'Lava', 'Magic'];
const jobs = [
  ...chests.map(name => [`chest-${name.toLowerCase()}`, join(voxel, 'Chests/NoKey', `${name}_Chest_NoKey.glb`), 0.0004]),
  ['chest-royal-key', join(voxel, 'Chests/WithKey', 'Royal_Chest_WithKey.glb'), 0.0004],
  ...chests.map(name => [`key-${name.toLowerCase()}`, join(voxel, 'Keys', `${name}_Key.glb`), 0.0005]),
  ['coin', join(voxel, 'Treasure_Props/TR_01_GoldCoin_Static.glb'), 0],
  ['coin-spin', join(voxel, 'Treasure_Props/TR_01_GoldCoin_Spin.glb'), 0],
  ['coin-pile', join(voxel, 'Treasure_Props/TR_02_CoinPile.glb'), 0.0008],
  ['coins-scattered', join(voxel, 'Treasure_Props/TR_03_ScatteredCoins.glb'), 0.0008],
  ['money-pouch', join(voxel, 'Treasure_Props/TR_04_MoneyPouch.glb'), 0.001],
  ['gold-sack', join(voxel, 'Treasure_Props/TR_05_SpilledGoldSack.glb'), 0.0015],
  ['treasure-safe', join(voxel, 'Treasure_Props/TR_06_TreasureSafe.glb'), 0.0015],
  ['gold-barrel', join(voxel, 'Treasure_Props/TR_07_GoldBarrel.glb'), 0.0015],
  ['coin-crate', join(voxel, 'Treasure_Props/TR_08_CoinCrate.glb'), 0.0015],
  ['gold-ingot', join(voxel, 'Treasure_Props/TR_09_GoldIngot.glb'), 0],
  ['treasure-cauldron', join(voxel, 'Treasure_Props/TR_10_TreasureCauldron.glb'), 0.0015],
  ['crown', join(voxel, 'Treasure_Props/TR_11_GoldenCrown.glb'), 0.0004],
  ['goblet', join(voxel, 'Treasure_Props/TR_12_GoldenGoblet.glb'), 0.0004],
  ['dungeon-wall', join(dungeon, '01-02_Wall0.glb'), 0],
  ['dungeon-brazier', join(dungeon, '05-01_Brazier.glb'), 0],
];

// Voxel-Modelle: Normalen entfernen (three.js schaltet dann Flat-Shading ein), ungenutzte UVs löschen,
// Positionen einrasten → angrenzende Würfel teilen sich Ecken, coplanare Flächen lassen sich zusammenfassen.
function voxelPrep() {
  return document => {
    for (const mesh of document.getRoot().listMeshes()) for (const primitive of mesh.listPrimitives()) {
      primitive.setAttribute('NORMAL', null).setAttribute('TANGENT', null);
      const material = primitive.getMaterial();
      const textured = material && (material.getBaseColorTexture() || material.getEmissiveTexture() || material.getMetallicRoughnessTexture() || material.getNormalTexture());
      if (!textured) for (const semantic of primitive.listSemantics()) if (semantic.startsWith('TEXCOORD_')) primitive.setAttribute(semantic, null);
      const position = primitive.getAttribute('POSITION');
      const array = position.getArray();
      for (let i = 0; i < array.length; i++) array[i] = Math.round(array[i] * 1e5) / 1e5;
      position.setArray(array);
    }
  };
}

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
const report = [];
for (const [name, source, error] of jobs) {
  const document = await io.read(source);
  const animated = document.getRoot().listAnimations().length > 0;
  const skinned = document.getRoot().listSkins().length > 0;
  const isVoxel = source.startsWith(voxel);
  const steps = [dedup(), prune()];
  if (isVoxel) steps.push(voxelPrep());
  // Statische Modelle dürfen flach zusammengeführt werden; animierte/geriggte behalten ihre Hierarchie.
  if (!animated && !skinned) steps.push(flatten(), joinMeshes());
  steps.push(weld());
  if (error > 0) steps.push(simplify({ simplifier: MeshoptSimplifier, ratio: 0, error, lockBorder: skinned }));
  if (animated) steps.push(resample());
  steps.push(textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [1024, 1024], quality: 84 }));
  steps.push(prune(), quantize({ quantizePosition: 14, quantizeNormal: 10 }), meshopt({ encoder: MeshoptEncoder, level: 'high' }));
  await document.transform(...steps);
  const target = join(out, name + '.glb');
  await io.write(target, document);
  let triangles = 0;
  for (const mesh of document.getRoot().listMeshes()) for (const primitive of mesh.listPrimitives()) {
    const indices = primitive.getIndices();
    triangles += (indices ? indices.getCount() : primitive.getAttribute('POSITION').getCount()) / 3;
  }
  report.push({ name, before: statSync(source).size, after: statSync(target).size, triangles, animations: document.getRoot().listAnimations().map(a => a.getName()) });
}
let total = 0;
for (const item of report) {
  total += item.after;
  console.log(`${item.name.padEnd(20)} ${(item.before / 1024).toFixed(0).padStart(6)} KiB → ${(item.after / 1024).toFixed(0).padStart(5)} KiB  ${String(Math.round(item.triangles)).padStart(6)} Dreiecke  ${item.animations.join(',')}`);
}
console.log(`Gesamt: ${(total / 1024 / 1024).toFixed(2)} MiB in ${report.length} Modellen`);
writeFileSync(join(out, 'report.json'), JSON.stringify(report.map(({ name, after, triangles, animations }) => ({ name, bytes: after, triangles: Math.round(triangles), animations })), null, 1));
