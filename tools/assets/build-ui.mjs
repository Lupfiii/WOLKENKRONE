// Erzeugt die Laufzeit-Sprites des Designsystems aus Cinder UI v2.0 (Ashbloom Games).
// Quelle: assets-src/CinderUI_v2.0 (lokal, nicht im Repository). Ziel: packages/ui/sprites.
// Es werden nur die tatsächlich verwendeten Sprites als WebP (2× = PNG_4K) übernommen.
import sharp from 'sharp';
import { mkdirSync, readFileSync, writeFileSync, existsSync, rmSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const pack = join(root, 'assets-src/CinderUI_v2.0');
const out = join(root, 'packages/ui/sprites');
if (!existsSync(pack)) throw new Error('Cinder UI fehlt unter ' + pack + ' (siehe tools/assets/README.md).');

const manifest = JSON.parse(readFileSync(join(pack, 'manifest.json'), 'utf8'));
const byName = new Map(manifest.sprites.map(sprite => [sprite.name, sprite]));

// Kuratierte Auswahl: jedes Sprite hat einen konkreten Verwendungszweck (siehe ASSET_MANIFEST.md).
const selection = {
  Buttons: [
    ...['normal', 'hover', 'pressed', 'focus', 'disabled'].flatMap(state => [
      `btn_ember_m_${state}`, `btn_ember_l_${state}`, `btn_iron_m_${state}`, `btn_iron_l_${state}`, `btn_ghost_m_${state}`,
      `btn_round_${state}`, `btn_square_${state}`,
    ]),
    'btn_close_normal', 'btn_close_hover', 'btn_close_pressed',
    'tab_active', 'tab_hover', 'tab_inactive',
  ],
  Panels: [
    'window', 'window_header', 'window_ember', 'window_frame_only', 'panel_gold', 'panel_plain', 'panel_inset', 'dialog',
    'tooltip', 'toast', 'titlebar', 'title_ribbon', 'list_row_normal', 'list_row_hover', 'list_row_selected',
    'divider_ornate', 'divider_double', 'divider_ember', 'divider_simple', 'corner_tl', 'corner_tr', 'corner_bl', 'corner_br',
  ],
  Bars: [
    'bar_l_back', 'bar_l_frame', 'bar_l_fill_ember', 'bar_l_fill_xp', 'bar_l_fill_mana', 'bar_l_fill_stamina', 'bar_l_fill_health', 'bar_l_fill_shield', 'bar_spark_l',
    'bar_s_back', 'bar_s_frame', 'bar_s_fill_ember', 'bar_s_fill_xp', 'bar_s_fill_mana',
    'boss_back', 'boss_fill', 'boss_fill_ghost', 'boss_frame',
    'orb_back', 'orb_fill_ember', 'orb_fill_mana', 'orb_glass', 'orb_frame',
    'pip_empty', 'pip_ember', 'pip_mana', 'pip_health', 'pip_stamina',
  ],
  Slots: [
    'slot_empty', 'slot_hover', 'slot_selected', 'slot_locked', 'slot_disabled', 'slot_large_empty', 'slot_select_overlay',
    'slot_rarity_common', 'slot_rarity_uncommon', 'slot_rarity_rare', 'slot_rarity_epic', 'slot_rarity_legendary', 'badge_count',
  ],
  Controls: [
    'checkbox_off', 'checkbox_on', 'toggle_off', 'toggle_on', 'slider_track', 'slider_fill', 'slider_handle_normal', 'slider_handle_hover',
    'input_normal', 'input_hover', 'input_focus', 'input_disabled', 'dropdown_normal', 'dropdown_hover', 'dropdown_open',
    'radio_off', 'radio_on',
  ],
  HUD: [
    'crest_ember', 'node_locked', 'node_available', 'node_unlocked', 'node_link_active', 'node_link_inactive',
    'portrait_round_back', 'portrait_round_frame', 'currency_plate', 'prompt_plate', 'badge_level', 'badge_notify',
    'marker_waypoint', 'marker_quest_available', 'marker_ping', 'star_full', 'star_empty', 'spinner', 'compass_bar',
  ],
  FX: [
    'vignette_dark', 'fx_ember_round', 'fx_ember_shard', 'fx_ember_streak', 'fx_glow_ember', 'fx_glow_white',
    'tex_plate_tile', 'tex_grain_overlay_tile',
  ],
};

rmSync(out, { recursive: true, force: true });
mkdirSync(join(out, 'icons'), { recursive: true });
const meta = {};
let bytes = 0;
for (const [folder, names] of Object.entries(selection)) {
  for (const name of names) {
    const info = byName.get(name);
    if (!info) throw new Error('Unbekanntes Sprite ' + name);
    // Vollflächige Effekte und Kacheln genügen in 1× (weiche Verläufe, Rauschen); alles andere in 2×.
    const single = folder === 'FX';
    const source = join(pack, single ? 'PNG_1080p' : 'PNG_4K', folder, name + '.png');
    const lossless = /^fx_ember_/.test(name);
    const quality = single ? { quality: 80, alphaQuality: 90, effort: 6 } : { quality: 88, alphaQuality: 95, effort: 6, smartSubsample: true };
    const buffer = await sharp(source).webp(lossless ? { lossless: true, effort: 6 } : quality).toBuffer();
    writeFileSync(join(out, name + '.webp'), buffer);
    bytes += buffer.length;
    meta[name] = {
      w: info.width, h: info.height, scale: single ? 1 : 2,
      ...(info.slice_px ? { slice: [info.slice_px.top, info.slice_px.right, info.slice_px.bottom, info.slice_px.left] } : {}),
      note: info.note,
    };
  }
}

// Icon-Atlanten: 72 Glyphen je Stil, 12 × 6 Zellen à 128 px (2×).
const icons = manifest.sprites.filter(sprite => sprite.category === 'Icons_Gold').map(sprite => sprite.name.replace(/^icon_/, '').replace(/_gold$/, ''));
icons.sort();
const columns = 12, cell = 128, rows = Math.ceil(icons.length / columns);
for (const style of ['gold', 'white']) {
  const folder = { gold: 'Icons_Gold', white: 'Icons_White', ember: 'Icons_Ember' }[style];
  const composites = icons.map((icon, index) => ({
    input: join(pack, 'PNG_4K', folder, style === 'white' ? `icon_${icon}.png` : `icon_${icon}_${style}.png`),
    left: (index % columns) * cell, top: Math.floor(index / columns) * cell,
  }));
  const buffer = await sharp({ create: { width: columns * cell, height: rows * cell, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite(composites).webp({ quality: 86, alphaQuality: 100, effort: 6 }).toBuffer();
  writeFileSync(join(out, 'icons', `icons-${style}.webp`), buffer);
  bytes += buffer.length;
}

const banner = '// Automatisch erzeugt von tools/assets/build-ui.mjs — nicht von Hand bearbeiten.\n';
writeFileSync(join(out, 'sprites.ts'), banner +
  `export const spriteMeta = ${JSON.stringify(meta, null, 1)} as const;\n` +
  `export type SpriteName = keyof typeof spriteMeta;\n` +
  `export const iconNames = ${JSON.stringify(icons)} as const;\n` +
  `export type IconName = typeof iconNames[number];\n` +
  `export const iconAtlas = { columns: ${columns}, rows: ${rows}, cell: ${cell / 2} } as const;\n`);
console.log(`UI: ${Object.keys(meta).length} Sprites + 2 Icon-Atlanten (${icons.length} Glyphen), ${(bytes / 1024).toFixed(0)} KiB`);
