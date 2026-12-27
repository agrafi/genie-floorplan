const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const A = require('node:assert/strict');

const root = path.resolve(__dirname, '..');
const readSrc = name => fs.readFileSync(path.join(root, 'src', name), 'utf8');
const TINY_PNG = JSON.parse(
  fs.readFileSync(path.join(root, 'dist/genie-floorplan-demo.js'), 'utf8').split('\n')[0].slice(14, -1),
).assets['floor-main'];

// 1. Test scene.js (parseScene + geniePaintMask + GENIE_PLACE_DOMAINS) and display.js (genieDisplayPrefs)
const ctx1 = {
  document: {
    createElement: () => ({ className: '', dataset: {}, style: { setProperty() {}, removeProperty() {} }, append() {} }),
  },
};
const mod1 = vm.runInNewContext(readSrc('scene.js') + '\n' + readSrc('display.js') + '\n({parseScene, geniePaintMask, genieDisplayPrefs, GENIE_PLACE_DOMAINS})', ctx1);

const baseAssets = { 'floor-main': TINY_PNG, 'floor-night': TINY_PNG, 'mask-lounge': TINY_PNG };
const baseScene = {
  version: 1,
  floors: [{
    id: 'main',
    label: 'Main',
    short: 'M',
    image: 'floor-main',
    nightImage: 'floor-night',
    rooms: [{ id: 'lounge', name: 'Lounge', x: 50, y: 50, maskAsset: 'mask-lounge' }],
    placements: [
      { id: 'ac', name: 'AC', x: 20, y: 20, effect: [20, 20], kind: 'device', icon: 'climate', category: 'climate' },
      { id: 'gate', name: 'Gate', x: 30, y: 30, effect: [30, 30], kind: 'device', icon: 'shade', category: 'utilities' },
      { id: 'lamp', name: 'Lamp', x: 40, y: 40, effect: [40, 40], kind: 'light', icon: 'light' },
    ],
    zones: [
      { id: 'z-living', name: 'סלון', nameEn: 'Living', x: 10, y: 10, width: 50, height: 50 },
    ],
  }],
};

const parsed = mod1.parseScene(baseScene, baseAssets);
A.equal(parsed.floors[0].src, TINY_PNG);
A.equal(parsed.floors[0].nightSrc, TINY_PNG);
A.equal(parsed.floors[0].placements[0].category, 'climate');
A.equal(parsed.floors[0].placements[1].category, 'utilities');
A.equal(parsed.floors[0].placements[2].category, undefined);
A.equal(parsed.floors[0].zones.length, 1);
A.equal(parsed.floors[0].zones[0].id, 'z-living');
A.equal(parsed.floors[0].zones[0].nameEn, 'Living');
A(mod1.GENIE_PLACE_DOMAINS.includes('cover'));

// Without nightImage / zones -> defaults cleanly
const noNightScene = structuredClone(baseScene);
delete noNightScene.floors[0].nightImage;
delete noNightScene.floors[0].zones;
const parsedNoNight = mod1.parseScene(noNightScene, { 'floor-main': TINY_PNG, 'mask-lounge': TINY_PNG });
A.equal(parsedNoNight.floors[0].nightSrc, null);
A.equal(parsedNoNight.floors[0].zones.length, 0);

// Invalid nightImage, placement category, and floor zones fail closed
A.throws(() => mod1.parseScene({ ...baseScene, floors: [{ ...baseScene.floors[0], nightImage: 'missing' }] }, baseAssets));
A.throws(() => mod1.parseScene({ ...baseScene, floors: [{ ...baseScene.floors[0], nightImage: '' }] }, baseAssets));
A.throws(() => mod1.parseScene({
  ...baseScene,
  floors: [{ ...baseScene.floors[0], placements: [{ ...baseScene.floors[0].placements[0], category: 'invalid' }] }],
}, baseAssets));
A.throws(() => mod1.parseScene({
  ...baseScene,
  floors: [{ ...baseScene.floors[0], zones: [{ id: 'small', name: 'Small', x: 0, y: 0, width: 9, height: 20 }] }],
}, baseAssets));
A.throws(() => mod1.parseScene({
  ...baseScene,
  floors: [{ ...baseScene.floors[0], zones: [{ id: 'oob', name: 'OOB', x: 60, y: 0, width: 45, height: 20 }] }],
}, baseAssets));
A.throws(() => mod1.parseScene({
  ...baseScene,
  floors: [{ ...baseScene.floors[0], zones: Array.from({ length: 9 }, (_, i) => ({ id: `z-${i}`, name: `Z${i}`, x: 0, y: 0, width: 20, height: 20 })) }],
}, baseAssets));

// genieDisplayPrefs ambient validation
A.equal(mod1.genieDisplayPrefs().ambient, 'auto');
A.equal(mod1.genieDisplayPrefs({ ambient: 'day' }).ambient, 'day');
A.equal(mod1.genieDisplayPrefs({ ambient: 'night' }).ambient, 'night');
A.equal(mod1.genieDisplayPrefs({ ambient: 'bogus' }).ambient, 'auto');

// geniePaintMask --gc-level calculation
const props = new Map();
const maskNode = {
  dataset: {},
  style: { setProperty: (k, v) => props.set(k, v), removeProperty: k => props.delete(k) },
};
mod1.geniePaintMask(maskNode, 'on', null, 100);
A.equal(props.get('--gc-level'), '1.000');
mod1.geniePaintMask(maskNode, 'on', null, 0);
A.equal(props.get('--gc-level'), '0.450');
mod1.geniePaintMask(maskNode, 'on', [255, 100, 50], 50);
A.equal(props.get('--gc-level'), '0.725');
A.equal(props.get('--gc-tint'), 'rgb(255 100 50)');
mod1.geniePaintMask(maskNode, 'on', null, null);
A.equal(props.has('--gc-level'), false);
mod1.geniePaintMask(maskNode, 'off', null, 80);
A.equal(props.has('--gc-level'), false);

// 2. Test ha-card.js: sun.sun isNight, multi-entity light groups (_lights, _sync, _act), cover placement
class Element {
  constructor() { this.isConnected = true; this.events = []; }
  attachShadow() { this.shadowRoot = { replaceChildren() {}, querySelector() { return null; }, getElementById() { return null; } }; }
  dispatchEvent(ev) { this.events.push(ev); }
}
const ctx2 = {
  HTMLElement: Element,
  CustomEvent: class CustomEvent { constructor(type, init) { this.type = type; this.detail = init?.detail; } },
  customElements: { get: () => true },
  GENIE_PLACE_ICONS: ['light', 'shade', 'curtain', 'fan', 'switch', 'heat', 'water', 'gate', 'climate', 'media', 'sensor', 'lock', 'camera', 'vacuum', 'scene', 'device'],
  GENIE_PLACE_DOMAINS: ['light', 'switch', 'fan', 'cover', 'climate', 'media_player', 'vacuum', 'lock', 'camera', 'sensor', 'binary_sensor', 'scene'],
  GENIE_SHADES: [['warm', '#ffbf65'], ['pink', '#f487bb']],
  genieKind: (k, d) => k !== 'auto' ? k : d,
  setTimeout, clearTimeout, setInterval: () => 1, clearInterval: () => {},
  AbortController, window: new EventTarget(), document: Object.assign(new EventTarget(), { hidden: false }),
  navigator: { onLine: true }, localStorage: { getItem: () => null, setItem() {} },
  genieDisplayKey: () => 'genie.display.v1.test', genieDisplayPrefs: () => ({ wall: false }),
  URL,
};
const GenieFloorplan = vm.runInNewContext(readSrc('ha-card.js') + ';GenieFloorplan', ctx2);

(async () => {
  const card = new GenieFloorplan();
  const updates = [];
  const calls = [];
  card._scene = {
    floors: [{
      id: 'main',
      rooms: [
        { id: 'lounge', name: 'Lounge', x: 30, y: 30 },
        { id: 'kitchen', name: 'Kitchen', x: 70, y: 30 },
      ],
      shutters: [],
      placements: [{ id: 'gate', name: 'Gate', x: 50, y: 70, kind: 'device', icon: 'shade', category: 'utilities' }],
    }],
    coverFloor: null,
  };
  card._bindings = {
    lights: {
      lounge: ['light.a', 'light.b', 'switch.c', 'light.a', 'climate.ignored'],
      kitchen: 'light.single',
    },
    placements: { gate: 'cover.parking_gate' },
  };
  card._dashboard = { update: payload => updates.push(payload), closeFullscreen: async () => {} };
  card._synthetic = true;
  card._hass = {
    connected: true,
    language: 'en',
    states: {
      'sun.sun': { state: 'below_horizon', attributes: {} },
      'light.a': { state: 'on', attributes: { brightness: 204, supported_color_modes: ['rgb'], rgb_color: [255, 191, 101] } },
      'light.b': { state: 'on', attributes: { brightness: 102, supported_color_modes: ['brightness'] } },
      'switch.c': { state: 'off', attributes: {} },
      'light.single': { state: 'on', attributes: { brightness: 128, supported_color_modes: ['brightness'] } },
      'cover.parking_gate': { state: 'open', attributes: { friendly_name: 'Parking Gate' } },
    },
    callService: async (...args) => calls.push(args),
  };

  // Deduplication and filtering in _lights
  A.deepEqual([...card._lights({ id: 'lounge' })], ['light.a', 'light.b', 'switch.c']);
  A.deepEqual([...card._lights({ id: 'kitchen' })], ['light.single']);

  // _sync aggregates multi-light room and passes isNight
  card._sync();
  const snap1 = updates.at(-1);
  A.equal(snap1.isNight, true);
  A.equal(snap1.rooms.lounge.key, 'light.a,light.b,switch.c');
  A.equal(snap1.rooms.lounge.configured, true);
  A.equal(snap1.rooms.lounge.available, true);
  A.equal(snap1.rooms.lounge.on, true);
  A.equal(snap1.rooms.lounge.dimmer, true);
  A.equal(snap1.rooms.lounge.rgb, true);
  A.equal(snap1.rooms.lounge.level, 60); // avg(80, 40)
  A.equal(snap1.placements.gate.domain, 'cover');
  A.equal(snap1.placements.gate.on, true);

  // sun above_horizon -> isNight false
  card._hass.states['sun.sun'].state = 'above_horizon';
  card._sync();
  A.equal(updates.at(-1).isNight, false);

  const norm = x => JSON.parse(JSON.stringify(x));
  // Single-entity toggle uses domain.toggle (backward compatible)
  await card._act({ id: 'kitchen' }, 'toggle');
  A.deepEqual(norm(calls.at(-1)), ['light', 'toggle', { entity_id: 'light.single' }]);

  // Multi-entity toggle with mixed ON/OFF turns OFF only ON members grouped by domain
  calls.length = 0;
  card._hass.states['switch.c'].state = 'on';
  card._hass.states['light.b'].state = 'off';
  await card._act({ id: 'lounge' }, 'toggle');
  A.deepEqual(norm(calls), [
    ['light', 'turn_off', { entity_id: 'light.a' }],
    ['switch', 'turn_off', { entity_id: 'switch.c' }],
  ]);

  // Multi-entity toggle when ALL live members are OFF turns ON all live members grouped by domain
  calls.length = 0;
  card._hass.states['light.a'].state = 'off';
  card._hass.states['light.b'].state = 'off';
  card._hass.states['switch.c'].state = 'off';
  await card._act({ id: 'lounge' }, 'toggle');
  A.deepEqual(norm(calls), [
    ['light', 'turn_on', { entity_id: ['light.a', 'light.b'] }],
    ['switch', 'turn_on', { entity_id: 'switch.c' }],
  ]);

  // Multi-entity brightness targets all dimmable light.* members (not switches)
  calls.length = 0;
  await card._act({ id: 'lounge' }, 'brightness', 75);
  A.deepEqual(norm(calls), [['light', 'turn_on', { entity_id: ['light.a', 'light.b'], brightness_pct: 75 }]]);

  // Multi-entity color targets only RGB-supporting light.* members
  calls.length = 0;
  await card._act({ id: 'lounge' }, 'color', 1);
  A.deepEqual(norm(calls), [['light', 'turn_on', { entity_id: 'light.a', rgb_color: [244, 135, 187] }]]);

  // Partially-available multi-light: unavailable light.* does NOT expose dimmer/rgb when only switch is live
  card._hass.states['light.a'].state = 'unavailable';
  card._hass.states['light.b'].state = 'unavailable';
  card._hass.states['switch.c'].state = 'on';
  card._sync();
  A.equal(updates.at(-1).rooms.lounge.available, true);
  A.equal(updates.at(-1).rooms.lounge.on, true);
  A.equal(updates.at(-1).rooms.lounge.dimmer, false);
  A.equal(updates.at(-1).rooms.lounge.rgb, false);
  A.equal(updates.at(-1).rooms.lounge.actualRgb, null);

  // _sync fast-path skips irrelevant entity updates when _watchedIds is active
  card._watchedIds = card._collectWatched(card._bindings);
  card._lastStates = new Map();
  card._lastOnline = null;
  card._lastLang = null;
  card._sync();
  const countAfterInit = updates.length;
  card._hass = { ...card._hass, states: { ...card._hass.states, 'sensor.unrelated_power': { state: '999', attributes: {} } } };
  card._sync();
  A.equal(updates.length, countAfterInit); // skipped!
  card._hass = { ...card._hass, states: { ...card._hass.states, 'light.single': { state: 'off', attributes: {} } } };
  card._sync();
  A.equal(updates.length, countAfterInit + 1); // watched change triggers sync!
  card._sync(true);
  A.equal(updates.length, countAfterInit + 2); // force=true always syncs!

  // Audio grouping metadata + allowlisted join/unjoin service calls
  card._bindings.placements.sp1 = 'media_player.salon_sp';
  card._bindings.placements.sp2 = 'media_player.balcony_sp';
  card._bindings.placements.tv = 'media_player.plain_tv';
  card._hass.states['media_player.salon_sp'] = { state: 'playing', attributes: { supported_features: 524288 | 16384, group_members: ['media_player.salon_sp', 'media_player.balcony_sp'] } };
  card._hass.states['media_player.balcony_sp'] = { state: 'playing', attributes: { supported_features: 524288 | 16384, group_members: ['media_player.salon_sp', 'media_player.balcony_sp'] } };
  card._hass.states['media_player.plain_tv'] = { state: 'playing', attributes: { supported_features: 16384 } };
  const meta1 = card._audioGroupMeta('media_player.salon_sp', card._hass.states['media_player.salon_sp']);
  A.equal(meta1.canGroup, true);
  A.deepEqual([...meta1.groupMembers], ['media_player.salon_sp', 'media_player.balcony_sp']);
  A.equal(meta1.groupLeader, 'media_player.salon_sp');
  A.equal(card._audioGroupMeta('media_player.plain_tv', card._hass.states['media_player.plain_tv']).canGroup, false);
  calls.length = 0;
  await card._joinAudio('media_player.salon_sp', 'media_player.balcony_sp');
  A.deepEqual(norm(calls.at(-1)), ['media_player', 'join', { entity_id: 'media_player.salon_sp', group_members: ['media_player.balcony_sp'] }]);
  await card._unjoinAudio('media_player.balcony_sp');
  A.deepEqual(norm(calls.at(-1)), ['media_player', 'unjoin', { entity_id: 'media_player.balcony_sp' }]);
  // Allowlist & capability enforcement: unplaced entity or non-groupable TV rejected
  const beforeBad = calls.length;
  await card._joinAudio('media_player.salon_sp', 'media_player.not_in_package');
  await card._joinAudio('media_player.salon_sp', 'media_player.plain_tv');
  await card._unjoinAudio('media_player.not_in_package');
  A.equal(calls.length, beforeBad);

  // Placed cover opens more-info safely
  card._actPlacement({ id: 'gate' });
  for (let i = 0; i < 4; i++) await Promise.resolve();
  A.equal(card.events.at(-1).type, 'hass-more-info');
  A.equal(card.events.at(-1).detail.entityId, 'cover.parking_gate');

  console.log('Feature unit tests passed: nightImage, ambient prefs, --gc-level, multi-light groups, sun.sun, placement categories & cover');
})().catch(e => { console.error(e); process.exit(1); });
