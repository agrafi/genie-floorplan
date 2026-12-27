const { chromium } = require('playwright-core');
const A = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const repo = path.resolve(__dirname, '..');
const baseFixture = JSON.parse(
  fs.readFileSync(path.join(repo, 'dist/genie-floorplan-demo.js'), 'utf8').split('\n')[0].slice(14, -1),
);

(async () => {
  const b = await chromium.launch({
    executablePath: process.env.CHROMIUM_BIN || '/usr/bin/google-chrome-stable',
    args: ['--no-sandbox', '--disable-background-networking'],
  });
  try {
    const p = await b.newPage({ viewport: { width: 1280, height: 860 }, offline: true, reducedMotion: 'reduce' });
    p.setDefaultTimeout(5000);
    const errors = [];
    p.on('pageerror', e => errors.push(e.message));

    // Create a distinct dark night floor image in-browser for floor 0; keep floor 1 without nightImage.
    await p.setContent('<style>body{margin:0;background:#131517;padding:12px}</style><genie-floorplan></genie-floorplan>');
    await p.addScriptTag({ path: path.join(repo, 'dist/genie-floorplan.js') });

    await p.evaluate(base => {
      const c = document.createElement('canvas');
      c.width = 480; c.height = 320;
      const g = c.getContext('2d');
      g.fillStyle = '#0a0e18'; g.fillRect(0, 0, 480, 320);
      const nightDataUrl = c.toDataURL('image/png');

      const fixture = structuredClone(base);
      fixture.scene.floors[0].nightImage = 'floor-main-night';
      fixture.assets['floor-main-night'] = nightDataUrl;
      fixture.scene.floors[0].nowPlaying = [50, 18];
      fixture.scene.floors[0].placements = [
        { id: 'lamp-1', name: 'Floor Lamp', x: 20, y: 80, effect: [20, 80], kind: 'light', icon: 'light' },
        { id: 'ac-1', name: 'Salon AC', x: 40, y: 80, effect: [40, 80], kind: 'device', icon: 'climate', category: 'climate' },
        { id: 'tv-1', name: 'Salon Audio', x: 60, y: 80, effect: [60, 80], kind: 'device', icon: 'media', category: 'media' },
        { id: 'gate-1', name: 'Parking Gate', x: 80, y: 80, effect: [80, 80], kind: 'device', icon: 'shade', category: 'utilities' },
        { id: 'sp-kitchen', name: 'Kitchen Audio', x: 25, y: 55, effect: [25, 55], kind: 'device', icon: 'media', category: 'media' },
        { id: 'sp-balcony', name: 'Balcony Audio', x: 75, y: 55, effect: [75, 55], kind: 'device', icon: 'media', category: 'media' },
      ];
      fixture.scene.floors[0].shutters = [
        { id: 'sh-curtain', name: 'וילון סלון', x: 30, y: 20, width: 14, height: 4, icon: 'curtain' },
        { id: 'sh-blind', name: 'תריס מטבח', x: 60, y: 20, width: 14, height: 4, icon: 'shade' },
      ];
      fixture.scene.floors[0].zones = [
        { id: 'z-salon', name: 'סלון', nameEn: 'Salon', x: 10, y: 15, width: 45, height: 45 },
        { id: 'z-garden', name: 'גינה', nameEn: 'Garden', x: 50, y: 50, width: 50, height: 50 },
      ];
      const bindings = {
        lights: {
          lounge: ['light.lounge_a', 'light.lounge_b', 'switch.lounge_c'],
          kitchen: 'switch.kitchen',
          dining: 'light.dining',
        },
        shutters: {
          'sh-curtain': 'cover.salon_curtain',
          'sh-blind': 'cover.kitchen_blind',
        },
        placements: {
          'lamp-1': 'light.lamp_1',
          'ac-1': 'climate.salon_ac',
          'tv-1': 'media_player.salon_tv',
          'gate-1': 'cover.parking_gate',
          'sp-kitchen': 'media_player.kitchen_audio',
          'sp-balcony': 'media_player.balcony_audio',
        },
      };
      const states = {
        'sun.sun': { state: 'above_horizon', attributes: {} },
        'light.lounge_a': { state: 'on', attributes: { brightness: 204, supported_color_modes: ['brightness'] } },
        'light.lounge_b': { state: 'on', attributes: { brightness: 102, supported_color_modes: ['brightness'] } },
        'switch.lounge_c': { state: 'off', attributes: {} },
        'switch.kitchen': { state: 'off', attributes: {} },
        'light.dining': { state: 'on', attributes: { brightness: 255, supported_color_modes: ['rgb'], rgb_color: [60, 120, 240] } },
        'cover.salon_curtain': { state: 'open', attributes: { current_position: 60, supported_features: 15 } },
        'cover.kitchen_blind': { state: 'open', attributes: { current_position: 40, supported_features: 15 } },
        'light.lamp_1': { state: 'on', attributes: { friendly_name: 'Floor Lamp' } },
        'climate.salon_ac': { state: 'cool', attributes: { friendly_name: 'Salon AC' } },
        'media_player.salon_tv': { state: 'playing', attributes: { friendly_name: 'Salon Audio', media_title: 'Track A', supported_features: 524288 | 16433, group_members: ['media_player.salon_tv', 'media_player.kitchen_audio'] } },
        'media_player.kitchen_audio': { state: 'playing', attributes: { friendly_name: 'Kitchen Audio', media_title: 'Track A', supported_features: 524288 | 16433, group_members: ['media_player.salon_tv', 'media_player.kitchen_audio'] } },
        'media_player.balcony_audio': { state: 'idle', attributes: { friendly_name: 'Balcony Audio', supported_features: 524288 | 16433, group_members: [] } },
        'cover.parking_gate': { state: 'open', attributes: { friendly_name: 'Parking Gate' } },
      };

      const el = document.querySelector('genie-floorplan');
      window.t = {
        daySrc: fixture.assets[fixture.scene.floors[0].image],
        nightSrc: nightDataUrl,
        calls: [],
        details: [],
        h: {
          states,
          language: 'he',
          user: { id: 'e2e-user' },
          connection: {},
          connected: true,
          callWS: async () => ({ ...fixture, bindings }),
          callService: async (...args) => window.t.calls.push(args),
        },
        refresh() { el.hass = { ...this.h, states: { ...this.h.states } }; },
      };
      document.addEventListener('hass-more-info', e => window.t.details.push(e.detail.entityId));
      el.setConfig({ home: 'features-e2e', language: 'he' });
      window.t.refresh();
    }, baseFixture);

    const card = p.locator('genie-floorplan');
    const q = s => card.locator(s);
    await q('#art').evaluate(img => img.decode());

    // Feature 1A: Auto + sun above_horizon => Day ambient mode
    A.equal(await q('main.gc').getAttribute('data-gc-ambient'), 'day');
    A.equal(await q('#art').evaluate(img => img.getAttribute('src')), await p.evaluate(() => t.daySrc));
    A.equal(await q('[data-room-mask="lounge"]').evaluate(el => el.style.getPropertyValue('--gc-level')), '0.780'); // 0.45 + 0.55*0.60

    // Feature 1B: sun sets => Auto switches to Night ambient mode & single-canvas dual-image reveal
    await p.evaluate(() => { t.h.states['sun.sun'].state = 'below_horizon'; t.refresh(); });
    A.equal(await q('main.gc').getAttribute('data-gc-ambient'), 'night');
    A.equal(await q('#art').evaluate(img => img.getAttribute('src')), await p.evaluate(() => t.nightSrc));
    A.equal(await q('[data-genie-dim]').evaluate(c => getComputedStyle(c).display), 'none');
    await p.waitForFunction(() => document.querySelector('genie-floorplan').shadowRoot.querySelector('#gc-lights').hasAttribute('data-lit-ready'));
    A.equal(await q('[data-genie-lit]').evaluate(c => getComputedStyle(c).display), 'block');
    A.equal(await q('[data-room-mask="lounge"] i').first().evaluate(i => parseFloat(getComputedStyle(i).opacity)), 0.78);
    A.equal(await q('[data-room-mask="kitchen"] i').first().evaluate(i => parseFloat(getComputedStyle(i).opacity)), 0);
    A.equal(await q('[data-room-mask="dining"] i').last().evaluate(i => parseFloat(getComputedStyle(i).opacity)), 0.18);

    // Feature 1C: Display settings ambient override (Hebrew labels + override to Day + override to Night)
    await q('#gc-more').click();
    await q('#gc-display-settings').click();
    const ambientSel = q('#gc-display-ambient');
    A.deepEqual(
      await ambientSel.locator('option').allTextContents(),
      ['אוטומטי (שמש)', 'יום', 'לילה'],
    );
    await ambientSel.selectOption('day');
    A.equal(await q('main.gc').getAttribute('data-gc-ambient'), 'day');
    A.equal(await q('#art').evaluate(img => img.getAttribute('src')), await p.evaluate(() => t.daySrc));
    await ambientSel.selectOption('night');
    A.equal(await q('main.gc').getAttribute('data-gc-ambient'), 'night');
    await q('#gc-dismiss').click();

    // Floor 1 has NO nightImage => default ambient mode & no --gc-day-src
    await q('[data-floor="1"]').click();
    A.equal(await q('main.gc').getAttribute('data-gc-ambient'), 'default');
    A.equal(await q('[data-category="utilities"]').count(), 0);
    await q('[data-floor="0"]').click();

    // Feature 2: Multi-entity light group toggle in browser
    await q('[data-tap-light][data-key="0"]').click();
    A.deepEqual(await p.evaluate(() => t.calls), [
      ['light', 'turn_off', { entity_id: ['light.lounge_a', 'light.lounge_b'] }],
    ]);

    // Feature 3: Category filtering for placed devices (Hebrew labels + clean isolation + lighting masks preserved)
    A.deepEqual(
      await q('#gc-categories button').allTextContents(),
      ['תאורה ותריסים', 'מיזוג', 'מדיה', 'מערכות'],
    );
    // In lights category: only untagged lamp-1 placement (index 0) is shown on map
    A.equal(await q('#gc-targets [data-placement="0"]').count(), 1);
    A.equal(await q('#gc-targets [data-placement="1"]').count(), 0);
    A.equal(await q('#gc-targets [data-placement="2"]').count(), 0);
    A.equal(await q('#gc-targets [data-placement="3"]').count(), 0);

    // Switch to climate: ac-1 (index 1) shown, lighting masks remain visible
    await q('#gc-categories [data-category="climate"]').click();
    A.equal(await q('#gc-targets [data-placement="1"]').count(), 1);
    A.equal(await q('#gc-targets [data-placement="0"]').count(), 0);
    A.equal(await q('[data-room-mask="lounge"]').count(), 1);

    // Switch to media: tv-1 (index 2), kitchen (index 4), balcony (index 5) shown with color-coded audio grouping
    await q('#gc-categories [data-category="media"]').click();
    A.equal(await q('#gc-targets [data-placement="2"]').count(), 1);
    A.equal(await q('#gc-targets [data-placement="4"]').count(), 1);
    A.equal(await q('#gc-targets [data-placement="5"]').count(), 1);
    A.equal(await q('#gc-targets [data-placement="1"]').count(), 0);
    // Synced group members share the exact same color; idle room is uncolored
    const colors1 = await p.evaluate(() => {
      const sr = document.querySelector('genie-floorplan').shadowRoot;
      const g = idx => {
        const el = sr.querySelector(`#gc-targets [data-placement="${idx}"]`);
        return { grouped: el.classList.contains('has-audio-group'), color: el.style.getPropertyValue('--gc-audio-color') };
      };
      return { salon: g(2), kitchen: g(4), balcony: g(5) };
    });
    A(colors1.salon.grouped && colors1.kitchen.grouped);
    A.equal(colors1.salon.color, colors1.kitchen.color);
    A.equal(colors1.balcony.grouped, false);
    A.equal(colors1.balcony.color, '');

    // 1-tap join on idle balcony_audio when 1 active stream exists => immediate media_player.join
    await p.evaluate(() => { t.calls.length = 0; });
    await q('#gc-targets [data-placement="5"]').click();
    A.deepEqual(await p.evaluate(() => t.calls), [
      ['media_player', 'join', { entity_id: 'media_player.salon_tv', group_members: ['media_player.balcony_audio'] }],
    ]);
    // 1-tap unjoin on joined follower kitchen_audio => immediate media_player.unjoin (no dialog!)
    await q('#gc-targets [data-placement="4"]').click();
    A.deepEqual(await p.evaluate(() => t.calls.at(-1)), ['media_player', 'unjoin', { entity_id: 'media_player.kitchen_audio' }]);
    A(await q('#gc-dialog').isHidden());
    // 1-tap on group leader salon_tv => opens audioGroup checklist dialog
    await q('#gc-targets [data-placement="2"]').click();
    A(await q('#gc-dialog').isVisible());
    A.equal(await q('#gc-dialog [data-audio-toggle]').count(), 3);
    await q('#gc-dismiss').click();

    // Second simultaneous stream gets a distinct group color AND updates in-place (same DOM button node!)
    const colorUpdate = await p.evaluate(() => {
      const sr = document.querySelector('genie-floorplan').shadowRoot;
      const beforeBalcony = sr.querySelector('#gc-targets [data-placement="5"]');
      t.h.states['media_player.balcony_audio'] = {
        state: 'playing',
        attributes: { friendly_name: 'Balcony Audio', media_title: 'Track B', supported_features: 524288 | 16433, group_members: ['media_player.balcony_audio'] },
      };
      t.refresh();
      const afterBalcony = sr.querySelector('#gc-targets [data-placement="5"]');
      return {
        sameNode: beforeBalcony === afterBalcony,
        grouped: afterBalcony.classList.contains('has-audio-group'),
        salonColor: sr.querySelector('#gc-targets [data-placement="2"]').style.getPropertyValue('--gc-audio-color'),
        balconyColor: afterBalcony.style.getPropertyValue('--gc-audio-color'),
      };
    });
    A(colorUpdate.sameNode);
    A(colorUpdate.grouped);
    A.notEqual(colorUpdate.balconyColor, '');
    A.notEqual(colorUpdate.balconyColor, colorUpdate.salonColor);

    // Now Playing 👥 group button opens audioGroup checklist and toggles join/unjoin
    await p.evaluate(() => {
      t.calls.length = 0;
      t.h.states['media_player.balcony_audio'] = {
        state: 'idle',
        attributes: { friendly_name: 'Balcony Audio', supported_features: 524288 | 16433, group_members: [] },
      };
      t.refresh();
    });
    await q('#gc-player [data-group-player]').first().click();
    A.equal(await q('#gc-dialog [data-audio-toggle]').count(), 3);
    // Tap joined Kitchen Audio chip => unjoin
    await q('#gc-dialog [data-audio-toggle="media_player.kitchen_audio"]').click();
    A.deepEqual(await p.evaluate(() => t.calls.at(-1)), ['media_player', 'unjoin', { entity_id: 'media_player.kitchen_audio' }]);
    // Tap unjoined Balcony Audio chip => join
    await q('#gc-dialog [data-audio-toggle="media_player.balcony_audio"]').click();
    A.deepEqual(await p.evaluate(() => t.calls.at(-1)), ['media_player', 'join', { entity_id: 'media_player.salon_tv', group_members: ['media_player.balcony_audio'] }]);
    await q('#gc-dismiss').click();

    // Switch to utilities: gate-1 (index 3, cover.*) shown with is-open, click triggers hass-more-info
    await q('#gc-categories [data-category="utilities"]').click();
    const gate = q('[data-placement="3"]');
    A.equal(await gate.count(), 1);
    A(await gate.evaluate(n => n.classList.contains('is-open')));
    await gate.click();
    A.deepEqual(await p.evaluate(() => t.details), ['cover.parking_gate']);

    // Feature 4: 1-tap Zone Zoom + step zoom + Escape reset + marker counter-scaling + in-place DOM patching while zoomed
    A(await q('#gc-zones').isVisible());
    A.deepEqual(await q('#gc-zones [data-zone]').allTextContents(), ['כל הבית', 'סלון', 'גינה']);
    await q('#gc-categories [data-category="lights"]').click();
    await q('#gc-zones [data-zone="z-salon"]').click();
    const zScale = await q('#gc-plane').evaluate(n => parseFloat(n.style.getPropertyValue('--gc-zoom')));
    const zInv = await q('#gc-plane').evaluate(n => parseFloat(n.style.getPropertyValue('--gc-zoom-inv')));
    A(zScale > 1.5 && zScale <= 3.0);
    A(zInv < 1 && zInv > 0.5);
    A(await q('#gc-plane').evaluate(n => n.classList.contains('is-zoomed')));
    A.equal(await q('#gc-stage').getAttribute('data-gc-zoomed'), '');
    // Verify in-place DOM patching: same marker & shutter DOM nodes before and after light + shutter state changes
    const sameNodes = await p.evaluate(() => {
      const sr = document.querySelector('genie-floorplan').shadowRoot;
      const beforeMarker = sr.querySelector('#gc-targets [data-open="room"][data-key="0"]');
      const beforeShutter = sr.querySelector('#gc-shutters').firstElementChild;
      t.h.states['light.lounge_a'].state = 'off';
      t.h.states['light.lounge_b'].state = 'off';
      t.h.states['cover.salon_curtain'].attributes.current_position = 85;
      t.refresh();
      const afterMarker = sr.querySelector('#gc-targets [data-open="room"][data-key="0"]');
      const afterShutter = sr.querySelector('#gc-shutters').firstElementChild;
      return {
        sameMarker: beforeMarker === afterMarker,
        sameShutter: beforeShutter === afterShutter,
        pressedNow: afterMarker.getAttribute('aria-pressed'),
        isOnNow: afterMarker.classList.contains('is-on'),
      };
    });
    A.deepEqual(sameNodes, { sameMarker: true, sameShutter: true, pressedNow: 'false', isOnNow: false });
    await p.keyboard.press('Escape');
    A.equal(await q('#gc-plane').evaluate(n => parseFloat(n.style.getPropertyValue('--gc-zoom'))), 1);
    A(!(await q('#gc-plane').evaluate(n => n.classList.contains('is-zoomed'))));
    await q('#gc-zones [data-zoom="in"]').click();
    A((await q('#gc-plane').evaluate(n => parseFloat(n.style.getPropertyValue('--gc-zoom')))) > 1.2);
    await q('#gc-zones [data-zone="all"]').click();
    A.equal(await q('#gc-plane').evaluate(n => parseFloat(n.style.getPropertyValue('--gc-zoom'))), 1);

    // Feature 5: Dedicated Curtain visual vs Shutter visual in cover popup dialog
    await q('#gc-categories [data-category="lights"]').click();
    await q('[data-open="cover"][data-key="0"]').click();
    A.equal(await q('#gc-cover-position').getAttribute('data-cover-kind'), 'curtain');
    A.equal(await q('.gc-cover-drape-l').count(), 1);
    A.equal(await q('.gc-cover-drape-r').count(), 1);
    A.equal(await q('.gc-cover-curtain').count(), 0);
    A.equal(await q('#gc-position-help').innerText(), 'גרור לפתיחת הווילון');
    await q('#gc-dismiss').click();
    await q('[data-open="cover"][data-key="1"]').click();
    A.equal(await q('#gc-cover-position').getAttribute('data-cover-kind'), 'shade');
    A.equal(await q('.gc-cover-curtain').count(), 1);
    A.equal(await q('.gc-cover-drape').count(), 0);
    await q('#gc-dismiss').click();

    // Verify integer plane dimensions & diagnostics version stamp
    const planeDims = await q('#gc-plane').evaluate(n => ({ w: n.style.width, h: n.style.height }));
    A(/^\d+px$/.test(planeDims.w) && /^\d+px$/.test(planeDims.h));
    await q('#gc-more').click();
    await q('[data-open="diagnostics"]').click();
    A((await q('#gc-panel-content pre').innerText()).startsWith('Genie FloorWish v1.9.5\n'));
    const zOrder = await p.locator('genie-floorplan').evaluate(el => {
      const sr = el.shadowRoot;
      return [
        Number(getComputedStyle(sr.getElementById('gc-lights')).zIndex),
        Number(getComputedStyle(sr.getElementById('gc-shutters')).zIndex),
        Number(getComputedStyle(sr.getElementById('gc-targets')).zIndex)
      ];
    });
    A(zOrder[0] < zOrder[1] && zOrder[1] < zOrder[2], `layer z-index order broken: ${zOrder}`);
    await q('#gc-dismiss').click();

    A.deepEqual(errors, []);
    await p.close();

    // Legacy home without any nightImage or zones hides #gc-display-ambient and #gc-zones
    const p2 = await b.newPage({ viewport: { width: 1024, height: 768 }, offline: true, reducedMotion: 'reduce' });
    p2.setDefaultTimeout(5000);
    const errors2 = [];
    p2.on('pageerror', e => errors2.push(e.message));
    await p2.setContent('<genie-floorplan></genie-floorplan>');
    await p2.addScriptTag({ path: path.join(repo, 'dist/genie-floorplan.js') });
    await p2.evaluate(base => {
      const el = document.querySelector('genie-floorplan');
      el.setConfig({ home: 'legacy-e2e', language: 'en' });
      el.hass = {
        states: { 'light.l': { state: 'on', attributes: {} } },
        language: 'en',
        user: { id: 'e2e-legacy' },
        connection: {},
        connected: true,
        callWS: async () => ({ ...base, bindings: { lights: { lounge: 'light.l' } } }),
        callService: async () => {},
      };
    }, baseFixture);
    const c2 = p2.locator('genie-floorplan');
    await c2.locator('#art').evaluate(img => img.decode());
    A.equal(await c2.locator('main.gc').getAttribute('data-gc-ambient'), 'default');
    A(await c2.locator('#gc-zones').isHidden());
    await c2.locator('#gc-more').click();
    await c2.locator('#gc-display-settings').click();
    A.equal(await c2.locator('#gc-display-ambient').count(), 0);
    A.deepEqual(errors2, []);
    await p2.close();

    console.log('Feature E2E tests passed: dual-image day/night + sun.sun + settings (hidden on legacy), multi-light group, 4-category placement filtering + cover, zone zoom/pan');
  } finally {
    await b.close();
  }
})().catch(e => { console.error(e); process.exit(1); });
