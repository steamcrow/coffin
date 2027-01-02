// ── cc_app_game_simulator.js ─────────────────────────────────────────────────
// Coffin Canyon · Game Simulator
// Based on cc_app_turn_counter.js — same Odoo pipeline, adds live map + sprites
// ─────────────────────────────────────────────────────────────────────────────

console.log("🎮 Game Simulator loaded");

// ── JSON.parse safety patch ───────────────────────────────────────────────────
(function installCCJsonPatch() {
  if (window._ccJsonPatchInstalled) return;
  window._ccJsonPatchInstalled = true;
  var _native = JSON.parse.bind(JSON);
  JSON.parse = function ccSafeJSONParse(text, reviver) {
    if (text === null || text === undefined) return null;
    if (typeof text === 'string' && text.trim() === '') return null;
    try { return reviver ? _native(text, reviver) : _native(text); } catch (_) { return null; }
  };
  console.log('🛡️ JSON.parse patch installed');
}());

// ── Bootstrap Dropdown autoClose:null patch ───────────────────────────────────
(function patchBootstrapDropdownAutoClose() {
  if (window._ccDropdownPatchInstalled) return;
  window._ccDropdownPatchInstalled = true;

  // Fix data attribute on individual elements
  function fixEl(el) {
    if (!el || !el.getAttribute) return;
    var v = el.getAttribute('data-bs-auto-close');
    if (v === 'null' || v === null || v === '') el.setAttribute('data-bs-auto-close', 'true');
  }

  // Patch Bootstrap prototype to coerce null -> true before type checking
  function patchPrototype() {
    var BS = window.bootstrap;
    if (!BS || !BS.Dropdown || !BS.Dropdown.prototype) return false;
    var proto = BS.Dropdown.prototype;
    if (proto._ccAutoClosePatch) return true;
    proto._ccAutoClosePatch = true;

    // Patch _getConfig to sanitise autoClose before it reaches _typeCheckConfig
    var origGetConfig = proto._getConfig;
    proto._getConfig = function(config) {
      if (this._element) fixEl(this._element);
      if (config && config.autoClose == null) config.autoClose = true;
      return origGetConfig.call(this, config);
    };

    // Also patch _typeCheckConfig directly as a last-resort safety net
    if (proto._typeCheckConfig) {
      var origTypeCheck = proto._typeCheckConfig;
      proto._typeCheckConfig = function(config) {
        if (config && config.autoClose == null) config.autoClose = true;
        try { return origTypeCheck.call(this, config); }
        catch (e) {
          if (e && e.message && e.message.indexOf('autoClose') !== -1) return; // swallow
          throw e;
        }
      };
    }
    return true;
  }

  document.querySelectorAll('[data-bs-auto-close]').forEach(fixEl);
  if (!patchPrototype()) {
    var _attempts = 0;
    var _retry = setInterval(function() {
      _attempts++;
      document.querySelectorAll('[data-bs-auto-close]').forEach(fixEl);
      if (patchPrototype() || _attempts > 30) clearInterval(_retry);
    }, 200);
  }
  if (window.MutationObserver) {
    new MutationObserver(function(mutations) {
      mutations.forEach(function(m) {
        m.addedNodes.forEach(function(node) {
          if (node.nodeType !== 1) return;
          fixEl(node);
          if (node.querySelectorAll) node.querySelectorAll('[data-bs-auto-close]').forEach(fixEl);
        });
      });
      patchPrototype();
    }).observe(document.documentElement, { childList: true, subtree: true });
  }
  setInterval(function() {
    document.querySelectorAll('[data-bs-auto-close]').forEach(fixEl);
    var BS = window.bootstrap;
    if (BS && BS.Dropdown && BS.Dropdown.prototype && !BS.Dropdown.prototype._ccAutoClosePatch) patchPrototype();
  }, 30000);
}());

// ── Unhandled rejection guard ─────────────────────────────────────────────────
(function installCCRejectionGuard() {
  if (window._ccRejectionGuardInstalled) return;
  window._ccRejectionGuardInstalled = true;
  window.addEventListener('unhandledrejection', function(event) {
    var reason = event.reason;
    if (reason instanceof Error && reason.message && reason.message.indexOf('DROPDOWN') !== -1) {
      event.preventDefault(); return;
    }
    if (reason instanceof Error && typeof reason.stack === 'string' &&
        reason.stack.indexOf('assets_frontend_lazy') !== -1 && reason.stack.indexOf('cc_app_') === -1) {
      event.preventDefault();
      console.warn('[CC] Swallowed Odoo-internal error:', reason.message); return;
    }
    if (reason instanceof Error && typeof reason.stack === 'string' && reason.stack.length > 0) return;
    event.preventDefault();
    console.warn('[CC] Caught rejection:', reason);
  }, { capture: true });
  console.log('🛡️ Rejection guard installed');
}());

// ═════════════════════════════════════════════════════════════════════════════
(function () {
  'use strict';
  var _destroyed = false;

  function mount(rootEl, ctx) {
    var root = rootEl;
    console.log("🎮 Game Simulator init", ctx);
    window.CC_SIM = {};
    // A campaign battle: { place, placeName, attacker, defender, points:{factionId:n}, onResult(winnerId) }
    const battle = ctx?.campaign || null;

    // ── CSS ─────────────────────────────────────────────────────────────────
    if (!document.getElementById('cc-core-ui-styles')) {
      fetch('https://raw.githubusercontent.com/steamcrow/coffin/main/ui/cc_ui.css?t=' + Date.now())
        .then(r => r.text()).then(css => {
          const s = document.createElement('style');
          s.id = 'cc-core-ui-styles'; s.textContent = css; document.head.appendChild(s);
        }).catch(err => console.error('❌ Core CSS failed:', err));
    }
    if (!document.getElementById('cc-sim-styles')) {
      fetch('https://raw.githubusercontent.com/steamcrow/coffin/main/apps/app_game_simulator/cc_app_game_simulator.css?t=' + Date.now())
        .then(r => r.text()).then(css => {
          const s = document.createElement('style');
          s.id = 'cc-sim-styles'; s.textContent = css; document.head.appendChild(s);
        }).catch(err => console.error('❌ Simulator CSS failed:', err));
    }

    // ── Load CC_STORAGE ──────────────────────────────────────────────────────
    if (!window.CC_STORAGE) {
      fetch('https://raw.githubusercontent.com/steamcrow/coffin/main/apps/storage_helpers.js?t=' + Date.now())
        .then(r => r.text())
        .then(code => new Promise(function(resolve) {
          const s = document.createElement('script');
          s.textContent = code; document.head.appendChild(s);
          setTimeout(resolve, 50);
        }))
        .then(function() { if (state.phase === 'setup') render(); })
        .catch(err => console.error('❌ Storage helpers failed:', err));
    }

    // ═════════════════════════════════════════════════════════════════════════
    // CONSTANTS
    // ═════════════════════════════════════════════════════════════════════════

    const RAW_BASE           = 'https://raw.githubusercontent.com/steamcrow/coffin/main/';
    const TERRAIN_CATALOG_URL = RAW_BASE + 'data/src/terrain_catalog.json';
    // Pixel-art table, drawn by apps/tools/make_ground.py
    const GROUND_URL          = RAW_BASE + 'assets/textures/ground_canyon.png';

    // Models stand on a fine mesh of 48px squares. A square is NOT an inch:
    // the table is drawn slanted, so measure with tableInches().
    const GRID_PX   = 48;
    // The diamond is a 48" x 48" table: one inch is this far across and down the screen.
    const INCH_X    = 1966 / 48;
    const INCH_Y    = 983 / 48;
    function tableInches(ax, ay, bx, by) {
      const a = (bx - ax) / (2 * INCH_X), b = (by - ay) / (2 * INCH_Y);
      return Math.hypot(a + b, b - a);
    }
    const TERRAIN_BASE       = RAW_BASE + 'assets/terrain/';
    const SPRITE_SHEET_URL   = RAW_BASE + 'assets/characters/all_no_trim.png';
    const SPRITE_JSON_URL    = RAW_BASE + 'assets/characters/all_no_trim.json';
    const LOGO_BASE          = RAW_BASE + 'assets/logos/';
    const FACTION_LOADER_BASE= RAW_BASE + 'data/factions/';
    const SCENARIO_FOLDER    = 90;
    const FACTION_SAVE_FOLDER= 90;

    // 1 game inch = this many map pixels (map is 4096px, table is ~48" wide)
    const ENGAGEMENT_PX      = GRID_PX * 2;  // 2" engagement range
    const SPRITE_SRC_SIZE    = 20;   // sprite sheet frame size (px)
    const SPRITE_DRAW_SIZE   = GRID_PX * 3.2; // drawn size: 3.2 grid squares
    const MAP_SIZE           = 4096;
    const FEET_PX            = 40;   // sprite centre to sprite feet

    const FACTION_META = {
      monster_rangers: { name: 'Monster Rangers', color: '#4caf50', isMonster: false, file: 'faction-monster-rangers-v5.json' },
      liberty_corps:   { name: 'Liberty Corps',   color: '#ef5350', isMonster: false, file: 'faction-liberty-corps-v2.json'  },
      monsterology:    { name: 'Monsterology',     color: '#9c27b0', isMonster: false, file: 'faction-monsterology-v2.json'   },
      monsters:        { name: 'Monsters',         color: '#ff7518', isMonster: true,  file: 'faction-monsters-v2.json'       },
      shine_riders:    { name: 'Shine Riders',     color: '#ffd600', isMonster: false, file: 'faction-shine-riders-v2.json'   },
      crow_queen:      { name: 'Crow Queen',       color: '#00bcd4', isMonster: false, file: 'faction-crow-queen.json'        },
      eaters_of_thyr:  { name: 'Eaters of Thyr',   color: '#c2185b', isMonster: false, file: 'faction-eaters-of-thyr-v1.json' },
      // Defends empty regions in a campaign. Not offered on the setup screen.
      local_rabble:    { name: 'Poisonfolk',    color: '#a1887f', isMonster: false, file: 'faction-local-rabble-v1.json', hidden: true }
    };

    // Which sprite animation to use per faction
    const FACTION_SPRITE = {
      monster_rangers: { idle: 'basic_bow_idle',   run: 'basic_bow_run',   attack: 'basic_bow_attack'   },
      liberty_corps:   { idle: 'guard_idle',        run: 'guard_run',       attack: 'guard_attack'        },
      monsterology:    { idle: 'wizard_idle',        run: 'wizard_run',      attack: 'wizard_attack'       },
      monsters:        { idle: 'lizard_idle',        run: 'lizard_run',      attack: 'lizard_attack'       },
      shine_riders:    { idle: 'knight_yellow_idle', run: 'knight_yellow_run', attack: 'knight_yellow_attack' },
      crow_queen:      { idle: 'monk_idle',          run: 'monk_run',        attack: 'monk_attack'         },
      eaters_of_thyr:  { idle: 'monk_idle',          run: 'monk_run',        attack: 'monk_attack'         },
      local_rabble:    { idle: 'basic_bow_idle',     run: 'basic_bow_run',     attack: 'basic_bow_attack'     },
      encounters:      { idle: 'troll_idle',         run: 'troll_run',       attack: 'troll_attack'        },
    };

    // Diamond edge lines for deployment — units line up along these in MAP coords
    // Each edge connects two diamond corners, with a small inset from each corner
    const _DT = { x: 2048, y: 3051 };  // top
    const _DR = { x: 4014, y: 2068 };  // right
    const _DB = { x: 2048, y: 1085 };  // bottom
    const _DL = { x: 82,   y: 2068 };  // left
    function _edgeInset(a, b, t) { return { x: a.x + (b.x-a.x)*t, y: a.y + (b.y-a.y)*t }; }
    const I = 0.05; // inset fraction from corner
    // Each of the 4 diamond edges is divided into 2 halves = 8 unique deployment lines
    // NW edge (left->top): bottom-half = 'west', top-half = 'north_west'
    // NE edge (top->right): top-half = 'north', bottom-half = 'north_east'
    // SE edge (right->bottom): top-half = 'east', bottom-half = 'south_east'
    // SW edge (bottom->left): bottom-half = 'south', top-half = 'south_west'
    const ZONE_EDGE_LINES = {
      'west':       { x1: _edgeInset(_DL,_DT,I).x,    y1: _edgeInset(_DL,_DT,I).y,    x2: _edgeInset(_DL,_DT,0.48).x, y2: _edgeInset(_DL,_DT,0.48).y }, // NW lower
      'north_west': { x1: _edgeInset(_DL,_DT,0.52).x, y1: _edgeInset(_DL,_DT,0.52).y, x2: _edgeInset(_DL,_DT,1-I).x,  y2: _edgeInset(_DL,_DT,1-I).y  }, // NW upper
      'north':      { x1: _edgeInset(_DT,_DR,I).x,    y1: _edgeInset(_DT,_DR,I).y,    x2: _edgeInset(_DT,_DR,0.48).x, y2: _edgeInset(_DT,_DR,0.48).y }, // NE upper
      'north_east': { x1: _edgeInset(_DT,_DR,0.52).x, y1: _edgeInset(_DT,_DR,0.52).y, x2: _edgeInset(_DT,_DR,1-I).x,  y2: _edgeInset(_DT,_DR,1-I).y  }, // NE lower
      'east':       { x1: _edgeInset(_DR,_DB,I).x,    y1: _edgeInset(_DR,_DB,I).y,    x2: _edgeInset(_DR,_DB,0.48).x, y2: _edgeInset(_DR,_DB,0.48).y }, // SE upper
      'south_east': { x1: _edgeInset(_DR,_DB,0.52).x, y1: _edgeInset(_DR,_DB,0.52).y, x2: _edgeInset(_DR,_DB,1-I).x,  y2: _edgeInset(_DR,_DB,1-I).y  }, // SE lower
      'south_west': { x1: _edgeInset(_DB,_DL,I).x,    y1: _edgeInset(_DB,_DL,I).y,    x2: _edgeInset(_DB,_DL,0.48).x, y2: _edgeInset(_DB,_DL,0.48).y }, // SW lower
      'south':      { x1: _edgeInset(_DB,_DL,0.52).x, y1: _edgeInset(_DB,_DL,0.52).y, x2: _edgeInset(_DB,_DL,1-I).x,  y2: _edgeInset(_DB,_DL,1-I).y  }, // SW upper
      'center':     null,
    };

    // Deployment zones in MAP coords (Leaflet CRS.Simple: y=0 at bottom)
    // Diamond: top(2048,3051) right(4014,2068) bottom(2048,1085) left(82,2068)
    const ZONE_DEFS = [
      { key: 'north',      xMin: 1400, xMax: 2700, yMin: 2700, yMax: 3000 },
      { key: 'south',      xMin: 1400, xMax: 2700, yMin: 1100, yMax: 1400 },
      { key: 'west',       xMin: 150,  xMax: 500,  yMin: 1700, yMax: 2400 },
      { key: 'east',       xMin: 3600, xMax: 3950, yMin: 1700, yMax: 2400 },
      { key: 'north_west', xMin: 500,  xMax: 1300, yMin: 2400, yMax: 3000 },
      { key: 'north_east', xMin: 2800, xMax: 3600, yMin: 2400, yMax: 3000 },
      { key: 'south_west', xMin: 500,  xMax: 1300, yMin: 1100, yMax: 1700 },
      { key: 'south_east', xMin: 2800, xMax: 3600, yMin: 1100, yMax: 1700 },
    ];
    const MONSTER_ZONE = { key: 'center', xMin: 1800, xMax: 2300, yMin: 1800, yMax: 2300 };
    const NOISE_VALUES = {
      shot: 1, melee: 2, explosion: 3, ritual: 3, ability: 1, silent: 0
    };

    const CANYON_EVENTS = [
      { id: 'dust_devil',   icon: 'fa-wind',       text: 'Dust devil! Ranged attacks −1 die until next round.' },
      { id: 'thyr_flare',   icon: 'fa-gem',        text: 'Thyr crystals flare. Units within 3" of a cache test Quality or Shaken.' },
      { id: 'canyon_echo',  icon: 'fa-volume-up',  text: 'Sounds carry far. +2 to current noise.' },
      { id: 'silence',      icon: 'fa-moon',       text: 'Unnatural silence. Monsters stir — +3 noise.' },
      { id: 'scavengers',   icon: 'fa-crow',       text: 'Scavengers at nearest objective. It becomes Contested.' },
      { id: 'nightfall',    icon: 'fa-moon',       text: 'Early dark. Ranged reduced 3" until end of next round.' },
      { id: 'tremor',       icon: 'fa-bolt',       text: 'Ground shudders. All Unstable terrain escalates one step.' },
      { id: 'canyon_luck',  icon: 'fa-leaf',       text: 'Canyon luck. One random unit removes a Shaken condition.' },
      { id: 'thyr_pulse',   icon: 'fa-sun',        text: 'Thyr pulse. All ritual actions +1 noise this round.' },
    ];

    // MAP_LIST is populated dynamically from the GitHub repo directory
    let MAP_LIST = [];
    const MAP_DIR_API = 'https://api.github.com/repos/steamcrow/coffin/contents/data/src/terrain_instances';

    // Every named place has its own map (data/src/181_place_maps.json).
    let PLACE_MAPS = {};
    async function loadPlaceList() {
      if (Object.keys(PLACE_MAPS).length) return;
      try {
        const res = await fetch(RAW_BASE + 'data/src/181_place_maps.json?t=' + Date.now());
        if (res.ok) PLACE_MAPS = safeParseJson(await res.text()) || {};
      } catch (e) { console.warn('Place maps not loaded:', safeErr(e)); }
    }
    const placeMapId = place => Object.keys(PLACE_MAPS).find(id => id.replace(/_/g, '-') === String(place).replace(/_/g, '-'));

    // The map maker lives in its own file, loaded the first time it is needed.
    const RANDOM_PLACES = [['diablo', 'Diablo'], ['yults-arch', "Yult's Arch"], ['river-city', 'River City'], ['widowflow', 'Widowflow']];
    async function loadMapMaker() {
      if (!window.CC_RANDOM_MAP?.fixed) {
        const res = await fetch(RAW_BASE + 'apps/app_game_simulator/cc_random_map.js?t=' + Date.now());
        if (!res.ok) throw new Error('map maker: HTTP ' + res.status);
        new Function(await res.text())();
      }
      await loadTerrainCatalog();
    }

    async function loadPlaceMap(placeId) {
      await loadPlaceList();
      const id = placeMapId(placeId);
      if (!id) throw new Error('No map for ' + placeId);
      await loadMapMaker();
      sim.mapData = window.CC_RANDOM_MAP.fixed(id, PLACE_MAPS[id]);   // pieces are already in place
      await preloadTerrainImages();
      sim.groundLayer = window.CC_RANDOM_MAP.paint(sim.mapData);
    }

    async function loadRandomMap(placeId) {
      await loadMapMaker();
      const M = window.CC_RANDOM_MAP;
      sim.mapData = { instances: M.typesFor(placeId).map(id => ({ terrain_type_id: id })) };
      await preloadTerrainImages();                            // sizes are needed before placing
      const sizeOf = id => {
        const type = sim.terrainCatalogFull?.[id], img = sim.terrainImages[id];
        if (!type || !img) return null;
        const flat = ['scatter', 'area', 'hazard'].includes(type.kind);
        return { w: type.footprint?.size_in?.w || 5, aspect: img.naturalHeight / img.naturalWidth,
          solid: !(type.movement?.is_passable === true || (type.movement?.is_passable === undefined && flat)) };
      };
      sim.mapData = M.generate(placeId, sizeOf, Math.floor(Math.random() * 1e9) + 1);
      // stand each picture on its spot
      sim.mapData.instances.forEach(inst => {
        const size = sizeOf(inst.terrain_type_id);
        inst.y = MAP_SIZE - (inst.ground.y - MAP_SIZE * size.w / 48 * size.aspect * 0.65);
      });
      sim.groundLayer = window.CC_RANDOM_MAP.paint(sim.mapData);
    }

    // ── CARGO TIGER TRUCK MISSIONS (data/src/185_truck_missions.json) ─────
    async function loadTruckData() {
      if (!window.CC_TRUCK) {
        const res = await fetch(RAW_BASE + 'apps/app_game_simulator/cc_truck_missions.js?t=' + Date.now());
        if (!res.ok) throw new Error('truck missions: HTTP ' + res.status);
        new Function(await res.text())();
      }
      if (!state.truckData) {
        const res = await fetch(RAW_BASE + 'data/src/185_truck_missions.json?t=' + Date.now());
        if (res.ok) state.truckData = safeParseJson(await res.text());
      }
      return state.truckData;
    }

    // A truck mission needs Cargo Tigers to drive, and The Chase needs its velocipedes.
    async function crewUp(faction, def) {
      if (faction.id !== 'monster_rangers' && !(def.chase && faction.id === 'monsterology')) return;
      const data = await loadFactionData(faction.id);
      const all = buildFactionEntry(faction.id, data, faction.isNPC, null).allUnits;
      const add = (unit, n) => faction.allUnits.push({ ...unit, id: unit.id + '_crew' + n });
      if (faction.id === 'monsterology') {
        const bike = all.find(u => /velocipede/i.test(u.name));
        faction.allUnits = [];
        for (let i = 0; i < def.chase.bikes; i++) add(bike, i);
        return;
      }
      const tiger = all.find(u => /cargo tiger/i.test(u.name));
      for (let i = faction.allUnits.filter(u => /cargo tiger/i.test(u.name)).length; i < state.truckData.truck.cargo_tigers; i++) add(tiger, i);
    }

    function truckTools() {
      return { state, sim, MAP_SIZE, FEET_PX, simLog, award, fighter, unitKey, setUnitState, getFactionById,
        rollQualityDice, dicePool, gridDist, P, inchesBetween, freeSpot, d6, nearestExit, edgeness,
        leaveTable, refreshScore, onBoard: onTable,
        spawnMonster(at) {
          const def = pickEncounterMonster();
          return def ? placeMonster(def, at) : null;
        },
        removeMonster(m) {
          setUnitState(m.fid, m.uid, { out: true, exited: true });
          m.pos.status = 'routed';
        } };
    }

    // 'water' cannot be walked into, 'ford' is slow going. x, y = where the feet are.
    const groundAt = (x, y) => sim.mapData?.waterAt?.(x, y) || null;
    const isDeep = (gx, gy) => groundAt(gx * GRID_PX + GRID_PX / 2, gy * GRID_PX + GRID_PX / 2 + FEET_PX) === 'water';

    async function fetchMapList() {
      await loadPlaceList();
      try {
        const res  = await fetch(MAP_DIR_API + '?t=' + Date.now(), {
          headers: { 'Accept': 'application/vnd.github.v3+json' }
        });
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const files = await res.json();
        MAP_LIST = files
          .filter(f => f.type === 'file' && /^map[_-][^/]+\.json$/i.test(f.name))
          .map(f => {
            // Derive a readable name from filename: map_quinine-jimmy.json -> Quinine Jimmy
            const base = f.name.replace(/\.json$/i, '').replace(/^map[_-]/i, '');
            const name = base.replace(/[-_]/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
            return { id: base, name };
          })
          .sort((a, b) => a.name.localeCompare(b.name));
        console.log('🗺️ Maps found:', MAP_LIST.map(m => m.id).join(', '));
      } catch (e) {
        console.warn('Could not fetch map list, using fallback:', e.message);
        MAP_LIST = [{ id: 'quinine-jimmy', name: 'Quinine Jimmy' }];
      }
    }

    const FALLBACK_MONSTERS = [
      { id: 'ruster',         name: 'Ruster',         quality: 4, move: 6, defense: null, range: null, special: ['Corrode'],        isTitan: false },
      { id: 'snarl',          name: 'Snarl',          quality: 4, move: 8, defense: null, range: null, special: ['Berserk'],         isTitan: false },
      { id: 'canyon_crawler', name: 'Canyon Crawler', quality: 3, move: 5, defense: 2,    range: null, special: ['Armored'],         isTitan: false },
      { id: 'dust_wraith',    name: 'Dust Wraith',    quality: 4, move: 7, defense: null, range: 3,    special: ['Ambush', 'Fast'],  isTitan: false },
      { id: 'thyr_hound',     name: 'Thyr Hound',     quality: 4, move: 7, defense: null, range: null, special: ['Brutal Blow'],     isTitan: false },
      { id: 'canyon_titan',   name: 'Canyon Titan',   quality: 3, move: 4, defense: 4,    range: null, special: ['Anchor'],          isTitan: true  },
    ];

    // ═════════════════════════════════════════════════════════════════════════
    // STATE
    // ═════════════════════════════════════════════════════════════════════════

    // Core game state (mirrors turn counter)
    const state = {
      phase: 'setup',          // 'setup' | 'loading' | 'playing' | 'done'
      scenarioSave: null,
      scenarioName: '',
      objectives: [],          // [{ id, x, y, type, label, controlled_by }]
      factions: [],
      unitState: {},           // unitKey -> { quality, out, activated, lastRoll }
      round: 1,
      queue: [],
      queueIndex: 0,
      noiseLevel: 0,
      noiseThreshold: 12,
      monsterRoster: [],
      monstersTriggered: 0,
      coughSeverity: 0,
      roundLog: [],
      allRoundLogs: [],
      lastEventRound: 0,
      loadingData: false,
      loadingMsg: 'Loading…',
      setupMode: null,
      availableScenarios: [],
      selectedScenarioId: null,
    };

    // Simulator-specific state
    const sim = {
      mapData: null,            // loaded map JSON
      spriteSheet: null,        // HTMLImageElement
      spriteData: null,         // sprite atlas JSON
      terrainCatalog: {},        // terrain_type_id -> asset_file
      terrainCatalogFull: {},    // terrain_type_id -> full catalog entry (for footprint)
      terrainImages: {},         // terrain_type_id -> HTMLImageElement
      tabletopImg: null,         // loaded SVG background image
      // Solo mode
      soloFactionId: null,       // which faction the player controls
      soloWaiting: false,        // waiting for player drag input
      soloMovedThisTurn: false,  // prevent multiple moves per activation
      dragUnit: null,            // unitKey being dragged
      dragStartX: 0,
      dragStartY: 0,
      rulerActive: false,
      rulerDist: 0,
      rulerMax: 0,
      // Camera smooth follow
      camTargetX: null,
      camTargetY: null,
      terrainLoadQueue: 0,      // how many terrain images are still loading
      unitPositions: {},        // unitKey -> { x, y, targetX, targetY, animName, frameIdx, frameTimer, status }
      deathMarkers: [],          // [{ x, y, name }] skull positions
      factionZones: {},         // factionId -> ZONE_DEF
      monsterQueue: [],         // monsters waiting to enter the map
      canvas: null,
      ctx: null,
      viewX: 0,
      viewY: 0,
      viewScale: 0.14,          // initial zoom: fits 4096 map into ~573px
      isDragging: false,
      dragLast: null,
      animFrameId: null,
      hoveredUnit: null,        // unitKey of hovered unit
      selectedUnit: null,       // unitKey of selected unit
      simSpeed: 400,            // ms per auto-sim step
      autoRunning: false,
      autoTimer: null,
    };

    // ─────────────────────────────────────────────────────────────────────────
    // HELPERS (same as turn counter)
    // ─────────────────────────────────────────────────────────────────────────

    function unitKey(factionId, unitId) { return `${factionId}::${unitId}`; }
    function safeErr(e) {
      if (!e) return 'Unknown error';
      if (typeof e === 'string') return e;
      if (e.message) return e.message;
      try { return JSON.stringify(e); } catch (_) { return String(e); }
    }
    function safeParseJson(str) {
      if (str === null || str === undefined) return null;
      if (typeof str !== 'string') return typeof str === 'object' ? str : null;
      if (str.trim() === '') return null;
      try { return JSON.parse(str); } catch (_) { return null; }
    }
    function docToJson(doc) {
      if (!doc) return null;
      if (typeof doc === 'string') return safeParseJson(doc);
      if (typeof doc === 'object') {
        const hasJson  = doc.json  != null;
        const hasDatas = doc.datas != null;
        if (!hasJson && !hasDatas) return Object.keys(doc).length > 0 ? doc : null;
        if (hasJson) { const p = safeParseJson(String(doc.json).trim()); if (p !== null) return p; }
        if (hasDatas) {
          try {
            const r = safeParseJson(decodeURIComponent(escape(atob(String(doc.datas)))));
            if (r !== null) return r;
          } catch (_) {}
        }
      }
      return null;
    }
    async function safeLoadDocument(docId) {
      if (!window.CC_STORAGE) return null;
      try {
        return await Promise.resolve(window.CC_STORAGE.loadDocument(docId))
          .catch(e => { console.warn(`⚠️ loadDocument(${docId}):`, safeErr(e)); return null; }) || null;
      } catch (e) { console.warn(`⚠️ loadDocument(${docId}) threw:`, safeErr(e)); return null; }
    }
    function getFactionById(id)        { return state.factions.find(f => f.id === id) || null; }
    function getUnitById(faction, uid) { return faction?.allUnits.find(u => u.id === uid) || null; }
    function getUnitState(fid, uid)    { return state.unitState[unitKey(fid, uid)]; }
    function setUnitState(fid, uid, p) {
      const k = unitKey(fid, uid);
      state.unitState[k] = Object.assign({}, state.unitState[k], p);
    }
    function getActiveUnits(faction) {
      return faction.allUnits.filter(u => {
        const us = getUnitState(faction.id, u.id);
        return us && !us.out;
      });
    }
    function currentQueueItem() { return state.queue[state.queueIndex] || null; }
    function isRoundComplete()  { return state.queueIndex >= state.queue.length; }

    function simLog(msg, type) {
      state.roundLog.push({ msg, type: type || 'info', ts: Date.now() });
      const cls = type ? 'log-' + type : '';
      const logEl = document.getElementById('cc-sim-log');
      if (logEl) {
        logEl.insertAdjacentHTML('afterbegin',
          '<div class="cc-sim-log-entry ' + cls + '">' + msg + '</div>');
      }
    }

    // ─────────────────────────────────────────────────────────────────────────
    // DATA LOADING — Factions (mirrors turn counter)
    // ─────────────────────────────────────────────────────────────────────────

    async function loadFactionData(factionId) {
      const meta = FACTION_META[factionId];
      if (!meta) return null;
      try {
        const res  = await fetch(FACTION_LOADER_BASE + meta.file + '?t=' + Date.now());
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const text = await res.text();
        return safeParseJson(text);
      } catch (err) { console.warn(`⚠️ Could not load ${factionId}:`, safeErr(err)); return null; }
    }

    function buildFactionFromSave(factionId, saveData, isNPC, factionData) {
      const meta = FACTION_META[factionId] || {};
      if (!saveData || typeof saveData !== 'object') return null;
      const roster = saveData.roster || saveData.units || saveData.army || saveData.list || null;
      if (!Array.isArray(roster) || !roster.length) return null;

      const allUnits = roster.map((item, i) => {
        if (!item || typeof item !== 'object') return null;
        let _q = parseInt(item.quality) || 4, _d = parseInt(item.defense || item.armor) || null;
        let _m = parseInt(item.move ?? 6), _r = parseInt(item.range || item.shoot) || null;
        if (isNaN(_d)) _d = null; if (isNaN(_r)) _r = null;
        const _cfg    = item.config || {};
        const _bought = _cfg.optionalUpgrades?.length ? _cfg.optionalUpgrades : (item.upgrades || []);
        const _ver    = _cfg.supplemental || null;
        let _skills   = [].concat(item.abilities || item.special || []);
        if (_bought.some(u => skillKey(u?.name || u) === 'pocket_snacks')) _skills.push('pocket_snacks');
        _bought.concat(_ver ? [_ver] : []).forEach(upg => {
          if (!upg) return;
          _skills = _skills.concat(upg.grants_abilities || [], upg === _ver ? (upg.abilities || []) : []);
          const sm = upg.stat_modifiers || {};
          if (sm.quality) _q += sm.quality;
          if (sm.defense) _d  = (_d || 0) + sm.defense;
          if (sm.move)    _m += sm.move;
          if (sm.range) { _r = _r ? _r + sm.range : sm.range; }
        });
        // Some versions say "Lose relentless" or "Lose abilities: ritual and taint_ground"
        const _lose = /Lose (?:abilities: )?([^.]+)/.exec(_ver?.desc_short || '');
        if (_lose) {
          const gone = _lose[1].split(/,| and /).map(skillKey);
          _skills = _skills.filter(a => !gone.includes(skillKey(a)));
        }
        return {
          id:       item.id       || `saved_${i}`,
          name:     _ver ? _ver.name : (item.name || item.unitName || `Unit ${i + 1}`),
          base:     item.unitName || item.name || null,   // picture to use if this version has none
          type:     _ver?.type || item.type || null,
          // Saved armies often have no description, so borrow it from the faction file
          lore:     item.lore || (factionData?.units || []).find(x => skillKey(x.name) === skillKey(item.unitName || item.name || ''))?.lore || null,
          quality: _q, move: _m, defense: _d, range: _r,
          cost:    item.totalCost || item.cost || null,
          weapon:  item.weapon    || null,
          // Saved rosters don't store weapon Pierce etc., so read it from the faction file
          // saved armies can be older than the card, so take the words from both
          weapon_properties: [...new Set([].concat(item.weapon_properties || [],
            (factionData?.units || []).find(x => x.name === (item.unitName || item.name))?.weapon_properties || []))],
          special: _skills,
          ...tagsOf((factionData?.units || []).find(x => x.name === (item.unitName || item.name))),
          mech:    (factionData?.units || []).find(x => x.name === (item.unitName || item.name))?.special_mechanics || null,
          isTitan: item.isTitan   || false,
        };
      }).filter(Boolean);

      if (!allUnits.length) return null;
      return {
        id: factionId,
        name: saveData.name || saveData.armyName || meta.name || factionId,
        title: meta.name || factionId,
        color: meta.color || '#888',
        isMonster: meta.isMonster || false,
        isNPC, logoUrl: LOGO_BASE + factionId + '_logo.svg',
        allUnits, summons: summonsOf(factionData), deployIndex: 0,
      };
    }

    const tagsOf = u => ({ unit_tags: u?.unit_tags || [], flags: u?.flags || [] });
    const toUnit = (u, i) => ({
      id: u.id || `unit_${i}`, name: u.name, lore: u.lore || null, type: u.type || null,
      quality: u.quality, move: u.move, defense: u.defense || null, range: u.range || null,
      cost: u.cost || null, weapon: u.weapon || null, weapon_properties: u.weapon_properties || [],
      special: u.abilities || [], mech: u.special_mechanics || null, ...tagsOf(u),
    });
    // Summoned units (the Arisen) are kept aside until they are made.
    const summonsOf = data => (data?.units || []).filter(u => u.composition?.purchasable === false).map(toUnit);

    function buildFactionEntry(factionId, factionData, isNPC, isMonster) {
      const meta = FACTION_META[factionId] || {};
      // Summoned units (the Arisen) never start on the table.
      const allUnits = (factionData?.units || factionData?.roster || []).filter(u => u.composition?.purchasable !== false).map((u, i) => ({
        id:      u.id       || `unit_${i}`,
        name:    u.name     || `Unit ${i + 1}`,
        lore:    u.lore     || null,
        type:    u.type     || null,
        quality: parseInt(u.quality) || 4,
        move:    parseInt(u.move ?? 6),
        defense: (parseInt(u.defense || u.armor) || null),
        range:   (parseInt(u.range   || u.shoot) || null),
        cost:    u.cost     || u.points || null,
        weapon:  u.weapon   || null,
        weapon_properties: u.weapon_properties || [],
        special: u.special  || u.abilities || [],
        mech:    u.special_mechanics || null,
        ...tagsOf(u),
        isTitan: u.titan    || false,
      }));
      return {
        id: factionId, name: factionData?.name || meta.name || factionId,
        title: meta.name || factionData?.name || factionId,
        color: meta.color || '#888',
        isMonster: isMonster ?? meta.isMonster ?? false,
        isNPC, logoUrl: LOGO_BASE + factionId + '_logo.svg',
        allUnits, summons: summonsOf(factionData), deployIndex: 0,
      };
    }

    // No saved roster: pick a random army that fits the scenario points,
    // instead of putting every unit in the faction file on the table.
    const ARMY_SIZES = [750, 1000, 1500, 2000, 3000];   // choices for a bigger test army

    function trimToPoints(faction, points, data, bigger) {
      if (faction.isMonster && faction.isNPC) {
        // 3 monsters normally; a bigger test army brings more of them
        const many = bigger ? Math.max(3, Math.round(3 * points / 500)) : 3;
        faction.allUnits = [...faction.allUnits].sort(() => Math.random() - 0.5).slice(0, many);
        return faction;
      }
      let spent = 0;
      const bearer = u => (u.special || u.abilities || []).includes('deploy_demesne_marker') ? 0 : 1;
      faction.allUnits = [...faction.allUnits].sort(() => Math.random() - 0.5).sort((a, b) => bearer(a) - bearer(b)).filter(u => {
        const cost = u.cost || 0;
        if (spent + cost > points) return false;
        spent += cost;
        return true;
      });
      if (bigger) spent = addCopies(faction, points, spent, data);
      return faction;
    }

    // One of each unit runs out at about 1200-2000 points, so a bigger test army
    // also takes second copies, within each unit's "1 per so many points" limit.
    function addCopies(faction, points, spent, data) {
      const rules = new Map((data?.units || []).map(u => [u.name, u.composition || {}]));
      const have = {};
      faction.allUnits.forEach(u => { have[u.name] = (have[u.name] || 0) + 1; });
      const limit = u => {
        const c = rules.get(u.name) || {};
        if (c.purchasable === false || c.max_count === 1) return 1;
        if (c.allow_duplicates) return Infinity;
        return c.per_points >= 100 ? Math.max(1, Math.floor(points / c.per_points)) : 1;
      };
      const originals = [...faction.allUnits];
      for (let n = 2; ; n++) {
        const fits = originals.filter(u => u.cost > 0 && spent + u.cost <= points && have[u.name] < limit(u));
        if (!fits.length) return spent;
        const u = fits[Math.floor(Math.random() * fits.length)];
        faction.allUnits.push({ ...u, id: u.id + '_copy' + n });
        have[u.name]++;
        spent += u.cost;
      }
    }

    // Monster Rangers can turn up in a brown hat (his or hers), except these.
    const NO_BROWN_HAT = /monster medic|conjure guard|skull ranger|cargo tiger|brine diver|rattlekite/i;
    const RANGER_LOOKS = [null, 'ranger_brownhat', 'ranger_brownhat_f'];   // null = their own art

    function initUnitStates(faction) {
      if (faction.id === 'monster_rangers') faction.allUnits.forEach(u => {
        if (!NO_BROWN_HAT.test(u.name) && !String(u.id).startsWith('hired_')) u.look = RANGER_LOOKS[Math.floor(Math.random() * RANGER_LOOKS.length)];
      });
      faction.allUnits.forEach(u => {
        const k = unitKey(faction.id, u.id);
        if (!state.unitState[k]) state.unitState[k] = { quality: u.quality, out: false, activated: false, lastRoll: null };
      });
    }

    // ═════════════════════════════════════════════════════════════════════════
    // SPRITE & MAP ASSET LOADING
    // ═════════════════════════════════════════════════════════════════════════

    async function loadTabletop() {
      return new Promise(resolve => {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload  = () => {
          sim.tabletopImg = img;
          console.log('Tabletop loaded: natural size', img.naturalWidth, 'x', img.naturalHeight);
          // If SVG has a non-square natural size, store the aspect ratio
          sim.tabletopAspect = img.naturalWidth > 0 ? img.naturalHeight / img.naturalWidth : 1;
          resolve();
        };
        img.onerror = () => { console.warn('Tabletop picture failed'); resolve(); };
        img.src = GROUND_URL;
      });
    }

    async function loadSpriteAssets() {
      return new Promise((resolve) => {
        // Load sprite JSON
        fetch(SPRITE_JSON_URL + '?t=' + Date.now())
          .then(r => r.json())
          .then(data => {
            sim.spriteData = data;
            // Load sprite sheet image
            const img = new Image();
            img.crossOrigin = 'anonymous';
            img.onload  = () => { sim.spriteSheet = img; console.log('🎨 Sprite sheet loaded'); resolve(); };
            img.onerror = () => { console.warn('⚠️ Sprite sheet failed to load'); resolve(); };
            img.src = SPRITE_SHEET_URL + '?t=' + Date.now();
          })
          .catch(err => { console.warn('⚠️ Sprite JSON failed:', safeErr(err)); resolve(); });
      });
    }

    async function loadTerrainCatalog() {
      if (Object.keys(sim.terrainCatalog).length > 0) return; // already loaded
      try {
        const res  = await fetch(TERRAIN_CATALOG_URL + '?t=' + Date.now());
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const data = await res.json();
        // Build lookup: terrain_type_id -> asset_file
        const list = Array.isArray(data) ? data : (data.terrain_types || data.terrain || data.types || data.catalog || []);
        list.forEach(entry => {
          if (entry.terrain_type_id && entry.asset_file) {
            sim.terrainCatalog[entry.terrain_type_id] = entry.asset_file;
            // Also store full entry for footprint-based sizing
            if (!sim.terrainCatalogFull) sim.terrainCatalogFull = {};
            sim.terrainCatalogFull[entry.terrain_type_id] = entry;
          }
        });
        console.log('📋 Terrain catalog loaded:', Object.keys(sim.terrainCatalog).length, 'entries');
      } catch (e) {
        console.warn('Could not load terrain catalog:', safeErr(e));
      }
    }

    // The table is a diamond. A model's feet sit a little below its position.
    function isOffBoard(x, y) {
      return Math.abs(x - 2048) / 1966 + Math.abs(y + FEET_PX - 2027) / 983 > 0.97;
    }

    // The train art is drawn big next to the buildings. Shrink the cars and keep their wheels on the rails.
    const TRAIN_SIZE = 0.72;
    function shrinkRailCars() {
      sim.mapData.instances.forEach(inst => {
        const entry = sim.terrainCatalogFull?.[inst.terrain_type_id];
        const img = sim.terrainImages[inst.terrain_type_id];
        if (inst.shrunk || entry?.family !== 'westtrains' || !img?.naturalWidth) return;
        const fp = entry.footprint?.size_in;
        const w = (fp?.w ? MAP_SIZE * (fp.w / 48) : img.naturalWidth) * (inst.scale || 1);
        const h = w * img.naturalHeight / img.naturalWidth;
        inst.y -= h * (1 - TRAIN_SIZE) * 0.72;               // the picture hangs from its top edge
        inst.scale = (inst.scale || 1) * TRAIN_SIZE;
        inst.shrunk = true;
      });
    }

    function buildTerrainBlockedMap() {
      // Mark grid squares occupied by impassable terrain
      sim.blockedSquares = new Set();
      sim.cover = [];                                        // where tall pictures hide the ground
      if (!sim.mapData || !sim.mapData.instances) return;
      shrinkRailCars();
      const TABLE_INCHES = 48;
      sim.mapData.instances.forEach(inst => {
        const entry = sim.terrainCatalogFull && sim.terrainCatalogFull[inst.terrain_type_id];
        if (!entry) return;
        // Block unless explicitly marked passable = true
        // Buildings/features with no movement data default to blocking
        const kind     = (entry.kind || '').toLowerCase();
        const passable = entry.movement && entry.movement.is_passable;
        // scatter/area terrain is walkable by default; buildings/features block
        const defaultPassable = (kind === 'scatter' || kind === 'area' || kind === 'hazard');
        if (passable === true || (passable === undefined && defaultPassable)) return;
        // The picture hangs DOWN from inst.x/y, so block the lower part of the picture
        const img = sim.terrainImages[inst.terrain_type_id];
        if (!img || inst.hidden_in_editor) return;
        const fp = entry.footprint && entry.footprint.size_in;
        const w  = fp && fp.w ? MAP_SIZE * (fp.w / 48) * (inst.scale || 1) : img.naturalWidth * (inst.scale || 1);
        const h  = w * img.naturalHeight / Math.max(1, img.naturalWidth);
        const cx = inst.x;
        sim.cover.push({ x: cx, top: MAP_SIZE - inst.y, w: w * 0.45, h: h * 0.9 });
        const base = fp && fp.base;                          // tall things only block at their base
        const cy = MAP_SIZE - inst.y + h * (base ? base.y : 0.65) - FEET_PX;   // where a model's centre would be
        const rx = w * (base ? base.rx : 0.45), ry = h * (base ? base.ry : 0.35);
        for (let gx = Math.floor((cx - rx) / GRID_PX); gx <= Math.floor((cx + rx) / GRID_PX); gx++) {
          for (let gy = Math.floor((cy - ry) / GRID_PX); gy <= Math.floor((cy + ry) / GRID_PX); gy++) {
            const dx = (gx * GRID_PX + GRID_PX / 2 - cx) / rx;
            const dy = (gy * GRID_PX + GRID_PX / 2 - cy) / ry;
            if (dx * dx + dy * dy <= 1) sim.blockedSquares.add(gx + ',' + gy);
          }
        }
      });
      // Close off any little pocket behind terrain, so nobody gets stuck in it
      const open = (x, y) => !sim.blockedSquares.has(x + ',' + y) &&
        !isOffBoard(x * GRID_PX + GRID_PX / 2, y * GRID_PX + GRID_PX / 2);
      const size = Math.floor(MAP_SIZE / GRID_PX);
      const seen = new Set();
      const areas = [];
      for (let sx = 0; sx < size; sx++) {
        for (let sy = 0; sy < size; sy++) {
          if (seen.has(sx + ',' + sy) || !open(sx, sy)) continue;
          const area = [[sx, sy]];
          seen.add(sx + ',' + sy);
          for (let i = 0; i < area.length; i++) {
            for (let dx = -1; dx <= 1; dx++) {
              for (let dy = -1; dy <= 1; dy++) {
                const x = area[i][0] + dx, y = area[i][1] + dy;
                if (!seen.has(x + ',' + y) && open(x, y)) { seen.add(x + ',' + y); area.push([x, y]); }
              }
            }
          }
          areas.push(area);
        }
      }
      areas.sort((m, n) => n.length - m.length).slice(1)
        .forEach(area => area.forEach(([x, y]) => sim.blockedSquares.add(x + ',' + y)));
      console.log('Terrain blocked squares:', sim.blockedSquares.size);
    }

    function isSquareBlocked(canvasX, canvasY, excludeKey) {
      const gx = Math.floor(canvasX / GRID_PX);
      const gy = Math.floor(canvasY / GRID_PX);
      if (isOffBoard(gx * GRID_PX + GRID_PX / 2, gy * GRID_PX + GRID_PX / 2)) return true;
      // Terrain blocking
      if (sim.blockedSquares && sim.blockedSquares.has(gx + ',' + gy)) return true;
      // Also check adjacent rounding variant
      const gx2 = Math.round(canvasX / GRID_PX), gy2 = Math.round(canvasY / GRID_PX);
      if (sim.blockedSquares && gx2 !== gx && sim.blockedSquares.has(gx2 + ',' + gy)) return true;
      if (sim.blockedSquares && gy2 !== gy && sim.blockedSquares.has(gx + ',' + gy2)) return true;
      if (isDeep(gx, gy)) return true;
      // Unit blocking — can't share a square with another unit
      for (const [k, pos] of Object.entries(sim.unitPositions)) {
        if (!pos || pos.status === 'routed' || pos.staged) continue;
        if (k === excludeKey) continue;
        // Use floor to match terrain grid key convention
        const ugx = Math.floor((pos.targetX ?? pos.x) / GRID_PX);
        const ugy = Math.floor((pos.targetY ?? pos.y) / GRID_PX);
        if (ugx === gx && ugy === gy) return true;
      }
      return false;
    }

    function preloadTerrainImages() {
      if (!sim.mapData || !sim.mapData.instances) return Promise.resolve();
      const ids = [...new Set(sim.mapData.instances.map(i => i.terrain_type_id))];
      return Promise.all(ids.map(id => new Promise(resolve => {
        if (sim.terrainImages[id]) return resolve();
        // Look up the real filename from the catalog, fall back to id.png
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload  = () => { sim.terrainImages[id] = img;  resolve(); };
        img.onerror = () => { sim.terrainImages[id] = null; resolve(); };
        img.src = TERRAIN_BASE + (sim.terrainCatalog[id] || (id + '.png'));
      })));
    }

    // ═════════════════════════════════════════════════════════════════════════
    // DEPLOYMENT ENGINE
    // ═════════════════════════════════════════════════════════════════════════

    function assignFactionZones() {
      const nonMonsters = state.factions.filter(f => !f.isMonster);
      const monsters    = state.factions.filter(f => f.isMonster);

      // Shuffle zone assignments
      const zones = [...ZONE_DEFS];
      for (let i = zones.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [zones[i], zones[j]] = [zones[j], zones[i]];
      }

      nonMonsters.forEach((f, i) => {
        sim.factionZones[f.id] = zones[i % zones.length];
      });

      // Monsters always deploy from center, queued
      monsters.forEach(f => {
        sim.factionZones[f.id] = MONSTER_ZONE;
      });
    }

    function randomInRange(min, max) {
      return min + Math.random() * (max - min);
    }

    function deployAllFactions() {
      assignFactionZones();
      state.factions.forEach(faction => {
        const zone = sim.factionZones[faction.id] || MONSTER_ZONE;
        const units = faction.allUnits;

        if (faction.isMonster) {
          // Monsters deploy in the center zone from the start -- visible with icons
          const usedSquares = new Set();
          units.forEach(u => {
            const k = unitKey(faction.id, u.id);
            let mx, my, sq, attempts = 0;
            do {
              mx = MONSTER_ZONE.xMin + Math.random() * (MONSTER_ZONE.xMax - MONSTER_ZONE.xMin);
              my = MONSTER_ZONE.yMin + Math.random() * (MONSTER_ZONE.yMax - MONSTER_ZONE.yMin);
              mx = Math.round(mx / GRID_PX) * GRID_PX + GRID_PX / 2;
              my = Math.round(my / GRID_PX) * GRID_PX + GRID_PX / 2;
              sq = mx + ',' + my;
              attempts++;
            } while (usedSquares.has(sq) && attempts < 200);
            usedSquares.add(sq);
            const cv = mapToCanvas(mx, my);
            const at = freeSpot(cv.cx, cv.cy);   // not inside a building
            sim.unitPositions[k] = {
              x: at.x, y: at.y,
              mapX: at.x, mapY: MAP_SIZE - at.y,
              animName: 'idle', frameIdx: 0, frameTimer: 0,
              vx: 0, vy: 0, status: 'idle',
            };
          });
          return;
        }

        // Line units evenly along their diamond edge
        // Each zone defines a start and end point on the diamond perimeter
        const edgeLine = ZONE_EDGE_LINES[zone.key] || null;
        const unitCount = units.length;
        units.forEach((u, i) => {
          const k = unitKey(faction.id, u.id);
          let mx, my;
          if (edgeLine) {
            // Space evenly along the edge, inset slightly from each end
            const t0 = 0.06, t1 = 0.94;
            const t = unitCount === 1 ? 0.5 : t0 + (t1 - t0) * (i / (unitCount - 1));
            mx = edgeLine.x1 + (edgeLine.x2 - edgeLine.x1) * t;
            my = edgeLine.y1 + (edgeLine.y2 - edgeLine.y1) * t;
          } else {
            // Fallback: zone center
            mx = (zone.xMin + zone.xMax) / 2;
            my = (zone.yMin + zone.yMax) / 2;
          }
          // Snap to grid
          mx = Math.round(mx / GRID_PX) * GRID_PX + GRID_PX / 2;
          my = Math.round(my / GRID_PX) * GRID_PX + GRID_PX / 2;
          let cv = mapToCanvas(mx, my);
          if (groundAt(cv.cx, cv.cy + FEET_PX) === 'water') {       // never start in the river
            const dry = freeSpot(cv.cx, cv.cy);
            cv = { cx: dry.x, cy: dry.y };
          }
          // Units start ON their edge line (visible, like the mockup)
          // staged=true means they don't block or fight yet
          // onTableX/onTableY is where they MOVE TO when activated
          // For now the edge canvas position IS their starting position
          sim.unitPositions[k] = {
            x: cv.cx, y: cv.cy,                // visible on edge
            targetX: undefined, targetY: undefined,
            mapX: mx, mapY: my,
            onTableX: cv.cx, onTableY: cv.cy,  // same — they're already on edge
            staged: true,                       // not yet in play
            animName: 'idle', frameIdx: 0, frameTimer: 0,
            vx: 0, vy: 0, status: 'idle',
          };
        });
      });
      simLog(`[Deploy] All factions deployed to their zones.`, 'deploy');
    }

    function spawnNextMonster(monsterFaction) {
      // Pop next monster from queue and place in center
      const nextKey = sim.monsterQueue.shift();
      if (!nextKey) return;
      const center = MONSTER_ZONE;
      sim.unitPositions[nextKey] = {
        x: randomInRange(center.xMin, center.xMax),
        y: randomInRange(center.yMin, center.yMax),
        animName: 'idle', frameIdx: 0, frameTimer: 0,
        vx: 0, vy: 0, status: 'idle',
      };
      const [fid, uid] = nextKey.split('::');
      const faction = getFactionById(fid);
      const unit    = getUnitById(faction, uid);
      simLog(`💀 ${unit?.name || 'Monster'} emerges from the center!`, 'monster');
    }

    // ═════════════════════════════════════════════════════════════════════════
    // NOISE & MONSTER PRESSURE (mirrors turn counter)
    // ═════════════════════════════════════════════════════════════════════════

    let _monsterPool = [];

    async function loadMonsterPool() {
      if (_monsterPool.length > 0) return;
      try {
        const meta = FACTION_META['monsters'];
        if (!meta) return;
        const res  = await fetch(FACTION_LOADER_BASE + meta.file + '?t=' + Date.now());
        if (!res.ok) return;
        const data = safeParseJson(await res.text());
        _monsterPool = (data?.units || []).map((u, i) => ({
          id: u.id || `m_${i}`, name: u.name || `Monster ${i+1}`, lore: u.lore || null,
          quality: u.quality || 4, move: u.move || 6,
          defense: u.defense || null, range: u.range || null,
          special: u.special || u.abilities || [], isTitan: u.titan || false,
        }));
        console.log('🐉 Monster pool:', _monsterPool.length, 'types');
      } catch (e) { console.warn('Could not load monster pool:', safeErr(e)); }
    }

    function pickEncounterMonster() {
      const pool = _monsterPool.length > 0 ? _monsterPool : FALLBACK_MONSTERS;
      const last = state._lastMonsterTriggered || '';
      const candidates = pool.filter(m => m.id !== last);
      const chosen = candidates.length > 0 ? candidates : pool;
      return chosen[Math.floor(Math.random() * chosen.length)];
    }

    function addNoise(amount, label) {
      state.noiseLevel += amount;
      // Don't log noise — game tracks it silently
      checkMonsterTrigger();
      refreshNoiseBars();
    }

    function refreshNoiseBars() {
      const noiseEl = document.getElementById('cc-sim-noise-fill');
      const noiseValEl = document.getElementById('cc-sim-noise-val');
      if (noiseEl) {
        const pct   = Math.min(100, Math.round((state.noiseLevel / state.noiseThreshold) * 100));
        const color = pct >= 80 ? '#ef5350' : pct >= 50 ? '#ffd600' : '#4caf50';
        noiseEl.style.width = pct + '%';
        noiseEl.style.background = color;
      }
      if (noiseValEl) noiseValEl.textContent = state.noiseLevel + ' / ' + state.noiseThreshold;
    }

    function checkMonsterTrigger() {
      if (state.noiseLevel < state.noiseThreshold) return;
      if (state.lastEncounterRound === state.round) return;   // at most one new monster a round
      const monsterDef = pickEncounterMonster();
      if (!monsterDef) return;

      state._lastMonsterTriggered = monsterDef.id;
      state.lastEncounterRound = state.round;
      state.monstersTriggered++;
      state.noiseLevel = 0; // reset fully after trigger to prevent chained encounters
      simLog(`🔥 Encounter! ${monsterDef.name} approaches!`, 'monster');

      const mGX = Math.round((MONSTER_ZONE.xMin + MONSTER_ZONE.xMax) / 2 / GRID_PX) + Math.floor(Math.random() * 4) - 2;
      const mGY = Math.round((MONSTER_ZONE.yMin + MONSTER_ZONE.yMax) / 2 / GRID_PX) + Math.floor(Math.random() * 4) - 2;
      placeMonster(monsterDef, freeSpot(mGX * GRID_PX + GRID_PX / 2, mGY * GRID_PX + GRID_PX / 2));
      showMonsterAlert(monsterDef);
    }

    function placeMonster(monsterDef, at) {
      state.monstersSpawned = (state.monstersSpawned || 0) + 1;
      const instanceId = `${monsterDef.id}_enc${state.monstersSpawned}`;
      const unit = Object.assign({}, monsterDef, { id: instanceId });
      let monsterFaction = state.factions.find(f => f.isMonster);
      if (!monsterFaction) {
        monsterFaction = {
          id: 'encounters', name: 'Encounters', color: '#ef5350',
          isMonster: true, isNPC: true, logoUrl: LOGO_BASE + 'monsters_logo.svg',
          allUnits: [], deployIndex: 0,
        };
        state.factions.push(monsterFaction);
        sim.factionZones['encounters'] = MONSTER_ZONE;
      }
      monsterFaction.allUnits.push(unit);
      state.unitState[unitKey(monsterFaction.id, unit.id)] = { quality: unit.quality, out: false, activated: false, lastRoll: null };

      sim.unitPositions[unitKey(monsterFaction.id, unit.id)] = {
        x: at.x,
        y: at.y,
        animName: 'idle', frameIdx: 0, frameTimer: 0,
        vx: 0, vy: 0, status: 'idle',
      };

      // Insert into queue after current unit
      state.queue.splice(state.queueIndex + 1, 0, { factionId: monsterFaction.id, unitId: unit.id });
      playFx('arcane_portal', unitKey(monsterFaction.id, unit.id));
      return unitKey(monsterFaction.id, unit.id);
    }

    // ── SKY: a caustic storm or nightfall changes how the table looks ──────
    // A scenario with Storm or Night in its name has it all game. Early dark (a
    // Canyon Event) brings night for a while. Caustic storms depend on the region:
    // see planStorm().
    const SKY_EVENTS = { nightfall: 'night' };

    // Each named location has its own Coffin Cough chance (170_named_locations).
    // Danger above 3 adds 5% a step. Roll once per game; a hit picks the round.
    async function planStorm() {
      state.stormRound = null;
      const scn = state.scenarioSave || {};
      const here = scn.location || scn.loc_profile || {};
      let chance = 0.10;
      try {
        const res = await fetch(RAW_BASE + 'data/src/170_named_locations.json?t=' + Date.now());
        const list = (await res.json()).locations || [];
        const found = list.find(l => l.id === here.id || l.name === here.name);
        if (found && found.coffinCoughChance != null) chance = found.coffinCoughChance;
      } catch (e) { console.warn('No location list for the storm chance:', safeErr(e)); }
      chance = Math.min(0.95, chance + Math.max(0, (scn.danger_rating || 3) - 3) * 0.05);
      if (Math.random() < chance) state.stormRound = 2 + Math.floor(Math.random() * 4);
      simLog('Caustic storm chance here: ' + Math.round(chance * 100) + '%.', 'event');
    }
    function currentSky() {
      if (state.sky && state.round <= state.sky.until) return state.sky.kind;
      if (/storm/i.test(state.scenarioName || '')) return 'storm';
      if (/night/i.test(state.scenarioName || '')) return 'night';
      return null;
    }

    // ── SCATTER: little plants, rocks and bones (decoration only) ──────────
    // name: the most that can show up. Each game picks its own number (maybe none).
    // Art: assets/sprites/scatter/<name>.png. Tall cacti are real terrain, placed on maps.
    const SCATTER = { grass_tufts: 3, grass_row: 2, dry_grass: 3, dry_grasses: 2, scrub: 2, green_scrub: 2, twig: 2, dead_brush: 2,
                      prickly: 2, prickly_big: 1, yucca: 2, agave: 1, barrel_cactus: 2, tumbleweed_small: 2,
                      pebbles: 3, stones: 3, loose_stones: 2, sandstone: 3, flatstone: 1, rock: 2, boulders: 1,
                      skull_cow_l: 1, skull_cow_r: 1, skull_l: 1, skull_r: 1,
                      bones_crossed: 1, bones_long: 1, bones_ribs: 1, bones_bits: 1, bones_pile: 1, wheel: 1, signpost: 1, crate: 2 };
    const SCATTER_PX = 6.4;   // same pixel size as the ground
    const scatterImages = {};

    // Most scatter gathers at the feet of the rocks and buildings, the rest lies in the open
    function scatterSpot(homes) {
      if (homes.length && Math.random() < 0.65) {
        const h = homes[Math.floor(Math.random() * homes.length)];
        return [h.x + (Math.random() - 0.5) * h.w * 1.2, h.base + Math.random() * 200 - 70];
      }
      return [100 + Math.random() * 3896, 1100 + Math.random() * 1860];
    }

    function placeScatter() {
      sim.scatter = [];
      const homes = (sim.mapData?.instances || []).map(i => {
        const type = (sim.terrainCatalogFull || {})[i.terrain_type_id];
        const w = MAP_SIZE * ((type?.footprint?.size_in?.w || 6) / 48) * (i.scale || 1);
        return { x: i.x, w, base: MAP_SIZE - i.y + w * 0.65 };
      });
      Object.entries(SCATTER).forEach(([name, most]) => {
        const count = Math.floor(Math.random() * (most + 1));
        if (!scatterImages[name]) {
          const img = scatterImages[name] = new Image();
          img.crossOrigin = 'anonymous';
          img.src = SHEET_BASE + 'scatter/' + name + '.png';
        }
        for (let placed = 0, tries = 0; placed < count && tries < 200; tries++) {
          const [x, y] = scatterSpot(homes);                                     // y = its base
          if (Math.abs(x - 2048) / 1966 + Math.abs(y - 2028) / 983 > 0.93) continue;       // on the table
          if (sim.blockedSquares?.has(Math.floor(x / GRID_PX) + ',' + Math.floor((y - FEET_PX) / GRID_PX))) continue;   // not in a building
          if (groundAt(x, y) || sim.mapData?.onRail?.(x, y)) continue;                  // not in the river or on rails
          if (sim.scatter.some(o => Math.hypot(o.x - x, (o.y - y) * 2) < 90)) continue;     // may cluster, not overlap
          sim.scatter.push({ name, x, y });
          placed++;
        }
      });
      sim.scatter.sort((a, b) => a.y - b.y);
    }

    // Flat see-through shadow under a crate or can, falling down and right (light is upper left)
    function itemShadow(ctx, x, y, w) {
      ctx.save();
      ctx.fillStyle = 'rgba(44,20,14,0.4)';
      ctx.beginPath(); ctx.ellipse(x + w * 0.18, y, w * 0.55, w * 0.2, -0.2, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }

    function drawScatter(ctx) {
      ctx.save();
      ctx.imageSmoothingEnabled = false;
      (sim.scatter || []).forEach(o => {
        const img = scatterImages[o.name];
        const size = (img?.naturalWidth || 32) * SCATTER_PX;                     // one art pixel = one table pixel
        // the art sits about 2 pixels above the bottom of its frame
        if (img?.complete && img.naturalWidth) {
          if (/crate|barrel/i.test(o.name)) itemShadow(ctx, o.x, o.y - size * 0.16, size * 0.8);
          ctx.drawImage(img, o.x - size / 2, o.y - size * 0.92, size, size);
        }
      });
      ctx.restore();
    }

    function drawSky(ctx, time) {
      const sky = currentSky();
      if (!sky) return;
      ctx.save();
      ctx.globalCompositeOperation = 'source-atop';   // only tints what is already drawn
      ctx.fillStyle = sky === 'night' ? 'rgba(6,28,84,0.6)' : 'rgba(48,132,44,0.44)';
      ctx.fillRect(0, 0, MAP_SIZE, MAP_SIZE);
      if (sky === 'storm') {
        // drifting clouds of bad air, then slanted caustic rain
        ctx.fillStyle = 'rgba(178,205,70,0.13)';
        for (let i = 0; i < 9; i++) {
          const x = (i * 977 + time * 0.12) % (MAP_SIZE + 800) - 400, y = 1150 + (i * 613) % 1800;
          ctx.beginPath(); ctx.ellipse(x, y, 420, 150, 0, 0, Math.PI * 2); ctx.fill();
        }
        ctx.fillStyle = 'rgba(214,240,120,0.55)';
        for (let i = 0; i < 260; i++) {
          const y = (i * 383 + time * 1.4) % MAP_SIZE, x = (i * 1117 + MAP_SIZE - y * 0.35) % MAP_SIZE;
          for (let k = 0; k < 4; k++) ctx.fillRect(x - k * 8, y + k * 16, 8, 16);
        }
      }
      ctx.restore();
    }

    function rollCanyonEvent() {
      if (Math.random() > (state.round >= 3 ? 0.5 : 0.33)) return null;
      const ev = CANYON_EVENTS[Math.floor(Math.random() * CANYON_EVENTS.length)];
      state.lastEventRound = state.round;
      if (SKY_EVENTS[ev.id]) state.sky = { kind: SKY_EVENTS[ev.id], until: state.round + 1 };
      if (ev.id === 'canyon_echo') addNoise(2, 'Canyon Echo');
      if (ev.id === 'silence')     addNoise(3, 'Unnatural Silence');
      simLog(`[Event] ${ev.text}`, 'event');
      return ev;
    }

    // ═════════════════════════════════════════════════════════════════════════
    // CANVAS RENDERER
    // ═════════════════════════════════════════════════════════════════════════

    function initCanvas() {
      const wrap = document.getElementById('cc-sim-map-wrap');
      if (!wrap) return;

      const canvas = document.createElement('canvas');
      canvas.id = 'cc-sim-canvas';
      canvas.className = 'cc-sim-canvas';
      wrap.insertBefore(canvas, wrap.firstChild);   // under the log and badges
      sim.canvas = canvas;
      sim.ctx    = canvas.getContext('2d');

      // Fit canvas to container
      function resizeCanvas() {
        canvas.width  = wrap.clientWidth  || 800;
        canvas.height = wrap.clientHeight || 600;
        // SVG viewBox is 2000x1060. Diamond spans ~3932w x 3772h in map coords.
        // Fit the full diamond into the viewport.
        fitTable();
      }
      resizeCanvas();
      window.addEventListener('resize', resizeCanvas);

      // Pan with mouse drag
      // Map is static — no panning. Only hover detection.
      canvas.addEventListener('mousemove', e => {
        const rect = canvas.getBoundingClientRect();
        const mx = (e.clientX - rect.left - sim.viewX) / sim.viewScale;
        const my = (e.clientY - rect.top  - sim.viewY) / sim.viewScale;
        detectHoveredUnit(mx, my);
      });

      // Scroll to zoom
      canvas.addEventListener('wheel', e => {
        e.preventDefault();
        const rect   = canvas.getBoundingClientRect();
        const mouseX = e.clientX - rect.left;
        const mouseY = e.clientY - rect.top;
        // a little zoom for a little scroll (trackpads send many small ones)
        zoomAt(mouseX, mouseY, Math.exp(-Math.max(-100, Math.min(100, e.deltaY)) * 0.0022));
      }, { passive: false });

      // Double-click empty ground: whole table, centred
      canvas.addEventListener('dblclick', () => window.CC_SIM.zoomFit());
      window.addEventListener('mouseup', () => { sim.isDragging = false; wrap.classList.remove('is-dragging'); });

      // Touch: pinch to zoom only (no pan)

      // ── Solo mode drag handlers ──────────────────────────────────────────
      canvas.addEventListener('mousedown', e => {
        const rect = canvas.getBoundingClientRect();
        const mx   = (e.clientX - rect.left - sim.viewX) / sim.viewScale;
        const my   = (e.clientY - rect.top  - sim.viewY) / sim.viewScale;

        // Check if clicking a solo unit
        if (sim.soloWaiting && sim.soloFactionId && !sim.soloMovedThisTurn) {
          const HIT = SPRITE_DRAW_SIZE / 2 + 10;
          for (const [key, pos] of Object.entries(sim.unitPositions)) {
            if (!pos || pos.status === 'routed') continue;
            const [fid] = key.split('::');
            if (fid !== sim.soloFactionId) continue;
            const cur = currentQueueItem();
            if (!cur || cur.factionId + '::' + cur.unitId !== key) continue;
            if (Math.abs(pos.x - mx) < HIT && Math.abs(pos.y - my) < HIT) {
              // Start dragging this solo unit
              sim.dragUnit   = key;
              sim.dragStartX = pos.x;
              sim.dragStartY = pos.y;
              sim.rulerActive = true;
              const unit = getUnitById(getFactionById(fid), cur.unitId);
              sim.rulerMax = unit ? unit.move || 6 : 6;  // in table inches
              sim.isDragging = false; // don't pan
              e.stopPropagation();
              return;
            }
          }
        }

        // Otherwise pan
        sim.panning = sim._justDragged = false;
        sim.isDragging = true;
        sim.dragLast   = { x: e.clientX, y: e.clientY };
        wrap.classList.add('is-dragging');
      }, true);

      canvas.addEventListener('mousemove', e => {
        const rect = canvas.getBoundingClientRect();
        const mx   = (e.clientX - rect.left - sim.viewX) / sim.viewScale;
        const my   = (e.clientY - rect.top  - sim.viewY) / sim.viewScale;

        if (sim.dragUnit) {
          const pos = sim.unitPositions[sim.dragUnit];
          if (pos) {
            // Snap target to nearest grid square centre
            const snapX = Math.round(mx / GRID_PX) * GRID_PX + GRID_PX / 2;
            const snapY = Math.round(my / GRID_PX) * GRID_PX + GRID_PX / 2;
            const dx    = snapX - sim.dragStartX;
            const dy    = snapY - sim.dragStartY;
            const inches = Math.round(tableInches(sim.dragStartX, sim.dragStartY, snapX, snapY));
            const maxIn  = sim.rulerMax;
            sim.rulerDist = inches;
            const destBlocked = isSquareBlocked(snapX, snapY, sim.dragUnit || '');
            if (inches <= maxIn && !destBlocked) {
              pos.x = snapX;
              pos.y = snapY;
            } else if (!destBlocked) {
              // Clamp: move along the same line, only as far as allowed
              const ratio = maxIn / Math.max(1, inches);
              const nx = sim.dragStartX + Math.round(dx * ratio / GRID_PX) * GRID_PX;
              const ny = sim.dragStartY + Math.round(dy * ratio / GRID_PX) * GRID_PX;
              if (!isSquareBlocked(nx, ny, sim.dragUnit)) { pos.x = nx; pos.y = ny; }
            }
            // If destBlocked, pos stays at last valid position
            const rulerEl = document.getElementById('cc-sim-ruler-hud');
            if (rulerEl) {
              rulerEl.textContent = Math.min(inches, maxIn) + '" used / ' + maxIn + '" max';
              rulerEl.classList.add('visible');
            }
          }
          return;
        }

        if (sim.isDragging && sim.dragLast && e.buttons === 1) {       // slide the table
          const dx = e.clientX - sim.dragLast.x, dy = e.clientY - sim.dragLast.y;
          if (!sim.panning && Math.hypot(dx, dy) < 5) return;          // a shaky click is still a click
          sim.panning = sim._justDragged = true;
          sim.viewX += dx; sim.viewY += dy;
          sim.dragLast = { x: e.clientX, y: e.clientY };
          keepTableInView();
        }
      }, true);

      canvas.addEventListener('mouseup', e => {
        if (sim.dragUnit) {
          const pos = sim.unitPositions[sim.dragUnit];
          const _movedKey = sim.dragUnit;
          // Check if unit actually moved (more than half a grid square)
          const reallyMoved = pos && (
            Math.abs(pos.x - sim.dragStartX) > GRID_PX * 0.5 ||
            Math.abs(pos.y - sim.dragStartY) > GRID_PX * 0.5
          );
          if (pos) {
            pos.x = Math.round((pos.x - GRID_PX/2) / GRID_PX) * GRID_PX + GRID_PX / 2;
            pos.y = Math.round((pos.y - GRID_PX/2) / GRID_PX) * GRID_PX + GRID_PX / 2;
            pos.status = 'idle';
          }
          sim.dragUnit      = null;
          sim.rulerActive   = false;
          sim.rulerDist     = 0;
          const rulerEl = document.getElementById('cc-sim-ruler-hud');
          if (rulerEl) rulerEl.classList.remove('visible');
          if (reallyMoved) {
            // Unit moved — show action menu
            sim.soloMovedThisTurn = true;
            setTimeout(() => window.CC_SIM.showSoloActionMenu(_movedKey || ''), 200);
          }
          // If not moved (just a tap/click) — do nothing, let click handler open inspector
          return;
        }
        sim.isDragging = false;
        sim.dragLast   = null;
        wrap.classList.remove('is-dragging');
      }, true);

      // Click any unit sprite to open inspector panel
      canvas.addEventListener('click', e => {
        // Don't trigger if we just finished a drag
        if (sim._justDragged) { sim._justDragged = false; return; }
        const rect = canvas.getBoundingClientRect();
        const mx = (e.clientX - rect.left - sim.viewX) / sim.viewScale;
        const my = (e.clientY - rect.top  - sim.viewY) / sim.viewScale;
        const HIT = SPRITE_DRAW_SIZE / 2 + 10;
        let best = null, bestDist = HIT;
        for (const [key, pos] of Object.entries(sim.unitPositions)) {
          if (!pos || pos.status === 'routed') continue;
          const f = fighter(key);
          let up = 0;
          if (f?.skills.has('flying')) {
            const art = getSheet(f.unit);
            up = (art ? SPRITE_DRAW_SIZE * mapSpriteScale * sheetScale(art) : SPRITE_DRAW_SIZE) * 1.0;   // same height as the drawing
          }
          const d = Math.min(Math.max(Math.abs(pos.x - mx), Math.abs(pos.y - my)),
            up ? Math.max(Math.abs(pos.x - mx), Math.abs(pos.y - up - my)) : Infinity);
          if (d < bestDist) { best = key; bestDist = d; }
        }
        if (best) window.CC_SIM.showUnitInspector(best);
      });

      // Start render loop
      if (sim.animFrameId) cancelAnimationFrame(sim.animFrameId);
      sim.animFrameId = requestAnimationFrame(renderLoop);
    }

    function destroyCanvas() {
      if (sim.animFrameId) { cancelAnimationFrame(sim.animFrameId); sim.animFrameId = null; }
      const canvas = document.getElementById('cc-sim-canvas');
      if (canvas) canvas.remove();
      sim.canvas = null; sim.ctx = null;
    }

    function detectHoveredUnit(mx, my) {
      const HIT = SPRITE_DRAW_SIZE / 2 + 8;
      let found = null;
      for (const [key, pos] of Object.entries(sim.unitPositions)) {
        if (!pos || pos.status === 'routed') continue;
        if (Math.abs(pos.x - mx) < HIT && Math.abs(pos.y - my) < HIT) {
          found = key; break;
        }
      }
      sim.hoveredUnit = found;
    }

    // ─────────────────────────────────────────────────────────────────────────
    // RENDER LOOP
    // ─────────────────────────────────────────────────────────────────────────

    function smoothCameraToUnit(key) {
      // Camera is now static — no auto-follow
      // Users pan manually
    }

    function tickCamera() {
      // Camera is static — no auto-pan
    }

    function tickUnitSlides() {
      // Lerp all units toward their targetX/targetY with easing
      const SLIDE_SPEED = 0.18;
      Object.values(sim.unitPositions).forEach(pos => {
        if (!pos) return;
        if (pos.targetX === undefined || pos.targetY === undefined) return;
        const dx = pos.targetX - pos.x;
        const dy = pos.targetY - pos.y;
        if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) {
          pos.x = pos.targetX;
          pos.y = pos.targetY;
          pos.targetX = undefined;
          pos.targetY = undefined;
          if (pos.status === 'moving') pos.status = 'idle';
        } else {
          pos.x += dx * SLIDE_SPEED;
          pos.y += dy * SLIDE_SPEED;
          pos.status = 'moving';
        }
      });
    }

    function renderLoop(timestamp) {
      if (_destroyed || !sim.canvas || !sim.ctx) return;

      tickCamera();
      tickUnitSlides();

      const canvas = sim.canvas;
      const ctx    = sim.ctx;
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      ctx.save();
      ctx.translate(sim.viewX, sim.viewY);
      ctx.scale(sim.viewScale, sim.viewScale);

      drawBackground(ctx);
      drawSurround(ctx);
      if (sim.groundLayer) drawRiverPart(ctx, sim.groundLayer.flow[sim.groundLayer.frame(timestamp)]);
      ctx.save();
      playAreaPath(ctx);
      ctx.clip();
      drawTable(ctx);
      drawGroundLayer(ctx, timestamp);
      drawDemesneGround(ctx);
      drawScatter(ctx);
      drawTerrain(ctx);
      ctx.restore();
      drawRuler(ctx);
      drawObjectives(ctx);
      drawDemesne(ctx);
      drawSludge(ctx);
      drawMaterials(ctx);
      drawUnits(ctx, timestamp);
      if (sim.groundLayer) drawRiverPart(ctx, sim.groundLayer.front);
      drawCarried(ctx);
      drawGlows(ctx);
      drawSky(ctx, timestamp);
      drawFx(ctx, performance.now());

      ctx.restore();

      // Objective labels in screen space (small, always readable)
      if (state.objectives && state.objectives.length) {
        const savedT = ctx.getTransform ? ctx.getTransform() : null;
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.font = 'bold 10px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        state.objectives.forEach(obj => {
          if (obj.gone || obj.carrier || obj.truck || itemArt(obj)) return;
          const scx = obj.x * sim.viewScale + sim.viewX;
          const scy = (MAP_SIZE - obj.y) * sim.viewScale + sim.viewY;
          const label = (obj.label || '').slice(0, 12);
          const tw = ctx.measureText(label).width + 10;
          ctx.fillStyle = 'rgba(0,0,0,0.75)';
          ctx.fillRect(scx - tw/2, scy + 14, tw, 16);
          ctx.fillStyle = '#ffd600';
          ctx.fillText(label, scx, scy + 22);
        });
        if (savedT) ctx.setTransform(savedT);
      }

      if (sim.hoveredUnit) drawTooltip(ctx, canvas);

      sim.animFrameId = requestAnimationFrame(renderLoop);
    }

    function drawObjectives(ctx) {
      if (!state.objectives || !state.objectives.length) return;
      state.objectives.forEach(obj => {
        if (obj.gone) return;
        const holder = obj.carrier && sim.unitPositions[obj.carrier];
        if (holder && obj.truck) {
          const dx = holder.x - obj.x, dy = holder.y - (MAP_SIZE - obj.y);
          if (Math.hypot(dx, dy) > 0.5) obj.facing = truckFacing(dx, dy);
        }
        if (holder) { obj.x = holder.x; obj.y = MAP_SIZE - holder.y; }
        // Convert map coords to canvas (objectives use Leaflet map coords)
        const cx = obj.x;
        const cy = MAP_SIZE - obj.y;
        const r  = GRID_PX * 1.2;
        ctx.save();
        // Things with a picture glow instead of wearing a ring and a name
        if (!holder && (obj.truck || itemArt(obj))) drawGlow(ctx, obj, isQuiet(obj) ? 0.3 : 1);
        else {
        ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2);
        const owner = obj.controlled_by || (obj.truck && obj.carrier ? obj.carrier.split('::')[0] : null);
        ctx.strokeStyle = owner ? ((getFactionById(owner) || {}).color || '#ffd600') : 'rgba(255,214,0,0.6)';
        ctx.lineWidth = 3;
        ctx.setLineDash([6, 4]);
        ctx.stroke();
        ctx.setLineDash([]);
        }
        if (obj.truck) {
          const s = SPRITE_DRAW_SIZE * mapSpriteScale;
          ctx.fillStyle = 'rgba(44,20,14,0.4)';
          ctx.beginPath(); ctx.ellipse(cx + s * 0.25, cy + s * 0.65, s * 0.95, s * 0.3, -0.2, 0, Math.PI * 2); ctx.fill();
          if (drawTokenArt(ctx, 'cargo_truck', cx, cy, 1, obj.facing)) { ctx.restore(); return; }
        }
        const art = itemArt(obj);
        if (art && !holder && art[0] !== 'magic_circle') {
          const s = SPRITE_DRAW_SIZE * mapSpriteScale, px = s / 16, feet = ART_FEET[art[0]];
          if (feet) itemShadow(ctx, cx - feet[1] * px * 0.1, cy + (feet[0] - 9.5) * px, feet[1] * px * 0.8);
          else itemShadow(ctx, cx, cy + s * 0.34, s * 0.8);
        }
        if (art && (holder || drawTokenArt(ctx, art[0], cx, cy))) { ctx.restore(); return; }
        // Flag pole
        ctx.strokeStyle = '#ffd600'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx, cy - r * 1.8); ctx.stroke();
        // Flag triangle
        ctx.fillStyle = obj.controlled_by
          ? ((getFactionById(obj.controlled_by) || {}).color || '#ffd600')
          : '#ffd600';
        ctx.beginPath();
        ctx.moveTo(cx, cy - r * 1.8);
        ctx.lineTo(cx + r * 0.9, cy - r * 1.4);
        ctx.lineTo(cx, cy - r);
        ctx.closePath(); ctx.fill();
        ctx.restore();
        // Label drawn in screen space so it's always readable
        // (must be outside the save/restore to use setTransform)
      });
    }

    // Soft pulsing light. Gold, or the owner's colour once someone holds it.
    function drawGlow(ctx, obj, strength) {
      const owner = obj.controlled_by || (obj.truck && obj.carrier ? obj.carrier.split('::')[0] : null);
      const hex = (owner && (getFactionById(owner) || {}).color) || '#ffd600';
      const clear = /^#[0-9a-f]{6}$/i.test(hex) ? hex : '#ffd600';
      const pulse = 0.75 + 0.25 * Math.sin(performance.now() / 380);
      const r = GRID_PX * (obj.truck ? 2.6 : 1.5);
      const x = obj.x, y = MAP_SIZE - obj.y;
      const light = ctx.createRadialGradient(x, y, 0, x, y, r);
      light.addColorStop(0, clear);
      light.addColorStop(1, clear + '00');
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = pulse * strength;
      ctx.fillStyle = light;
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }

    // Drawn again over the models, so a crowd can't hide the truck or a fuel can
    function drawGlows(ctx) {
      (state.objectives || []).filter(o => !o.gone && !o.carrier && itemArt(o) && !isQuiet(o)).concat(
        (state.objectives || []).filter(o => !o.gone && o.truck)).forEach(o => drawGlow(ctx, o, 0.3));
    }

    function drawRuler(ctx) {
      if (!sim.rulerActive || !sim.dragUnit) return;
      const pos = sim.unitPositions[sim.dragUnit];
      if (!pos) return;
      // Line from drag start to current pos
      ctx.save();
      ctx.strokeStyle = '#ffd600';
      ctx.lineWidth   = 2;
      ctx.setLineDash([8, 4]);
      ctx.beginPath();
      ctx.moveTo(sim.dragStartX, sim.dragStartY);
      ctx.lineTo(pos.x, pos.y);
      ctx.stroke();
      ctx.setLineDash([]);
      // Range circle
      ctx.strokeStyle = sim.rulerDist <= sim.rulerMax
        ? 'rgba(255,214,0,0.25)'
        : 'rgba(239,83,80,0.35)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(sim.dragStartX, sim.dragStartY, sim.rulerMax * INCH_X * Math.SQRT2,
        sim.rulerMax * INCH_Y * Math.SQRT2, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // ── THE WIDER TABLETOP ────────────────────────────────────────────────
    // Ground carries on past the play area and drifts out of focus, like a
    // miniature photo: a little soft near the table, very soft far away. Built once.
    const WIDE = { x: -1600, y: 0, w: 7296, h: 4096 };
    const wideImg = new Image();
    wideImg.crossOrigin = 'anonymous';
    wideImg.src = RAW_BASE + 'assets/textures/ground_canyon_wide.png';
    let surround = null, surroundKey = '';

    const newCanvas = (w, h) => Object.assign(document.createElement('canvas'), { width: Math.round(w), height: Math.round(h) });

    // Shrink a picture and average each pixel with its neighbours
    function softCopy(src, shrink, passes) {
      let cur = src;
      for (let f = 1; f < shrink; f *= 2) {
        const half = newCanvas(cur.width / 2, cur.height / 2);
        half.getContext('2d').drawImage(cur, 0, 0, half.width, half.height);
        cur = half;
      }
      for (let p = 0; p < passes; p++) {
        const out = newCanvas(cur.width, cur.height), c = out.getContext('2d');
        let n = 0;
        for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
          c.globalAlpha = 1 / ++n;
          c.drawImage(cur, dx, dy);
        }
        cur = out;
      }
      return cur;
    }

    function buildSurround() {
      const full = newCanvas(WIDE.w / 3.2, WIDE.h / 3.2), c = full.getContext('2d');
      c.imageSmoothingEnabled = false;
      c.scale(1 / 3.2, 1 / 3.2);
      c.translate(-WIDE.x, -WIDE.y);
      c.drawImage(wideImg, WIDE.x, WIDE.y, WIDE.w, WIDE.h);
      const g = sim.groundLayer;                              // river and rails carry on past the table
      if (g) { c.drawImage(g.base, g.area.x, g.area.y, g.area.w, g.area.h); c.drawImage(g.top, g.area.x, g.area.y, g.area.w, g.area.h); }
      const busy = (x, y) => !!sim.mapData?.busy?.(x, y);
      const away = (x, y) => Math.abs(x - 2048) / 1966 + Math.abs(y - 2028) / 983;   // 1 = table edge
      // Scenery out beyond the table, only for looks
      let seed = 7;
      const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      const names = Object.keys(scatterImages);
      for (let i = 0; i < 520; i++) {
        const x = WIDE.x + rand() * WIDE.w, y = rand() * WIDE.h;
        const img = scatterImages[names[Math.floor(rand() * names.length)]];
        const size = (img?.naturalWidth || 32) * SCATTER_PX;
        if (away(x, y) > 1.12 && !busy(x, y) && img?.complete && img.naturalWidth) c.drawImage(img, x - size / 2, y - size, size, size);
      }
      const rocks = (sim.mapData?.instances || []).map(i => sim.terrainImages[i.terrain_type_id]).filter(i => i && i.naturalWidth >= 100 && i.naturalWidth < 240);
      [[-500, 500], [300, 120], [3650, 150], [4550, 800], [-700, 2900], [350, 3350], [3600, 3300], [4600, 2750], [2050, 3550]].forEach(([x, y], i) => {
        const img = rocks[i % rocks.length];
        if (img && !busy(x, y)) c.drawImage(img, x - img.naturalWidth * 3.2, y - img.naturalHeight * 3.2, img.naturalWidth * 6.4, img.naturalHeight * 6.4);
      });
      drawTerrain(c);                       // anything hanging off the table shows here too

      // Four strengths of blur, each fading in farther from the table than the last
      const out = newCanvas(full.width, full.height), o = out.getContext('2d');
      o.imageSmoothingQuality = 'high';
      o.drawImage(full, 0, 0);
      [[2, 1, 1.00, 1.35], [4, 1, 1.20, 1.70], [8, 1, 1.50, 2.10], [8, 3, 1.85, 2.60]].forEach(([shrink, passes, from, to]) => {
        const mask = newCanvas(456, 256), m = mask.getContext('2d'), px = m.createImageData(456, 256);
        for (let y = 0; y < 256; y++) for (let x = 0; x < 456; x++) {
          const t = Math.max(0, Math.min(1, (away(WIDE.x + x * 16, y * 16) - from) / (to - from)));
          px.data[(y * 456 + x) * 4 + 3] = 255 * t * t * (3 - 2 * t);
        }
        m.putImageData(px, 0, 0);
        const layer = newCanvas(out.width, out.height), l = layer.getContext('2d');
        l.imageSmoothingQuality = 'high';
        l.drawImage(softCopy(full, shrink, passes), 0, 0, layer.width, layer.height);
        l.globalCompositeOperation = 'destination-in';
        l.drawImage(mask, 0, 0, layer.width, layer.height);
        o.drawImage(layer, 0, 0);
      });

      o.fillStyle = 'rgba(40,20,12,0.08)';
      o.fillRect(0, 0, out.width, out.height);
      return out;
    }

    function drawSurround(ctx) {
      if (!wideImg.complete || !wideImg.naturalWidth) return;
      const loaded = Object.values(sim.terrainImages || {}).concat(Object.values(scatterImages)).filter(i => i.complete).length;
      const key = (sim.mapData?.map_id || '') + ':' + (sim.mapData?.seed || '') + ':' + loaded;
      if (key !== surroundKey) { surroundKey = key; surround = buildSurround(); }
      ctx.save();
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(surround, WIDE.x, WIDE.y, WIDE.w, WIDE.h);
      ctx.restore();
    }

    // The table, plus the air above it so tall rocks at the back stay sharp
    function playAreaPath(ctx) {
      const L = 2048 - 1966, R = 2048 + 1966, cy = 2028, bottom = 2028 + 983;
      ctx.beginPath();
      ctx.moveTo(L, cy); ctx.lineTo(2048, bottom); ctx.lineTo(R, cy);
      ctx.lineTo(R, 0); ctx.lineTo(L, 0);
      ctx.closePath();
    }

    function drawBackground(ctx) {
      // Transparent fill so canvas background CSS shows through (no dark boxes)
      ctx.clearRect(0, 0, MAP_SIZE, MAP_SIZE);
    }

    function drawTable(ctx) {
      if (!sim.tabletopImg) return;

      const img = sim.tabletopImg;
      const iw  = img.naturalWidth  || MAP_SIZE;
      const ih  = img.naturalHeight || MAP_SIZE;

      // Fit inside the square map without distorting the SVG
      const scale = Math.min(MAP_SIZE / iw, MAP_SIZE / ih);
      const dw = iw * scale;
      const dh = ih * scale;
      const dx = (MAP_SIZE - dw) / 2;
      const dy = (MAP_SIZE - dh) / 2;

      ctx.save();
      ctx.imageSmoothingEnabled = false;   // keep the pixels sharp
      ctx.drawImage(img, dx, dy, dw, dh);
      ctx.restore();
    }

    // River, rails and bridges of a random map. Painted once; only the water frame changes.
    function drawRiverPart(ctx, picture) {
      const a = sim.groundLayer.area;
      ctx.save();
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(picture, a.x, a.y, a.w, a.h);
      ctx.restore();
    }

    function drawGroundLayer(ctx, time) {
      const g = sim.groundLayer;
      if (!g) return;
      ctx.save();
      ctx.beginPath();                                       // the table diamond only
      ctx.moveTo(82, 2028); ctx.lineTo(2048, 1045); ctx.lineTo(4014, 2028); ctx.lineTo(2048, 3011);
      ctx.closePath(); ctx.clip();
      drawRiverPart(ctx, g.base);
      drawRiverPart(ctx, g.flow[g.frame(time)]);
      ctx.restore();
      drawRiverPart(ctx, g.top);
    }

    // Leaflet CRS.Simple has Y increasing upward, so terrain y must be flipped
    function mapToCanvas(mx, my) {
      return { cx: mx, cy: MAP_SIZE - my };
    }

    // SVG letterbox bounds in canvas space (computed from SVG aspect ratio)
    const SVG_DY = Math.round((MAP_SIZE - Math.min(MAP_SIZE / 2000, MAP_SIZE / 1060) * 1060) / 2);
    const SVG_DH = Math.round(Math.min(MAP_SIZE / 2000, MAP_SIZE / 1060) * 1060);

    // Where a terrain picture sits, and the ground line it stands on.
    function terrainBox(inst) {
      const img = sim.terrainImages[inst.terrain_type_id];
      if (!img || inst.hidden_in_editor) return null;
      const entry = (sim.terrainCatalogFull && sim.terrainCatalogFull[inst.terrain_type_id]) || {};
      const fp = entry.footprint && entry.footprint.size_in;
      const w = (fp && fp.w ? MAP_SIZE * (fp.w / 48) : img.naturalWidth) * (inst.scale || 1);
      const h = w * img.naturalHeight / Math.max(1, img.naturalWidth);
      const { cx, cy } = mapToCanvas(inst.x, inst.y);
      const flat = entry.kind === 'area' || entry.kind === 'hazard';
      // Feet higher up the picture than this line = standing behind it
      const line = cy + h * (fp?.base?.y ?? (entry.kind === 'scatter' ? 0.85 : 0.65)) - FEET_PX;
      return { inst, img, x: cx - w / 2, y: cy, w, h, line, flat };
    }

    // Draw a fighter, cutting away the parts hidden by anything standing in front of them.
    // A faint copy is left so you never lose track of who is back there.
    let hideCanvas = null;
    function drawBehindTerrain(ctx, pos, half, covers, paint, ghost = 0.3) {
      const k = Math.max(0.1, sim.viewScale);
      // This spare canvas must line up exactly with the screen's own pixels.
      // If it is off by part of a pixel, the model comes out blurry.
      const left = Math.floor((pos.x - half - 70) * k + sim.viewX), top = Math.floor((pos.y - half - 70) * k + sim.viewY);
      const size = Math.ceil((half + 70) * 2 * k) + 1;
      const box = { x: (left - sim.viewX) / k, y: (top - sim.viewY) / k, w: size / k, h: size / k };
      hideCanvas = hideCanvas || document.createElement('canvas');
      hideCanvas.width = size; hideCanvas.height = size;
      const off = hideCanvas.getContext('2d');
      off.setTransform(k, 0, 0, k, -box.x * k, -box.y * k);
      paint(off);
      ctx.save();
      ctx.globalAlpha = ghost;        // the faint copy that shows through (0 = none)
      ctx.drawImage(hideCanvas, box.x, box.y, box.w, box.h);
      ctx.restore();
      off.globalCompositeOperation = 'destination-out';
      covers.forEach(t => {
        off.save();
        off.translate(t.x + t.w / 2, t.y);
        if (t.inst.rotation_deg) off.rotate(t.inst.rotation_deg * Math.PI / 180);
        if (t.inst.mirror_x || t.inst.mirror_y) off.scale(t.inst.mirror_x ? -1 : 1, t.inst.mirror_y ? -1 : 1);
        off.imageSmoothingEnabled = false; off.drawImage(t.img, -t.w / 2, 0, t.w, t.h);
        off.restore();
      });
      ctx.drawImage(hideCanvas, box.x, box.y, box.w, box.h);
    }

    function coversFor(boxes, pos, half) {
      return boxes.filter(t => pos.y < t.line &&
        pos.x + half > t.x && pos.x - half < t.x + t.w && pos.y + half > t.y && pos.y - half - 20 < t.y + t.h);
    }

    function drawTerrain(ctx) {
      if (!sim.mapData || !sim.mapData.instances) return;
      // Table is 48 inches wide, drawn at MAP_SIZE px wide in our coordinate space
      const TABLE_INCHES = 48;
      sim.mapData.instances.forEach(inst => {
        if (inst.hidden_in_editor) return;
        const img = sim.terrainImages[inst.terrain_type_id];
        if (!img) return;
        // Skip terrain whose anchor falls outside the SVG letterbox (off-board)
        const anchorCY = MAP_SIZE - inst.y;
        if (anchorCY < SVG_DY - 200 || anchorCY > SVG_DY + SVG_DH + 200) return;
        // Use footprint-based sizing if catalog has it, otherwise fall back to natural size
        const catalogEntry = (sim.terrainCatalogFull && sim.terrainCatalogFull[inst.terrain_type_id]) || null;
        const fp = catalogEntry && catalogEntry.footprint && catalogEntry.footprint.size_in;
        let w, h;
        if (fp && fp.w) {
          // Map maker formula: tableWidthPx * (footprintInches / tableSizeInches) * scale
          const iconW = MAP_SIZE * (fp.w / TABLE_INCHES) * (inst.scale || 1);
          const aspect = img.naturalHeight / Math.max(1, img.naturalWidth);
          w = iconW;
          h = iconW * aspect;
        } else {
          w = img.naturalWidth  * (inst.scale || 1);
          h = img.naturalHeight * (inst.scale || 1);
        }
        const { cx, cy } = mapToCanvas(inst.x, inst.y);
        ctx.save();
        ctx.imageSmoothingEnabled = false;
        ctx.translate(cx, cy);
        if (inst.rotation_deg) ctx.rotate(inst.rotation_deg * Math.PI / 180);
        if (inst.mirror_x || inst.mirror_y) ctx.scale(inst.mirror_x ? -1 : 1, inst.mirror_y ? -1 : 1);
        ctx.globalAlpha = inst.opacity ?? 1;
        // iconAnchor is [width/2, 0] = top-center, so draw from (-w/2, 0) not (-w/2, -h/2)
        const shade = window.CC_RANDOM_MAP?.shadow?.(img, inst.terrain_type_id);
        if (shade) {
          const kx = w / img.naturalWidth, ky = h / img.naturalHeight;
          ctx.drawImage(shade.img, -w / 2, 0, shade.img.width * kx, shade.img.height * ky);
        }
        ctx.drawImage(img, -w / 2, 0, w, h);
        ctx.restore();
      });
    }

    function getSpriteFrame(animName, frameIdx) {
      if (!sim.spriteData || !sim.spriteData[animName]) return null;
      const anim   = sim.spriteData[animName];
      const frames = anim.frames;
      if (!frames || !frames.length) return null;
      return frames[frameIdx % frames.length];
    }

    // ── UNIT SPRITE SHEETS (assets/sprites/<unit_name>.png) ─────────────────
    // 64 x 224 px: 16 px boxes, 4 frames per row. Rows: stand 0-3, walk 4-7,
    // attack 8-11 (each right, left, front, back), fall down 12-13.
    // Optional: 4 more rows (14-17) for firing a gun. Then 8-11 is used up close only.
    const SHEET_BASE = RAW_BASE + 'assets/sprites/';
    const SHEET_ROW  = { idle: 0, walk: 4, attack: 8 };
    const SHEET_DIR  = { right: 0, left: 1, front: 2, back: 3 };
    const SHEET_MS   = { idle: 220, walk: 120, attack: 110, fall: 320 };
    const FALL_TIME  = 1300;   // how long a falling model stays on screen (ms)
    const sheets = {};

    // The unit's own sheet, or null (not there, or still loading).
    // A model on horseback has its own sheet: <unit_name>_mounted.png
    const isMounted = unit => !!unit && skillsOf(unit).has('mounted');

    function getSheet(unit) {
      let name = skillKey(unit?.look || unit?.name || '');
      if (!name) return null;
      if (isMounted(unit)) {
        const horse = name + '_mounted';
        if (!sheets[horse]?.missing) name = horse;      // no rider art: use the walking one
      }
      // A renamed version (Doomshine Thrallo) borrows the basic unit's picture.
      const base = skillKey(unit?.base || '');
      if (base && base !== name && sheets[name]?.missing) return getSheet({ name: unit.base, special: unit.special });
      if (!sheets[name]) {
        const img = new Image();
        sheets[name] = { img, ready: false };
        img.onload = () => { sheets[name].ready = img.naturalWidth % 4 === 0 && [8, 14, 18].includes(img.naturalHeight / (img.naturalWidth / 4)); };
        img.onerror = () => { sheets[name].missing = true; };
        img.src = SHEET_BASE + name + '.png';
      }
      return sheets[name].ready ? sheets[name].img : null;
    }

    // True while a picture for this unit may still arrive.
    function stillLoading(unit) {
      getSheet(unit);
      return [skillKey(unit.look || unit.name), skillKey(unit.look || unit.name) + '_mounted', skillKey(unit.base || '')]
        .some(n => sheets[n] && !sheets[n].ready && !sheets[n].missing);
    }

    const facing = (dx, dy) => Math.abs(dx) >= Math.abs(dy)
      ? (dx < 0 ? 'left' : 'right') : (dy < 0 ? 'back' : 'front');

    // What this model is doing right now.
    function actionOf(pos, now) {
      if (pos.targetX !== undefined) {
        const dx = pos.targetX - pos.x, dy = pos.targetY - pos.y;
        if (Math.hypot(dx, dy) > 4) {
          pos.face = facing(dx, dy);
          pos.heading = (Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) + 8) % 8;   // for flyers
        }
        return 'walk';
      }
      return now < (pos.attackUntil || 0) ? (pos.gun ? 'shoot' : 'attack') : 'idle';
    }

    // How big a sprite-sheet model is on the map. Change 0.7 to resize them all.
    const mapSpriteScale = 2 / 3;

    // 16 px boxes are normal size. 32 px boxes (Titans, Kaiju, big vehicles) draw twice as big.
    const sheetScale = sheet => sheet ? sheet.naturalWidth / 64 : 1;

    function drawSheetFrame(ctx, sheet, action, dir, now, x, y, size) {
      let row, col;
      if (sheet.height / (sheet.width / 4) === 8) {
        // Flight sheet: 8 rows of headings (E, SE, S, SW, W, NW, N, NE), always flapping
        row = typeof dir === 'number' ? dir : { right: 0, front: 2, left: 4, back: 6 }[dir || 'front'];
        col = action === 'fall' ? 0 : Math.floor(now / SHEET_MS.walk) % 4;
      } else if (action === 'fall') {
        row = 12 + (dir === 'left' ? 1 : 0);
        col = Math.max(0, Math.min(3, Math.floor(now / SHEET_MS.fall)));   // now = time since it fell
      } else {
        const rows = sheet.height / (sheet.width / 4);
        const gun = action === 'shoot' && rows >= 18;
        const move = action === 'shoot' ? 'attack' : action;
        row = (gun ? 14 : SHEET_ROW[move]) + SHEET_DIR[dir || 'front'];
        col = Math.floor(now / SHEET_MS[move]) % 4;
      }
      ctx.save();
      ctx.imageSmoothingEnabled = false;                        // keep pixel art crisp
      const c = sheet.naturalWidth / 4;   // cell size
      ctx.drawImage(sheet, col * c, row * c, c, c, x - size / 2, y - size / 2, size, size);
      ctx.restore();
    }

    // ── SPECIAL EFFECTS (assets/vfx/<name>.png) ────────────────────────────
    // Each sheet is 16 frames of 48x48 pixels in one row. It plays once.
    const FX_BASE   = RAW_BASE + 'assets/vfx/';
    const FX_FRAMES = 16;
    const FX_MS     = 80;    // time per frame. Bigger = slower.
    const FX_REPEATS = 3;    // how many times each effect plays
    const FX_SIZE   = 1.8;   // effect size. Bigger = bigger.
    const fxImages  = {};
    let fxList = [];

    function fxImage(name) {
      if (!fxImages[name]) {
        fxImages[name] = new Image();
        fxImages[name].src = FX_BASE + name + '.png';
      }
      return fxImages[name];
    }

    // Play an effect on a unit. `waitFor` = a unit that must finish walking first.
    function playFx(name, key, waitFor) {
      if (!sim.unitPositions[key]) return;
      fxImage(name);
      fxList.push({ name, key, waitFor: waitFor || key, start: null });
    }

    function drawFx(ctx, now) {
      fxList = fxList.filter(fx => {
        const pos = sim.unitPositions[fx.key], walker = sim.unitPositions[fx.waitFor];
        if (!pos) return false;
        if (fx.start === null) {
          if (walker && walker.targetX !== undefined) return true;
          fx.start = now;
        }
        const played = Math.floor(Math.max(0, now - fx.start) / FX_MS);
        if (played >= FX_FRAMES * FX_REPEATS) return false;
        const frame = played % FX_FRAMES;
        const img = fxImage(fx.name);
        if (img.complete && img.naturalWidth) {
          const size = SPRITE_DRAW_SIZE * FX_SIZE;
          ctx.save();
          ctx.imageSmoothingEnabled = false;
          ctx.globalCompositeOperation = 'hard-light';
          ctx.globalAlpha = 0.5;
          ctx.drawImage(img, frame * 48, 0, 48, 48, pos.x - size / 2, pos.y - size / 2, size, size);
          ctx.restore();
        }
        return true;
      });
    }

    // The dead turn sepia. 0 = keep their colours, 1 = fully brown.
    const DEAD_SEPIA = 0.85;
    const fadedPictures = new WeakMap();
    function faded(img) {
      let c = fadedPictures.get(img);
      if (c) return c;
      c = document.createElement('canvas');
      c.width = img.naturalWidth; c.height = img.naturalHeight;
      const x = c.getContext('2d');
      x.drawImage(img, 0, 0);
      x.globalCompositeOperation = 'color';            // swap the colours for brown
      x.globalAlpha = DEAD_SEPIA;
      x.fillStyle = '#7a5c3c';
      x.fillRect(0, 0, c.width, c.height);
      x.globalCompositeOperation = 'multiply';         // darken, keeping the dark lines dark
      x.globalAlpha = 1;
      x.fillStyle = '#baa994';
      x.fillRect(0, 0, c.width, c.height);
      x.globalCompositeOperation = 'destination-in';   // keep the see-through parts see-through
      x.globalAlpha = 1;
      x.drawImage(img, 0, 0);
      c.naturalWidth = c.width; c.naturalHeight = c.height;
      fadedPictures.set(img, c);
      return c;
    }

    // No art of its own yet: lay the stand-in picture on its side.
    function drawBody(ctx, fid, pos, size) {
      const set = FACTION_SPRITE[fid] || FACTION_SPRITE['encounters'];
      const frame = set && getSpriteFrame(set.idle, 0);
      if (!frame || !sim.spriteSheet || !sim.spriteSheet.complete || !sim.spriteSheet.naturalWidth) return;
      ctx.save();
      ctx.imageSmoothingEnabled = false;
      ctx.translate(pos.x, pos.y);
      ctx.rotate(Math.PI / 2);
      ctx.beginPath(); ctx.arc(0, 0, size * 0.38, 0, Math.PI * 2); ctx.clip();   // trims stray pixels
      ctx.drawImage(faded(sim.spriteSheet), frame.x, frame.y, SPRITE_SRC_SIZE, SPRITE_SRC_SIZE, -size / 2, -size / 2, size, size);
      ctx.restore();
    }

    function drawUnits(ctx, timestamp) {
      const curItem = currentQueueItem();
      const standing = (sim.mapData?.instances || []).map(terrainBox).filter(t => t && !t.flat);

      // Fallen fighters: play the fall once, then stay down, faded. Drawn first so others walk over them.
      Object.entries(sim.unitPositions).forEach(([key, pos]) => {
        if (!pos || pos.fellAt === undefined) return;
        const f = fighter(key);
        if (!f || !f.st.out) return;
        const sheet = getSheet(f.unit);
        const size = SPRITE_DRAW_SIZE * mapSpriteScale * sheetScale(sheet);
        if (isBurster(f.unit)) { drawBoom(ctx, pos, timestamp - pos.fellAt); return; }
        const paint = c => {
          if (sheet) drawSheetFrame(c, faded(sheet), 'fall', pos.face, timestamp - pos.fellAt, pos.x, pos.y, size);
          else drawBody(c, key.split('::')[0], pos, size);
        };
        const covers = coversFor(standing, pos, size / 2);
        if (covers.length) drawBehindTerrain(ctx, pos, size / 2, covers, paint); else paint(ctx);
      });

      // Back to front, so nearer fighters overlap farther ones. Flyers go last: they are above everyone.
      const flies = key => (fighter(key)?.skills.has('flying') ? 1 : 0);
      Object.entries(sim.unitPositions).sort((a, b) => flies(a[0]) - flies(b[0]) || a[1].y - b[1].y).forEach(([key, pos]) => {
        if (!pos || pos.status === 'routed') return;

        const [fid, uid] = key.split('::');
        const faction = getFactionById(fid);
        const unit    = getUnitById(faction, uid);
        const us      = getUnitState(fid, uid);
        if (!faction || !unit || !us || us.out) return;
        if ((state.objectives || []).some(o => o.truck && !o.gone && o.carrier === key)) return;   // inside the truck

        const flyer      = flies(key) === 1;
        const isActive   = curItem && curItem.factionId === fid && curItem.unitId === uid;
        const isHovered  = sim.hoveredUnit === key;
        const isSelected = sim.selectedUnit === key;
        const color      = faction.color || '#888';

        // Advance animation frame
        const animSet = FACTION_SPRITE[fid] || FACTION_SPRITE['encounters'];
        const animName = animSet ? animSet[pos.status === 'moving' ? 'run' : pos.status === 'fighting' ? 'attack' : 'idle'] : null;
        if (animName && sim.spriteData) {
          const anim = sim.spriteData[animName];
          if (anim) {
            pos.frameTimer = (pos.frameTimer || 0) + (timestamp - (pos._lastTs || timestamp));
            pos._lastTs    = timestamp;
            const frame    = anim.frames[pos.frameIdx % anim.frames.length];
            if (frame && pos.frameTimer >= frame.duration) {
              pos.frameTimer = 0;
              pos.frameIdx   = (pos.frameIdx + 1) % anim.frames.length;
            }
          }
        }

        const art = getSheet(fighter(key).unit);
        const half = (art ? SPRITE_DRAW_SIZE * mapSpriteScale * sheetScale(art) : SPRITE_DRAW_SIZE) / 2;

        const paint = ctx => {
        // Draw selection ring
        if (isActive || isSelected || isHovered) {
          ctx.save();
          ctx.beginPath();
          ctx.arc(pos.x, pos.y, half + 6, 0, Math.PI * 2);
          ctx.strokeStyle = isActive ? '#fff' : isSelected ? color : 'rgba(255,255,255,0.4)';
          ctx.lineWidth   = isActive ? 3 : 2;
          if (isActive) {
            ctx.shadowColor = color;
            ctx.shadowBlur  = 12;
          }
          ctx.stroke();
          ctx.restore();
        }

        // Hoverers float: a small shadow sits on the ground with clear air above it.
        const hovers = HOVERERS.includes(fighter(key).unit.name);
        const bob  = Math.sin(timestamp / 350);
        const lift = flyer ? half * (2.0 + 0.12 * bob)                 // way up in the air
          : hovers ? half * (0.38 + 0.05 * Math.sin(timestamp / 400)) : 0;

        // Drop shadow: falls to the right, like everything else on the table
        ctx.save();
        ctx.globalAlpha = flyer ? 0.48 : 0.3;
        ctx.fillStyle   = '#000';
        ctx.beginPath();
        const small = hovers;                          // off the ground: small shadow right below
        // A flyer's shadow stays on the ground, falls to the right, and shrinks a touch as it rises
        if (flyer) ctx.ellipse(pos.x + half * 0.3, pos.y + half * 0.15, half * (0.7 - 0.05 * bob), half * (0.28 - 0.02 * bob), 0, 0, Math.PI * 2);
        else ctx.ellipse(
          pos.x + (small ? 0 : half * 0.5),   // right offset
          pos.y + half * (small ? 0.78 : 0.7),   // below unit
          half * (small ? 0.42 : 0.85),           // wide
          half * (small ? 0.14 : 0.25),           // flat
          small ? 0 : 0.25,                  // slight angle
          0, Math.PI * 2
        );
        ctx.fill();
        ctx.restore();

        // Draw sprite OR colored circle fallback
        const frame = animName ? getSpriteFrame(animName, pos.frameIdx) : null;
        // Ladies holding a Demesne Marker have their own picture, drawn carrying it.
        const holder = fighter(key);
        const sheet = (carriesObelisk(holder, key) && getSheet({ name: holder.unit.name + ' carry' })) || getSheet(holder.unit);
        if (sheet) {
          drawSheetFrame(ctx, sheet, actionOf(pos, timestamp),
            sheet.height / (sheet.width / 4) === 8 ? (pos.heading ?? pos.face) : pos.face, timestamp, pos.x, pos.y - half * 0.1 - lift, half * 2);   // only flight sheets use 8 headings
        } else if (frame && sim.spriteSheet) {
          ctx.save();
          // Clip to circle centered on pos
          ctx.beginPath();
          ctx.arc(pos.x, pos.y, half, 0, Math.PI * 2);
          ctx.clip();
          // Sprite offset: right to compensate for isometric pixel art left-bias
          const spriteOffX = half * 0.15; // shift right 15%
          const spriteOffY = half * 0.1;  // nudge up 10%
          ctx.drawImage(
            sim.spriteSheet,
            frame.x, frame.y, SPRITE_SRC_SIZE, SPRITE_SRC_SIZE,
            pos.x - half + spriteOffX, pos.y - half - spriteOffY, SPRITE_DRAW_SIZE, SPRITE_DRAW_SIZE
          );
          ctx.restore();
        } else {
          // Fallback: colored circle with initial
          ctx.beginPath();
          ctx.arc(pos.x, pos.y, half, 0, Math.PI * 2);
          ctx.fillStyle = color + '44';
          ctx.fill();
          ctx.strokeStyle = color;
          ctx.lineWidth   = 2;
          ctx.stroke();
          ctx.fillStyle   = color;
          ctx.font        = `bold ${Math.round(SPRITE_DRAW_SIZE * 0.45)}px sans-serif`;
          ctx.textAlign   = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText((unit.name || '?')[0].toUpperCase(), pos.x, pos.y);
        }

        if (us.petrify) {
          ctx.save();
          ctx.font = 'bold ' + Math.round(SPRITE_DRAW_SIZE * 0.4) + 'px sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('🪨'.repeat(us.petrify), pos.x, pos.y + half + 14);
          ctx.restore();
        }

        // Shaken/Panicked indicator
        if (us.shaken || us.panicked) {
          ctx.save();
          ctx.font = 'bold ' + Math.round(SPRITE_DRAW_SIZE * 0.55) + 'px sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(us.panicked ? '💀' : '⚡', pos.x + half, pos.y - half - 14);
          ctx.restore();
        }

        // Health dots above unit
        const maxQ = unit.quality || 4;
        const curQ = us.quality   || 0;
        const dotR = 4;
        const dotW = (dotR * 2 + 3) * maxQ;
        let dx     = pos.x - dotW / 2 + dotR;
        const dy   = pos.y - half - 12 - (flyer ? lift : 0);
        for (let i = 0; i < maxQ; i++) {
          ctx.beginPath();
          ctx.arc(dx, dy, dotR, 0, Math.PI * 2);
          ctx.fillStyle = i < curQ ? color : 'rgba(255,255,255,0.15)';
          ctx.fill();
          dx += dotR * 2 + 3;
        }
        };
        const covers = flyer ? [] : coversFor(standing, pos, half);   // nothing hides a flyer
        if (covers.length) drawBehindTerrain(ctx, pos, half, covers, paint); else paint(ctx);
      });
    }

    function drawTooltip(ctx, canvas) {
      const key = sim.hoveredUnit;
      const pos = sim.unitPositions[key];
      if (!pos) return;
      const [fid, uid] = key.split('::');
      const faction = getFactionById(fid);
      const unit    = getUnitById(faction, uid);
      const us      = getUnitState(fid, uid);
      if (!unit || !us) return;

      // Convert map position to screen pixels
      const sx = pos.x * sim.viewScale + sim.viewX;
      const sy = pos.y * sim.viewScale + sim.viewY;
      const label  = unit.name + ' (Q' + us.quality + '/' + unit.quality + ')';
      const label2 = [unit.move ? 'M' + unit.move + '"' : '', unit.defense ? 'D' + unit.defense : '', unit.range ? 'R' + unit.range + '"' : ''].filter(Boolean).join('  ');

      ctx.save();
      // Reset transform so tooltip renders in screen pixels, not map pixels
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.font = 'bold 12px sans-serif';
      const w = Math.max(ctx.measureText(label).width, ctx.measureText(label2).width) + 20;
      const h = 38;
      let tx = sx + 16;
      let ty = sy - h / 2;
      if (tx + w > canvas.width  - 8) tx = sx - w - 16;
      if (ty < 4)                      ty = 4;
      if (ty + h > canvas.height - 4)  ty = canvas.height - h - 4;

      // Background
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(tx, ty, w, h, 5) : (ctx.rect(tx, ty, w, h));
      ctx.fillStyle = 'rgba(10,8,6,0.92)';
      ctx.fill();
      ctx.strokeStyle = faction?.color || '#888';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      // Text
      ctx.fillStyle    = '#fff';
      ctx.textBaseline = 'top';
      ctx.fillText(label, tx + 10, ty + 7);
      ctx.fillStyle = '#aaa';
      ctx.font      = '11px sans-serif';
      ctx.fillText(label2, tx + 10, ty + 22);
      ctx.restore();
    }

    function roundRect(ctx, x, y, w, h, r) {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.lineTo(x + w - r, y);      ctx.quadraticCurveTo(x + w, y,     x + w, y + r);
      ctx.lineTo(x + w, y + h - r);  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
      ctx.lineTo(x + r, y + h);      ctx.quadraticCurveTo(x, y + h,     x, y + h - r);
      ctx.lineTo(x, y + r);          ctx.quadraticCurveTo(x, y,         x + r, y);
      ctx.closePath();
    }

    // ═════════════════════════════════════════════════════════════════════════
    // TURN QUEUE ENGINE (mirrors turn counter)
    // ═════════════════════════════════════════════════════════════════════════

    const SOLO_ACTIONS = new Set(['rally', 'mark_target', 'mind_control', 'brain_bloom', 'unleashed_power']);

    function buildQueue() {
      const monsters = state.factions.filter(f => f.isMonster);
      let   others   = state.factions.filter(f => !f.isMonster);
      // Shuffle non-monsters
      for (let i = others.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [others[i], others[j]] = [others[j], others[i]];
      }
      // Sort each faction's units lowest cost first
      const columns = [...monsters, ...others].map(f => {
        const active = getActiveUnits(f).slice().sort((a, b) => (a.cost ?? 9999) - (b.cost ?? 9999));
        return {
          factionId: f.id, isMonster: f.isMonster,
          units: active.map(u => u.id),
        };
      }).filter(col => col.units.length > 0);

      const maxLen = columns.reduce((m, c) => Math.max(m, c.units.length), 0);
      const queue  = [];
      for (let slot = 0; slot < maxLen; slot++) {
        columns.forEach(col => {
          if (slot < col.units.length) queue.push({ factionId: col.factionId, unitId: col.units[slot] });
        });
      }
      state.queue      = queue;
      state.queueIndex = 0;
    }

    function advanceQueue() {
      const cur = currentQueueItem();
      if (cur) {
        setUnitState(cur.factionId, cur.unitId, { activated: true });
        // Conditions wear off at the end of this unit's turn (venom bites first)
        const us = getUnitState(cur.factionId, cur.unitId);
        if (us && !us.out) {
          if (us.venom) {
            sim.actor = null;
            simLog(unitName(cur.factionId, cur.unitId) + ' suffers venom.', 'combat');
            setUnitState(cur.factionId, cur.unitId, { venom: false });
            damageUnit(unitKey(cur.factionId, cur.unitId), 1);
          }
          if (us.shakenFresh) setUnitState(cur.factionId, cur.unitId, { shakenFresh: false });
          else setUnitState(cur.factionId, cur.unitId, { shaken: false, panicked: false });
          setUnitState(cur.factionId, cur.unitId, { rattled: false, pinned: false });
          if (us.blindFresh) setUnitState(cur.factionId, cur.unitId, { blindFresh: false });
          else setUnitState(cur.factionId, cur.unitId, { blinded: false });
        }
        const pos = sim.unitPositions[unitKey(cur.factionId, cur.unitId)];
        if (pos) { pos.status = 'idle'; pos.frameIdx = 0; }
        skittishTests();
      }
      state.queueIndex++;
      // Skip out units
      while (state.queueIndex < state.queue.length) {
        const item = state.queue[state.queueIndex];
        const us   = getUnitState(item.factionId, item.unitId);
        if (!us || us.out) { state.queueIndex++; continue; }
        break;
      }
      return state.queueIndex < state.queue.length;
    }

    function startNewRound() {
      state.round++;
      state.allRoundLogs.push([...state.roundLog]);
      state.roundLog = [];
      simLog(`═══ Round ${state.round} begins ═══`, 'round');

      // Reset activation flags
      state.factions.forEach(f => f.allUnits.forEach(u => {
        const k = unitKey(f.id, u.id);
        if (state.unitState[k]) { state.unitState[k].activated = false; state.unitState[k].lastRoll = null; state.unitState[k].marked = false; }
      }));

      rollCanyonEvent();
      if (state.round === state.stormRound) {
        state.sky = { kind: 'storm', until: state.round + 1 };
        simLog('[Storm] A caustic storm rolls in with Coffin Cough!', 'event');
      }
      buildQueue();
      refreshActiveUnitPanel();
    }

    // ═════════════════════════════════════════════════════════════════════════
    // SIMULATION — MOVEMENT & COMBAT
    // ═════════════════════════════════════════════════════════════════════════

    // Whose side a model fights on. A befriended monster joins the Rangers.
    function sideOf(key) { const st = state.unitState[key]; return st?.friend || st?.turned || key.split('::')[0]; }

    function findNearestEnemy(fid, pos) {
      // Find closest unit from a different faction
      let nearestKey  = null;
      let nearestDist = Infinity;
      Object.entries(sim.unitPositions).forEach(([key, ePos]) => {
        if (!ePos || ePos.status === 'routed' || ePos.staged) return; // staged = off-table
        if (sideOf(key) === fid) return; // same side
        const dx   = (ePos.targetX ?? ePos.x) - pos.x;
        const dy   = (ePos.targetY ?? ePos.y) - pos.y;
        const dist = tableInches(0, 0, dx, dy) * GRID_PX;   // inches, scaled
        if (dist < nearestDist) { nearestDist = dist; nearestKey = key; }
      });
      return { key: nearestKey, dist: nearestDist };
    }

    // Snap pixel coords to nearest grid square centre
    function snapToGrid(x, y) {
      return {
        x: Math.round(x / GRID_PX) * GRID_PX + GRID_PX / 2,
        y: Math.round(y / GRID_PX) * GRID_PX + GRID_PX / 2,
      };
    }

    // Distance in table inches, as a tape measure would read it (canvas coords).
    // Models in neighbouring squares always count as touching (1").
    function gridDist(acx, acy, bcx, bcy) {
      const squares = Math.max(
        Math.abs(Math.round(acx / GRID_PX) - Math.round(bcx / GRID_PX)),
        Math.abs(Math.round(acy / GRID_PX) - Math.round(bcy / GRID_PX))
      );
      return squares <= 1 ? squares : Math.max(2, Math.round(tableInches(acx, acy, bcx, bcy)));
    }
    function isGridAdjacent(acx, acy, bcx, bcy) {
      return gridDist(acx, acy, bcx, bcy) <= 1;
    }

    // ═══════════════════════════════════════════════════════════════════════
    // RULES ENGINE: the game's dice rules, in one place.
    // Sources: data/src/10_core_mechanics, 60_morale_vault, 70_unit_identities,
    // the ability dictionaries (9x) and 100_wild_magic_table.
    // ═══════════════════════════════════════════════════════════════════════

    // "Brutal Pierce" and "brutal_pierce" are the same skill.
    function skillKey(n) {
      return String((n && (n.id || n.name)) || n || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')   // Jäger -> jager
        .toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
    }
    // ── ABILITY DEFINITIONS (tap a tag to read it) ─────────────────────────
    // Later files win: dictionaries A-J, then weapon properties, then the short ability words.
    const ABILITY_FILES = ['90_ability_dictionary_A', '91_ability_dictionary_B', '92_ability_dictionary_C',
      '93_ability_dictionary_D', '94_ability_dictionary_E', '95_ability_dictionary_F', '96_ability_dictionary_G',
      '97_ability_dictionary_H', '98_ability_dictionary_I', '99_ability_dictionary_J',
      '100_weapon_properties', '89_ability_words'];
    let abilityText = null;
    async function loadAbilityText() {
      if (abilityText) return abilityText;
      const found = { thrown_6in: 'Thrown weapon with a 6" range.', ranged: 'Attacks from a distance.' };
      const walk = (o, name) => {
        if (!o || typeof o !== 'object') return;
        const text = o.desc_long || o.desc_short;
        if (text && name) found[skillKey(name)] = text;
        Object.entries(o).forEach(([k, v]) => walk(v, k));
      };
      const files = await Promise.all(ABILITY_FILES.map(f =>
        fetch(RAW_BASE + 'data/src/' + f + '.json').then(r => r.ok ? r.json() : null).catch(() => null)));
      files.forEach(file => walk(file));
      if (files.every(Boolean)) abilityText = found;   // a file failed: try again next tap
      return found;
    }

    const attr = t => String(t).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
    function abilityTags(list) {
      return '<div class="cc-sim-abilities">' + list.map(a => {
        const name = typeof a === 'string' ? a : (a.name || '');
        const own  = typeof a === 'object' ? (a.desc_long || a.desc_short || '') : '';
        const nice = name.includes('_') || name === name.toLowerCase()
          ? name.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase()) : name;
        return '<button type="button" class="cc-sim-ability-tag" data-ability="' + attr(name) + '" data-own="' + attr(own) + '">' + attr(nice) + '</button>';
      }).join('') + '</div>';
    }

    document.addEventListener('click', async e => {
      const tag = e.target.closest?.('button.cc-sim-ability-tag');
      if (!tag) return;
      const list = tag.parentElement;
      let box = list.nextElementSibling?.classList.contains('cc-sim-ability-text') ? list.nextElementSibling : null;
      if (box && box.dataset.ability === tag.dataset.ability) { box.remove(); return; }   // tap again to close
      if (!box) { box = document.createElement('div'); box.className = 'cc-sim-ability-text'; list.after(box); }
      box.dataset.ability = tag.dataset.ability;
      box.innerHTML = '<b>' + attr(tag.textContent) + '</b> …';
      const text = tag.dataset.own || (await loadAbilityText())[skillKey(tag.dataset.ability)] || 'No definition written yet.';
      if (box.dataset.ability === tag.dataset.ability) box.innerHTML = '<b>' + attr(tag.textContent) + '</b> ' + attr(text);
    });

    function skillsOf(unit) {
      const s = new Set([].concat(unit.special || unit.abilities || [], unit.weapon_properties || []).map(skillKey));
      if (skillKey(unit.type) === 'rogue') s.add('first_strike');
      return s;
    }
    // Pierce / Impact level: plain 1, Brutal 2, Savage 3.
    function levelOf(skills, name) {
      return skills.has('savage_' + name) ? 3 : skills.has('brutal_' + name) ? 2 : skills.has(name) ? 1 : 0;
    }
    function d6() { return Math.floor(Math.random() * 6) + 1; }

    // Roll Quality dice. 4+ is a success. With no dice left, roll 1 die and need 5+.
    function rollQualityDice(count) {
      const desperate = count < 1;
      const dice = [];
      for (let i = 0; i < Math.max(1, count); i++) dice.push(d6());
      return {
        dice,
        successes:  dice.filter(d => d >= (desperate ? 5 : 4)).length,
        critFail:   dice.every(d => d === 1),
        luckyBreak: dice.every(d => d === 6),
      };
    }

    // How many dice a unit rolls right now.
    function dicePool(st, bonus) {
      return (st.quality || 0) - (st.shaken ? 1 : 0) - (st.rattled ? 1 : 0) - (st.panicked ? 1 : 0) + (st.paradeRound && st.paradeRound === state.round ? 1 : 0) + (st.supremeRound && st.supremeRound === state.round ? 1 : 0) + (bonus || 0);
    }

    // Work out one attack. Changes nothing: it only returns the result.
    // a / d = { unit, st, skills }.  o = { ranged, distance, moved, cover, shieldAura, flanking, noCover }
    function rollAttack(a, d, o) {
      let bonus = 0;
      if (!o.ranged && a.skills.has('furious') && a.st.hurt) bonus += 1;
      if (o.ranged && d.skills.has('stealth') && o.distance >= 9 && !a.skills.has('third_eye_vision')) bonus -= 1;
      if (o.engaged) bonus -= 1;
      if (!o.ranged && a.skills.has('relentless_sentence') && (d.st.shaken || d.st.panicked)) bonus += 1;
      if (o.yokaiAttack) bonus += 1;
      if (a.st.ammo) bonus += 1;
      if (a.st.stoked) bonus += 1;
      if (!o.ranged && a.st.blinded) bonus -= 2;
      const roll = rollQualityDice(dicePool(a.st, bonus));

      let defense = (d.unit.defense || 0) + (d.st.defBonus || 0);
      if (o.ranged && o.cover && !o.noCover && !a.skills.has('sonic') && !a.skills.has('ignores_cover')) defense += 1;
      if (o.shieldAura) defense += 1;
      if (o.yokaiDefense) defense += 1;
      if (d.skills.has('witch_stitched')) defense += 1;
      defense = Math.max(0, defense - levelOf(a.skills, 'pierce'));

      // Fortuna Charm: reroll one missed die, only when the attack is not getting through
      const miss = roll.dice.findIndex(x => x < 4);
      if (miss >= 0 && roll.successes <= defense && o.charm && o.charm()) {
        roll.dice[miss] = d6();
        roll.successes = roll.dice.filter(x => x >= (dicePool(a.st, bonus) < 1 ? 5 : 4)).length;
        roll.critFail = roll.dice.every(x => x === 1);
        roll.luckyBreak = roll.dice.every(x => x === 6);
      }

      const out = { dice: roll.dice, successes: roll.successes, defense, damage: 0, hit: false,
                    critFail: roll.critFail, luckyBreak: false, dodged: false, notes: [] };
      if (o.engaged) out.notes.push('stuck in a fight: -1 die');
      if ((a.skills.has('audio_blast') || a.skills.has('sonic')) && d.skills.has('audio_suppression')) {
        out.notes.push('immune to sound');
        return out;
      }
      if (roll.critFail) return out;

      let successes = roll.successes;
      if (d.skills.has('dodge') && !d.st.shaken && !d.st.dodged && successes > 0) { successes -= 1; out.dodged = true; }

      // Natural Six: any 6 always does at least 1 damage, and nothing blocks that point.
      const floor = roll.dice.indexOf(6) >= 0 ? 1 : 0;
      let damage = Math.max(0, successes - defense);
      out.hit = damage > 0 || floor > 0;
      if (damage > 0 && !o.ranged && a.skills.has('brutal_blow')) damage += 1;
      if (damage > 0 && o.flanking && a.skills.has('backstab')) damage += 1;
      damage = Math.max(damage, floor);
      if (!o.ranged && o.moved >= 3) {
        const auto = levelOf(a.skills, 'impact');
        if (auto) { damage += auto; out.hit = true; out.notes.push('Impact +' + auto); }
      }
      if (damage > 0 && d.st.marked) damage += 1;
      if (d.skills.has('armored') && damage > floor) damage -= 1;

      const toughDice = d.skills.has('tougher') ? 2 : d.skills.has('tough') ? 1 : 0;
      if (toughDice) {
        let ignored = 0;
        for (let i = floor; i < damage; i++) {
          for (let j = 0; j < toughDice; j++) { if (d6() >= 5) { ignored++; break; } }
        }
        if (ignored) out.notes.push('Tough ignores ' + ignored);
        damage -= ignored;
      }
      out.damage = damage;
      return out;
    }

    // Wild Magic Table (2d6). 3 = +1 damage and roll again.
    function rollWildMagic() {
      let roll = d6() + d6(), extra = 0, guard = 0;
      while (roll === 3 && guard++ < 10) { extra += 1; roll = d6() + d6(); if (roll === 3) roll = 4; }
      const table = { 2: 0, 4: 1, 5: 1, 6: 2, 7: 2, 8: 2, 9: 2, 10: 3, 11: 3, 12: 4 };
      return { roll, damage: (table[roll] || 0) + (roll === 2 ? 0 : extra),
               selfDamage: roll === 2 ? 2 : 0, splash: roll === 9 ? 1 : 0 };
    }

    // ═══════════════════════════════════════════════════════════════════════
    // END OF RULES ENGINE. Below: applying those rules to units on the map.
    // ═══════════════════════════════════════════════════════════════════════

    // Where a unit really is (its destination, if it is still sliding there).
    function P(pos) { return { x: pos.targetX ?? pos.x, y: pos.targetY ?? pos.y }; }
    function inchesBetween(a, b) { const p = P(a), q = P(b); return gridDist(p.x, p.y, q.x, q.y); }

    function unitName(fid, uid) { return getUnitById(getFactionById(fid), uid)?.name || 'unit'; }

    // Everything the rules need to know about one unit on the table.
    function fighter(key) {
      const [fid, uid] = key.split('::');
      const base = getUnitById(getFactionById(fid), uid);
      const st   = getUnitState(fid, uid);
      if (!base || !st) return null;
      const unit = st.ghoul ? Object.assign({}, base, { name: 'Sonderbar Ghoul' }) : base;
      const skills = skillsOf(unit);
      if (st.paradeRound === state.round || st.supremeRound === state.round) skills.add('fearless');
      if (st.awake) Object.values(unit.mech || {}).forEach(m => {
        (m.replaces_abilities || []).forEach(a => skills.delete(skillKey(a)));
        (m.grants_abilities || []).forEach(a => skills.add(skillKey(a)));
      });
      return { key, fid, uid, unit, st, skills, pos: sim.unitPositions[key] };
    }

    // Living units on the table within `inches` of a unit (friends or enemies).
    function unitsNear(f, inches, wantFriends) {
      return Object.keys(sim.unitPositions)
        .filter(k => k !== f.key)
        .map(fighter)
        .filter(o => o && o.pos && !o.st.out && !o.pos.staged && (sideOf(o.key) === sideOf(f.key)) === wantFriends
                     && inchesBetween(f.pos, o.pos) <= inches);
    }

    function inCover(pos) {
      if (!sim.blockedSquares) return false;
      const p = P(pos), gx = Math.floor(p.x / GRID_PX), gy = Math.floor(p.y / GRID_PX);
      for (let dx = -1; dx <= 1; dx++) {
        for (let dy = -1; dy <= 1; dy++) if (sim.blockedSquares.has((gx + dx) + ',' + (gy + dy))) return true;
      }
      return false;
    }

    function applyShaken(fid, uid) {
      const us = getUnitState(fid, uid);
      if (!us || us.out) return;
      // Fresh = gained during this unit's own turn, so it lasts until the end of the next one.
      const fresh = currentQueueItem()?.factionId === fid && currentQueueItem()?.unitId === uid;
      if (us.shaken) {
        setUnitState(fid, uid, { panicked: true, shakenFresh: fresh });
        press().coward = press().coward || reporter(unitKey(fid, uid));
        simLog(unitName(fid, uid) + ' PANICS!', 'combat');
      } else {
        setUnitState(fid, uid, { shaken: true, shakenFresh: fresh });
        simLog(unitName(fid, uid) + ' is Shaken.', 'combat');
      }
    }

    // Morale test: roll Quality dice, any 4+ holds.
    // Fearless ignores Fear penalties but still tests for damage.
    function testMorale(fid, uid) {
      const f = fighter(unitKey(fid, uid));
      if (!f || !f.pos || f.st.out) return true;
      let bonus = 0;
      if (!f.skills.has('fearless')) {
        const foes = unitsNear(f, 6, false);
        if (foes.some(o => o.skills.has('brutal_fear')))  bonus -= 2;
        else if (foes.some(o => o.skills.has('fear')))    bonus -= 1;
      }
      const friends = unitsNear(f, 6, true);
      if (friends.some(o => o.skills.has('inspire'))) bonus += 1;
      const test = () => rollQualityDice(dicePool(f.st, bonus + (f.fid === CROWN && onDemesne(f.pos) ? 1 : 0))).successes > 0;
      let held = test();
      if (!held && f.st.commandRound !== state.round &&
          friends.some(o => o.skills.has('command_presence') && !o.st.shaken)) {
        setUnitState(fid, uid, { commandRound: state.round });
        held = test();
      }
      if (!held) { applyShaken(fid, uid); soulSiphon(f); }
      return held;
    }

    // Skittish: test Morale the first time each round an enemy comes within 6".
    function skittishTests() {
      onTable().filter(f => f.skills.has('skittish') && f.st.skittishRound !== state.round && unitsNear(f, 6, false).length)
        .forEach(f => {
          setUnitState(f.fid, f.uid, { skittishRound: state.round });
          simLog(f.unit.name + ' is skittish...', 'event');
          testMorale(f.fid, f.uid);
        });
    }

    // Take Quality off a unit. Handles death and the fear it spreads.
    function damageUnit(key, amount) {
      const f = fighter(key);
      if (!f || f.st.out || amount <= 0) return;
      if (state.mission) amount = state.mission.absorb(key, amount);
      if (amount <= 0) return;
      const newQ = Math.max(0, f.st.quality - amount);
      const real = f.st.quality - newQ, hit = reporter(key), by = sim.striker && reporter(sim.striker);
      hit.taken += real;
      if (by && by !== hit) {
        if (sideOf(by.key) === sideOf(key)) by.ff += real;
        else { by.dealt += real; by.big = Math.max(by.big, real); }
      }
      if (newQ === 0) press().fallen.push({ name: hit.name, fid: f.fid, round: state.round, by: by && by !== hit ? by.name : '' });
      setUnitState(f.fid, f.uid, { quality: newQ, hurt: true });
      playFx(newQ > 0 ? 'hit_sparks' : 'dash_dust', key);
      if (newQ > 0) return;
      setUnitState(f.fid, f.uid, { out: true });
      if (f.skills.has('crash_landing') && f.skills.has('flying') && f.pos) setTimeout(() => crashLand(f), 0);
      // Volatile Cargo: a dying Blast Jack may blow up, on a 5 or 6
      if (skillKey(f.unit.unitName || f.unit.base || f.unit.name) === 'blast_jack' && f.pos && d6() >= 5) {
        const near = inBlast(f, 3);
        setTimeout(() => {
          simLog('💥 ' + f.unit.name + '\'s dynamite goes off!', 'combat');
          playFx('fire_explosion', key);
          near.forEach(x => damageUnit(x.key, 1));
        }, 0);
      }
      // A Blotto Burster goes off however it is taken out
      if (f.skills.has('blotto_burst') && f.pos) {
        f.pos.byChoice = sim.actor === sideOf(key);
        setTimeout(() => burst(f), 0);
      }
      scoreKill(f.st.ghoul ? f.st.turned : f.fid, f.st.ghoul);
      const fallen = f.pos && P(f.pos);
      (state.materials || []).filter(m => m.holder === key).forEach(m => {
        m.holder = null;
        if (fallen) { m.x = fallen.x; m.y = MAP_SIZE - fallen.y; }
      });
      if (fallen && getFactionById(f.fid)?.isMonster) {
        const ground = freeSpot(fallen.x, fallen.y);
        addMaterial('mort', ground.x, ground.y);
        Object.assign(state.materials[state.materials.length - 1], {
          big: skillKey(f.unit.type) === 'titan',   // Titans leave more gore
          uses: MORT_TAKINGS, born: performance.now(),
        });
      }
      const dropped = carriedBy(key);
      if (dropped) {
        if (f.pos) { dropped.x = P(f.pos).x; dropped.y = MAP_SIZE - P(f.pos).y; }
        dropped.carrier = null; simLog(dropped.label + ' is dropped!', 'event');
      }
      state.mission?.fell(key);
      if (f.pos) {
        const p = P(f.pos);
        f.pos.x = p.x; f.pos.y = p.y; f.pos.targetX = undefined; f.pos.targetY = undefined;
        f.pos.status = 'routed';
        f.pos.fellAt = performance.now();
        sim.deathMarkers.push({ x: p.x, y: p.y, name: f.unit.name, pos: f.pos, unit: f.unit });
      }
      simLog('☠ ' + f.unit.name + ' is KILLED!', 'combat');
      showDeathCallout(f.unit.name, getFactionById(f.fid));
      // Grunts cause no morale loss. Others shake nearby Grunts and weak units.
      if (skillKey(f.unit.type) !== 'grunt' && f.pos) {
        unitsNear(f, 6, true)
          .filter(o => skillKey(o.unit.type) === 'grunt' || o.st.quality <= 2)
          .forEach(o => testMorale(o.fid, o.uid));
      }
    }

    // Who attacks with explosives. Add a unit's name here to give it the fire blast.
    const DYNAMITE_UNITS = new Set(['blast_jack', 'bootboomers']);

    // ── LINE OF SIGHT ──────────────────────────────────────────────────────
    // Solid things (the terrain list says "blocks") stop shots. Fences, posts
    // and cacti do not. Each one is treated as an oval around its base.
    function sightBlockers() {
      return (sim.mapData?.instances || []).map(inst => {
        const entry = sim.terrainCatalogFull?.[inst.terrain_type_id];
        const img = sim.terrainImages[inst.terrain_type_id];
        if (!img || inst.hidden_in_editor || entry?.visibility?.los_profile !== 'blocks') return null;
        const fp = entry.footprint?.size_in;
        const w = (fp?.w ? MAP_SIZE * (fp.w / 48) : img.naturalWidth) * (inst.scale || 1);
        const h = w * img.naturalHeight / Math.max(1, img.naturalWidth);
        return { x: inst.x, y: MAP_SIZE - inst.y + h * 0.65 - FEET_PX, rx: w * 0.4, ry: h * 0.3 };
      }).filter(Boolean);
    }

    // Can a model at posA see a model at posB?
    function canSee(posA, posB) {
      const a = P(posA), b = P(posB);
      return !sightBlockers().some(o => {
        // squash the oval into a circle of size 1, then find the line's closest point to it
        const ax = (a.x - o.x) / o.rx, ay = (a.y - o.y) / o.ry;
        const bx = (b.x - o.x) / o.rx, by = (b.y - o.y) / o.ry;
        if (ax * ax + ay * ay < 1 || bx * bx + by * by < 1) return false;   // standing in or on it
        const dx = bx - ax, dy = by - ay;
        const t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / (dx * dx + dy * dy || 1)));
        return Math.hypot(ax + dx * t, ay + dy * t) < 1;
      });
    }

    // Shield Aura reaches 6". A Dark Librarian (Formulae Master) stretches a Conjure Guard's to 9".
    function shielded(d) {
      return unitsNear(d, 9, true).some(x => x.skills.has('shield_aura') && (inchesBetween(d.pos, x.pos) <= 6 ||
        (/conjure guard/i.test(x.unit.name) && unitsNear(x, 12, true).some(y => y.skills.has('formulae_master')))));
    }
    // Yokai Knowledge: helps the Ranger, and friends within 6", against Titans.
    function yokaiVs(me, other) {
      return skillKey(other.unit.type) === 'titan' &&
        [me].concat(unitsNear(me, 6, true)).some(x => x.skills.has('yokai_knowledge'));
    }
    // Fortuna Charms: 3 per game, shared with friends within 12".
    function spendCharm(f) {
      const h = [f].concat(unitsNear(f, 12, true))
        .find(x => x.skills.has('fortuna_charms') && (x.st.charms ?? 3) > 0);
      if (!h) return false;
      setUnitState(h.fid, h.uid, { charms: (h.st.charms ?? 3) - 1 });
      simLog(f.unit.name + ' uses a Fortuna Charm to reroll a die.', 'event');
      return true;
    }
    // Crash Landing: everything within 3" takes 1 damage and is Pinned.
    function crashLand(f) {
      simLog('💥 ' + f.unit.name + ' crash lands!', 'combat');
      playFx('fire_explosion', f.key);
      inBlast(f, 3).forEach(x => {
        damageUnit(x.key, 1);
        const v = getUnitState(x.fid, x.uid);
        if (v && !v.out) setUnitState(x.fid, x.uid, { pinned: true });
      });
    }
    // Flechette Drop: once per turn, a 6" circle anywhere it flew over.
    function flechetteDrop(f, from) {
      const to = P(f.pos);
      let best = null;
      for (let i = 0; i <= 8; i++) {
        const spot = { x: from.x + (to.x - from.x) * i / 8, y: from.y + (to.y - from.y) * i / 8 };
        const inside = onTable().filter(x => x.key !== f.key && inchesBetween(spot, x.pos) <= 3);
        const foes = inside.filter(x => sideOf(x.key) !== sideOf(f.key)).length;
        const score = foes - (inside.length - foes);
        if (foes && score > 0 && (!best || score > best.score)) best = { score, inside };
      }
      if (!best) return;
      simLog(f.unit.name + ' drops flechettes on ' + best.inside.map(x => x.unit.name).join(', ') + '!', 'combat');
      best.inside.forEach(x => {
        const v = fighter(x.key);
        if (!v || v.st.out) return;
        const vo = { moved: 0, ranged: true, noCover: true, distance: inchesBetween(f.pos, v.pos), shieldAura: shielded(v) };
        const hit = rollAttack(f, v, vo);
        if (hit.critFail) return;
        sim.actor = f.fid;
        playFx('hit_sparks', x.key);
        applyHit(f, v, vo, hit);
      });
    }

    // Cut and Run: when shot at, dash up to 3" to cover before the dice are rolled.
    // The shot still happens. Anything carried is dropped where it started.
    // The computer only does it when it is in the open and carrying nothing.
    function cutAndRun(d) {
      if (!d.skills.has('cut_and_run') || d.st.pinned || d.st.panicked || d.skills.has('immobile')) return;
      if (carriedBy(d.key) || inCover(d.pos) || unitsNear(d, 1, false).length) return;
      const me = P(d.pos), spots = [];
      for (let dx = -4; dx <= 4; dx++) for (let dy = -4; dy <= 4; dy++) {
        const spot = { x: me.x + dx * GRID_PX, y: me.y + dy * GRID_PX };
        const far = gridDist(me.x, me.y, spot.x, spot.y);
        if (far > 0 && far <= 3 && edgeness(spot) < 0.9 && inCover(spot)) spots.push({ spot, far });
      }
      spots.sort((a, b) => a.far - b.far);
      if (spots.length && moveUnitToward(d.key, spots[0].spot.x, spots[0].spot.y, 3)) {
        simLog(d.unit.name + ' cuts and runs for cover!', 'move');
      }
    }

    // Resolve a full attack on the map.
    function resolveEngagement(attackerKey, defenderKey, showDialog, opts) {
      state.mission?.attacked(defenderKey);
      const a = fighter(attackerKey), d = fighter(defenderKey);
      if (!a || !d || a.st.out || d.st.out || !a.pos || !d.pos) return;
      const o = Object.assign({ moved: 0 }, opts);
      o.distance = inchesBetween(a.pos, d.pos);
      if (o.ranged === undefined) o.ranged = o.distance > 1;
      if (o.ranged && !canSee(a.pos, d.pos)) {
        if (showDialog !== false) simLog(a.unit.name + ' cannot see ' + d.unit.name + '.', 'combat');
        return null;
      }
      if (o.ranged) { cutAndRun(d); o.distance = inchesBetween(a.pos, d.pos); }
      // Stuck in a fight: worse at shooting, and no hiding behind terrain
      o.engaged    = o.ranged && unitsNear(a, 1, false).length > 0;
      o.cover      = state.mission?.inCab(d.key) || (inCover(d.pos) && unitsNear(d, 1, false).length === 0);
      o.shieldAura = shielded(d);
      o.yokaiAttack  = yokaiVs(a, d);
      o.yokaiDefense = yokaiVs(d, a);
      o.charm = () => spendCharm(a);
      o.flanking   = unitsNear(d, 1, false).some(x => x.key !== a.key);

      // Terror: test the first time this enemy gets into contact.
      if (!o.ranged && a.skills.has('terror') && !d.skills.has('fearless') && d.st.terrorRound !== state.round) {
        setUnitState(d.fid, d.uid, { terrorRound: state.round });
        testMorale(d.fid, d.uid);
      }

      sim.actor = a.fid;   // who gets the credit if this kills
      const r = rollAttack(a, d, o);
      if (a.st.ammo) setUnitState(a.fid, a.uid, { ammo: false });
      a.pos.status = 'fighting';
      const from = P(a.pos), to = P(d.pos);
      a.pos.face = facing(to.x - from.x, to.y - from.y);
      d.pos.face = facing(from.x - to.x, from.y - to.y);
      a.pos.attackUntil = performance.now() + 1100;
      a.pos.gun = !!o.ranged;
      d.pos.gun = false;
      if (!o.ranged) d.pos.attackUntil = a.pos.attackUntil;   // up close, both swing
      if (r.dodged) setUnitState(d.fid, d.uid, { dodged: true });
      if (showDialog !== false) showRollDialog(a.unit, d.unit, r.dice, r.successes, r.defense, r.damage, r.critFail, r.luckyBreak);

      // Dynamite goes off whether or not it does damage
      const boom = o.ranged && !r.critFail && DYNAMITE_UNITS.has(skillKey(a.unit.unitName || a.unit.base || a.unit.name));
      const burst = !boom && o.ranged && !r.critFail && blastRadius(a.skills) ? 'plasma_nova' : null;
      if (burst) playFx(burst, defenderKey, attackerKey);
      const hitFx = boom ? 'fire_explosion' : r.damage > 0 && !r.critFail ? (o.ranged ? 'hit_sparks' : 'sword_slash') : null;
      if (showDialog !== false) showCombatSpotlight(attackerKey, defenderKey, hitFx);
      if (boom) playFx('fire_explosion', defenderKey, attackerKey);
      if (r.critFail) { applyShaken(a.fid, a.uid); return r; }
      if (!o.ranged && r.damage > 0) playFx('sword_slash', defenderKey, attackerKey);
      // Who else is standing in the blast? Work it out before anyone falls.
      const radius = o.ranged ? blastRadius(a.skills) : 0;
      const caught = radius ? inBlast(d, radius) : [];

      applyHit(a, d, o, r);

      // Explosions hit everyone, friends and the thrower too. Each gets their own roll.
      if (caught.length) simLog('💥 The blast catches ' + caught.map(x => x.unit.name).join(', ') + '!', 'combat');
      caught.forEach(x => {
        const v = fighter(x.key);
        if (!v || v.st.out) return;
        const vo = { moved: 0, ranged: true, noCover: o.noCover, distance: inchesBetween(a.pos, v.pos),
          cover: inCover(v.pos) && unitsNear(v, 1, false).length === 0,
          shieldAura: shielded(v) };
        const hit = rollAttack(a, v, vo);
        if (hit.critFail) return;
        if (hit.dodged) setUnitState(v.fid, v.uid, { dodged: true });
        sim.actor = a.fid;
        applyHit(a, v, vo, hit);
      });
      return r;
    }

    // Blast 3", Brutal Blast 6", Savage Blast 9". 0 = not an explosive weapon.
    function blastRadius(skills) {
      return skills.has('savage_blast') ? 9 : skills.has('brutal_blast') || skills.has('massive_blast') ? 6 : skills.has('blast') ? 3 : 0;
    }
    function inBlast(target, radius) {
      return onTable().filter(x => x.key !== target.key && !x.st.out && inchesBetween(target.pos, x.pos) <= radius);
    }
    // The computer only throws if the blast catches no more friends than extra enemies.
    function safeThrow(thrower, target) {
      const radius = blastRadius(thrower.skills);
      if (!radius) return true;
      const caught = inBlast(target, radius);
      const friends = caught.filter(x => sideOf(x.key) === sideOf(thrower.key)).length;
      return friends <= caught.length - friends;
    }

    // Bloodless and Mechan units cannot be turned to stone.
    function stoneProof(f) {
      const tags = [].concat(f.unit.unit_tags || [], f.unit.flags || []).map(skillKey);
      return f.skills.has('bloodless') || tags.some(t => ['bloodless', 'mechan', 'mechanical', 'construct'].includes(t));
    }

    // Damage, morale and other effects of one attack roll.
    function applyHit(a, d, o, r) {
      const notes = r.notes.length ? ' [' + r.notes.join(', ') + ']' : '';
      if (r.damage > 0) {
        simLog(a.unit.name + ' deals ' + r.damage + ' damage to ' + d.unit.name + '!' + notes +
               ' (Q' + Math.max(0, d.st.quality - r.damage) + ' left)', 'combat');
        sim.striker = a.key;
        damageUnit(d.key, r.damage);
        sim.striker = null;
        if (profession(a.unit) === 'singer') awaken(a.key);
        const after = getUnitState(d.fid, d.uid);
        if (!after.out) testMorale(d.fid, d.uid);
        if (!after.out && !o.ranged && a.skills.has('venom') && !d.skills.has('bloodless')) {
          setUnitState(d.fid, d.uid, { venom: true });
        }
      } else {
        simLog(d.unit.name + ' blocked! (' + r.successes + ' vs D' + r.defense + ')' + notes, 'combat');
      }

      // Effects that only need a hit.
      if (r.hit && !getUnitState(d.fid, d.uid).out) {
        const authority = unitsNear(d, 6, true).some(x => x.skills.has('authority'));
        if ((a.skills.has('hex') || a.skills.has('suppression')) && !authority) {
          setUnitState(d.fid, d.uid, { rattled: true });
          if (profession(a.unit) === 'artist') awaken(a.key);
        }
        if (a.skills.has('blinding') && !d.skills.has('gas_mask') && !/shine_riders/.test(d.fid)) {
          const own = currentQueueItem()?.factionId === d.fid && currentQueueItem()?.unitId === d.uid;
          setUnitState(d.fid, d.uid, { blinded: true, blindFresh: own });
          simLog(d.unit.name + ' is Blinded!', 'combat');
        }
        if (a.skills.has('petrify') && o.ranged && !stoneProof(d)) {
          const stone = Math.min(3, (getUnitState(d.fid, d.uid).petrify || 0) + 1);
          setUnitState(d.fid, d.uid, { petrify: stone });
          simLog(d.unit.name + (stone >= 3 ? ' is turned to stone!' : ' is turning to stone (' + stone + ' of 3).'), 'combat');
        }
        if (a.skills.has('grapple') && !o.ranged) setUnitState(d.fid, d.uid, { pinned: true });
        if (a.skills.has('pinning_shot') && skillKey(d.unit.type) !== 'titan') setUnitState(d.fid, d.uid, { pinned: true });
      }
    }

    // Skills that use one action instead of a normal attack. Returns true if used.
    // 3-6: the Plugugly grows stronger. 1-2: it becomes a Sonderbar Ghoul, a Monster.
    function sonderbarInject(f, plug, roll) {
      const head = f.unit.name + ' injects ' + plug.unit.name + ' (rolled ' + roll + '): ';
      if (roll >= 3) {
        setUnitState(plug.fid, plug.uid, { boosted: true, quality: plug.st.quality + 2, defBonus: 1 });
        simLog(head + '+2 Quality, +1 Defense!', 'event');
        return;
      }
      // It joins the Monsters. With no Monsters in the game, it attacks everyone.
      const wild = state.factions.find(x => x.isMonster && canWin(x));
      setUnitState(plug.fid, plug.uid, { ghoul: true, turned: wild ? wild.id : 'ghoul' });
      simLog(head + 'it turns into a Sonderbar Ghoul!', 'event');
    }

    function useSpecialAction(f, foe, used) {
      const dist  = foe ? inchesBetween(f.pos, foe.pos) : Infinity;
      const reach = f.unit.range || 0;
      const once  = k => !used.has(k) && used.add(k);

      if (f.skills.has('rally')) {
        const shaken = unitsNear(f, 6, true).find(o => o.st.shaken);
        if (shaken && once('rally')) {
          setUnitState(shaken.fid, shaken.uid, { shaken: false });
          simLog(f.unit.name + ' rallies ' + shaken.unit.name + '.', 'event');
          playFx('level_up_pillar', shaken.key);
          return true;
        }
      }
      const lost = o => (o.unit.quality || 0) - o.st.quality;
      // VitaGood: 2 doses each. Restore 1 Quality, or clear Rattled / Venom.
      if (f.skills.has('vitagood_brew') && (f.st.brew ?? 2) > 0) {
        const hurt = [f].concat(unitsNear(f, 6, true)).find(o => o.st.venom || o.st.rattled || lost(o) > 0);
        if (hurt) {
          setUnitState(f.fid, f.uid, { brew: (f.st.brew ?? 2) - 1 });
          const fix = hurt.st.venom ? { venom: false } : lost(hurt) > 0 ? { quality: hurt.st.quality + 1 } : { rattled: false };
          setUnitState(hurt.fid, hurt.uid, fix);
          simLog(f.unit.name + ' gives ' + hurt.unit.name + ' a dose of VitaGood.', 'event');
          playFx('healing_aura', hurt.key);
          return true;
        }
      }
      // Blood Transfusion: give 1 of your own Quality to an adjacent friend.
      if (f.skills.has('blood_transfusion') && f.st.quality >= 3) {
        const weak = unitsNear(f, 1.5, true).find(o => lost(o) >= 2);
        if (weak && once('blood')) {
          setUnitState(weak.fid, weak.uid, { quality: weak.st.quality + 1 });
          setUnitState(f.fid, f.uid, { quality: f.st.quality - 1 });
          simLog(f.unit.name + ' gives blood to ' + weak.unit.name + '.', 'event');
          playFx('healing_aura', weak.key);
          return true;
        }
      }
      // Calamity Parade: once a game, saved for when 3+ friends are close.
      if (f.skills.has('calamity_parade') && !f.st.paraded && state.round >= 2) {
        const crowd = unitsNear(f, 6, true);
        if (crowd.length >= 3) {
          setUnitState(f.fid, f.uid, { paraded: true });
          crowd.forEach(o => {
            setUnitState(o.fid, o.uid, { paradeRound: state.round });
            playFx('level_up_pillar', o.key);
          });
          simLog(f.unit.name + ' starts a Calamity Parade! +1 die, +3" and Fearless this round.', 'event');
          return true;
        }
      }
      // Sonderbar Injection: once a game, with a Chemist Lackey and a Plugugly adjacent.
      if (f.skills.has('sonderbar_injection') && !f.st.injected && !f.st.turned) {
        const close = unitsNear(f, 1.5, true);
        const plug = close.find(o => skillKey(o.unit.name) === 'plugugly' && !o.st.boosted);
        if (plug && close.some(o => skillKey(o.unit.name) === 'chemist_lackey') && once('inject')) {
          setUnitState(f.fid, f.uid, { injected: true });
          sonderbarInject(f, plug, Math.floor(Math.random() * 6) + 1);
          return true;
        }
      }
      if (!foe) return false;
      if (f.skills.has('mark_target') && !f.st.markUsed && dist <= 12 && once('mark')) {
        setUnitState(f.fid, f.uid, { markUsed: true });
        setUnitState(foe.fid, foe.uid, { marked: true });
        simLog(f.unit.name + ' marks ' + foe.unit.name + '.', 'event');
        return true;
      }
      if (f.skills.has('mind_control') && dist <= 12 && once('mind')) {
        // Needs 2+ successes over Defense. The target then attacks its own nearest friend.
        const roll = rollQualityDice(dicePool(f.st));
        if (roll.successes - (foe.unit.defense || 0) >= 2) {
          const victim = unitsNear(foe, Math.max(1, foe.unit.range || 0), true)[0];
          simLog(f.unit.name + ' takes control of ' + foe.unit.name + '!', 'event');
          playFx('plasma_nova', foe.key);
          if (victim) resolveEngagement(foe.key, victim.key, false);
        } else {
          simLog(f.unit.name + ' fails to control ' + foe.unit.name + '.', 'event');
        }
        addNoise(NOISE_VALUES.ability, 'Mind Control');
        return true;
      }
      if (f.skills.has('brain_bloom') && reach > 0 && dist <= reach && canSee(f.pos, foe.pos) && once('bloom')) {
        playFx('plasma_nova', foe.key);
        const r = resolveEngagement(f.key, foe.key, false, { ranged: true, noCover: true });
        if (r && r.damage > 0) applyShaken(foe.fid, foe.uid);
        addNoise(NOISE_VALUES.ability, 'Brain Bloom');
        return true;
      }
      if (f.skills.has('unleashed_power') && dist <= Math.max(reach, 8) && canSee(f.pos, foe.pos) && once('wild')) {
        const m = rollWildMagic();
        sim.actor = f.fid;
        simLog(f.unit.name + ' unleashes wild magic! (rolled ' + m.roll + ')', 'event');
        playFx('arcane_portal', f.key);
        if (m.selfDamage) {
          const bystanders = unitsNear(f, 3, true);
          damageUnit(f.key, m.selfDamage);
          bystanders.forEach(o => damageUnit(o.key, 1));
          applyShaken(f.fid, f.uid);
        }
        if (m.damage) {
          const next = m.splash ? unitsNear(foe, 1, true)[0] : null;
          simLog(foe.unit.name + ' takes ' + m.damage + ' magic damage.', 'combat');
          playFx('lightning_strike', foe.key);
          damageUnit(foe.key, m.damage);
          if (profession(f.unit) === 'medium') awaken(f.key);
          if (next) damageUnit(next.key, m.splash);
          if (!getUnitState(foe.fid, foe.uid).out) testMorale(foe.fid, foe.uid);
        }
        addNoise(NOISE_VALUES.ritual, 'Wild Magic');
        return true;
      }
      return false;
    }

    // Move up to `inches` toward a point (canvas pixels). Returns inches moved.
    // Finds a way around terrain (breadth-first search over the 1" squares).
    function moveUnitToward(key, targetX, targetY, inches) {
      const pos = sim.unitPositions[key];
      if (!pos) return 0;
      const flying = fighter(key)?.skills.has('flying');
      const trucking = !!(carriedBy(key)?.truck && state.mission?.truckWalls());
      const start = P(pos);
      const size = Math.floor(MAP_SIZE / GRID_PX);
      const clamp = v => Math.max(0, Math.min(size - 1, v));
      const sx = clamp(Math.floor(start.x / GRID_PX)), sy = clamp(Math.floor(start.y / GRID_PX));
      const tx = clamp(Math.floor(targetX / GRID_PX)), ty = clamp(Math.floor(targetY / GRID_PX));
      // nobody may leave the table, flyers included; flyers ignore buildings
      const wall = (x, y) => isOffBoard(x * GRID_PX + GRID_PX / 2, y * GRID_PX + GRID_PX / 2) ||
        (!flying && ((!!sim.blockedSquares && sim.blockedSquares.has(x + ',' + y)) || isDeep(x, y) ||
          (trucking && groundAt(mid(x), mid(y) + FEET_PX) === 'ford')));
      const mid  = v => v * GRID_PX + GRID_PX / 2;
      const far  = (x, y) => tableInches(mid(x), mid(y), mid(tx), mid(ty));
      // Neighbour squares, plus "knight" hops so straight table lines cost their true length
      const HOPS = [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1],
                    [2,1],[2,-1],[-2,1],[-2,-1],[1,2],[1,-2],[-1,2],[-1,-2]]
        .map(([dx, dy]) => ({ dx, dy, inches: tableInches(0, 0, dx * GRID_PX, dy * GRID_PX),
          over: Math.abs(dx) === 2 ? [[dx / 2, 0], [dx / 2, dy]] : Math.abs(dy) === 2 ? [[0, dy / 2], [dx, dy / 2]] : [] }));

      // Shortest walk, in inches, to every square we could reach
      const first = sy * size + sx;
      const from = new Map([[first, -1]]), cost = new Map([[first, 0]]), done = new Set();
      const heap = [[0, first]];
      const push = item => {
        let i = heap.push(item) - 1;
        for (let up; i && heap[up = (i - 1) >> 1][0] > item[0]; i = up) heap[i] = heap[up];
        heap[i] = item;
      };
      const pop = () => {
        const top = heap[0], end = heap.pop();
        if (heap.length) {
          let i = 0;
          for (let c = 1; c < heap.length; c = 2 * i + 1) {
            if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++;
            if (heap[c][0] >= end[0]) break;
            heap[i] = heap[c]; i = c;
          }
          heap[i] = end;
        }
        return top;
      };
      let best = first, bestFar = far(sx, sy);
      while (heap.length && bestFar > 0) {
        const [c, n] = pop();
        if (done.has(n)) continue;
        done.add(n);
        const x = n % size, y = Math.floor(n / size);
        const d = far(x, y);
        if (d < bestFar) { best = n; bestFar = d; }
        HOPS.forEach(h => {
          const nx = x + h.dx, ny = y + h.dy, m = ny * size + nx;
          if (nx < 0 || ny < 0 || nx >= size || ny >= size || done.has(m)) return;
          // a model inside terrain may walk out
          if (!wall(x, y) && (wall(nx, ny) || h.over.some(([ox, oy]) => wall(x + ox, y + oy)))) return;
          // wading a ford is half speed
          const wading = !flying && groundAt(mid(nx), mid(ny) + FEET_PX) === 'ford';
          const total = c + h.inches * (wading ? 2 : 1);
          if (cost.has(m) && cost.get(m) <= total) return;
          cost.set(m, total);
          from.set(m, n);
          push([total, m]);
        });
      }

      const path = [];
      for (let n = best; from.get(n) !== -1; n = from.get(n)) path.unshift(n);
      // Walk as far as allowed (the first step is always allowed), never ending on another model
      for (let i = path.length - 1; i >= 0; i--) {
        if (inches < 1 || (i > 0 && cost.get(path[i]) > inches + 0.25)) continue;
        const x = mid(path[i] % size);
        const y = mid(Math.floor(path[i] / size));
        const taken = Object.entries(sim.unitPositions).some(([k, o]) => k !== key && o && !o.staged &&
          o.status !== 'routed' && Math.floor(P(o).x / GRID_PX) === Math.floor(x / GRID_PX) &&
          Math.floor(P(o).y / GRID_PX) === Math.floor(y / GRID_PX));
        if (taken) continue;
        pos.targetX = x;
        pos.targetY = y;
        pos.mapX = x;
        pos.mapY = MAP_SIZE - y;
        pos.status = 'moving';
        return Math.max(1, Math.round(cost.get(path[i])));
      }
      return 0;
    }

    // One unit's turn: two actions.
    // spent = what was already used (walking onto the table is one Move).
    // ── BLOTTO BURSTER ──────────────────────────────────────────────────────
    // Runs at the biggest crowd of enemies and bursts. Also bursts when taken out.
    const BURST_INCHES = 3, SLUDGE_INCHES = 2;
    const isBurster = unit => !!unit && skillsOf(unit).has('blotto_burst');

    function burst(f) {
      const near = inBlast(f, BURST_INCHES);
      const at = P(f.pos);
      (state.sludge = state.sludge || []).push({ x: at.x, y: at.y });
      simLog('💥 ' + f.unit.name + ' bursts!', 'combat');
      near.forEach(x => { if (d6() >= 3) damageUnit(x.key, 1); });
    }

    function bursterTurn(f) {
      const speed = (f.unit.move || 0);
      for (let action = 0; action < 2 && !getUnitState(f.fid, f.uid).out; action++) {
        const foes = onTable().filter(x => !x.st.out && sideOf(x.key) !== sideOf(f.key));
        if (!foes.length) break;
        // most enemies packed together; the nearest one if it is a tie
        const crowd = x => foes.filter(y => inchesBetween(x.pos, y.pos) <= BURST_INCHES).length;
        const goal = foes.sort((a, b) => crowd(b) - crowd(a) || inchesBetween(f.pos, a.pos) - inchesBetween(f.pos, b.pos))[0];
        const touching = () => foes.some(x => inchesBetween(f.pos, x.pos) <= 1);
        if (!touching() && !f.st.pinned) {
          const step = moveUnitToward(f.key, P(goal.pos).x, P(goal.pos).y, speed);
          if (step) simLog(f.unit.name + ' charges the crowd (' + step + '").', 'move');
        }
        if (touching()) damageUnit(f.key, getUnitState(f.fid, f.uid).quality);
      }
      updateControl();
      setTimeout(() => { if (f.pos.status !== 'routed') f.pos.status = 'idle'; }, 500);
    }

    // Ending a turn in sludge can hurt.
    function sludgeCheck(key) {
      const f = fighter(key);
      if (!f || !f.pos || f.st.out || f.skills.has('flying')) return;
      const inside = (state.sludge || []).some(s => inchesBetween(f.pos, s) <= SLUDGE_INCHES);
      if (inside && d6() <= 3) { simLog(f.unit.name + ' is burned by the sludge!', 'combat'); damageUnit(key, 1); }
    }

    function drawSludge(ctx) {
      (state.sludge || []).forEach(s => {
        ctx.save();
        ctx.fillStyle = 'rgba(40, 190, 110, .45)';
        ctx.strokeStyle = 'rgba(20, 90, 55, .9)'; ctx.lineWidth = 6;
        ctx.beginPath();   // a 2" circle looks squashed on the slanted table
        ctx.ellipse(s.x, s.y, SLUDGE_INCHES * INCH_X * Math.SQRT2, SLUDGE_INCHES * INCH_Y * Math.SQRT2, 0, 0, Math.PI * 2);
        ctx.fill(); ctx.stroke();
        ctx.restore();
      });
    }

    // The burst: a strip of 9 pictures, 32 px each (top row right, bottom row left).
    // It plays once and the last picture, the splat, stays.
    // ── CROW QUEEN: CONSECRATED GROUND ──────────────────────────────────
    // Ladies in Waiting set down Demesne Markers (6" of ground each). The Regent Black
    // carries 12" with her. Her court is steadier there, enemies are slower, and
    // an Objective on it is hers until an enemy stands on it.
    const DEMESNE_INCHES = 6, REGENT_INCHES = 12, MAX_OBELISKS = 3, DEMESNE_SLOW = 1, TOPPLE_NEEDS = 2;
    const CROWN = 'crow_queen';
    const demesne = () => (state.obelisks || []).map(o => ({ pos: o, r: DEMESNE_INCHES }))
      .concat(onTable().filter(o => o.fid === CROWN && o.skills.has('consecration_engine')).map(o => ({ pos: o.pos, r: REGENT_INCHES })));
    const onDemesne = pos => demesne().some(z => inchesBetween(pos, z.pos) <= z.r);
    const mayBreak = f => f.fid !== CROWN && !f.st.friend;

    const carriesObelisk = (f, key) => f.fid === CROWN && f.skills.has('deploy_demesne_marker') &&
      !(state.obelisks || []).some(o => o.by === key) && (state.obelisks || []).length < MAX_OBELISKS;

    function demesneAction(f, used) {
      const stones = state.obelisks || (state.obelisks = []);
      if (mayBreak(f)) {
        const i = stones.findIndex(o => inchesBetween(f.pos, o) <= 1.5);
        if (i < 0 || used.has('topple')) return false;
        used.add('topple');
        if (rollQualityDice(dicePool(f.st)).successes < TOPPLE_NEEDS) {
          simLog(f.unit.name + ' heaves at a Demesne Marker. It holds.', 'event');
          return true;
        }
        stones.splice(i, 1); updateControl();
        simLog(f.unit.name + ' topples a Demesne Marker!', 'event');
        return true;
      }
      if (f.fid !== CROWN || !f.skills.has('deploy_demesne_marker') || used.has('obelisk')) return false;
      if (!carriesObelisk(f, unitKey(f.fid, f.uid)) || stones.some(o => inchesBetween(f.pos, o) <= DEMESNE_INCHES)) return false;
      const claim = (state.objectives || []).find(o => !o.gone && !o.carrier && !o.scatter && inchesToObjective(f.pos, o) <= DEMESNE_INCHES);
      if (!claim) return false;
      used.add('obelisk');
      const me = P(f.pos), them = P(claim), len = Math.hypot(them.x - me.x, them.y - me.y);
      const dx = len > 1 ? (them.x - me.x) / len : 1, dy = len > 1 ? (them.y - me.y) / len : 0;
      stones.push({ by: unitKey(f.fid, f.uid), x: me.x + dx * 2.5 * GRID_PX, y: me.y + dy * 2.5 * GRID_PX }); updateControl();
      simLog(f.unit.name + ' raise a Demesne Marker. This ground is the Crown\'s.', 'event');
      return true;
    }

    // Enemies with nothing better to do go and knock a Demesne Marker over.
    function obeliskErrand(f) {
      if (!mayBreak(f)) return null;
      const near = (state.obelisks || []).filter(o => inchesBetween(f.pos, o) <= 6)
        .sort((a, b) => inchesBetween(f.pos, a) - inchesBetween(f.pos, b))[0];
      return near ? P(near) : null;
    }

    // The circle is painted on the ground; the obelisks stand up later.
    function drawDemesneGround(ctx) {
      demesne().forEach(z => {
        ctx.save();
        ctx.fillStyle = 'rgba(200, 160, 40, .16)';
        ctx.strokeStyle = 'rgba(70, 50, 90, .8)'; ctx.lineWidth = 5; ctx.setLineDash([18, 12]);
        ctx.beginPath();
        ctx.ellipse(z.pos.x, z.pos.y, z.r * INCH_X * Math.SQRT2, z.r * INCH_Y * Math.SQRT2, 0, 0, Math.PI * 2);
        ctx.fill(); ctx.stroke();
        ctx.restore();
      });
    }

    function drawDemesne(ctx) {
      const size = SPRITE_DRAW_SIZE * mapSpriteScale;
      (state.obelisks || []).forEach(o => drawTokenArt(ctx, 'demesne_marker', o.x, o.y - size * 0.4));
    }

    const HOVERERS = ['The Pale One'];
    const boomImages = {};
    function drawBoom(ctx, pos, since) {
      const name = pos.byChoice ? 'blotto_burster_attack_boom' : 'blotto_burster_death_boom';
      if (!boomImages[name]) { boomImages[name] = new Image(); boomImages[name].src = SHEET_BASE + name + '.png'; }
      const img = boomImages[name];
      if (!img.complete || !img.naturalWidth) return;
      const frame = Math.max(0, Math.min(8, Math.floor(since / 140)));
      const size = SPRITE_DRAW_SIZE * mapSpriteScale * 2;
      ctx.save();
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(img, frame * 32, pos.face === 'left' ? 32 : 0, 32, 32, pos.x - size / 2, pos.y - size / 2, size, size);
      ctx.restore();
    }

    function simulateActivation(fid, uid, spent) {
      const f = fighter(unitKey(fid, uid));
      if (f && f.pos && !f.st.out && isBurster(f.unit)) { sim.actor = sideOf(f.key); bursterTurn(f); }
      else normalActivation(fid, uid, spent);
      sludgeCheck(unitKey(fid, uid));
    }

    function normalActivation(fid, uid, spent) {
      const key = unitKey(fid, uid);
      const f   = fighter(key);
      if (!f || !f.pos || f.st.out) return;

      sim.actor = sideOf(key);
      setUnitState(fid, uid, { dodged: false });
      const used  = new Set();
      if (f.skills.has('regeneration') && f.st.quality < f.unit.quality && d6() >= 5) {
        setUnitState(fid, uid, { quality: f.st.quality + 1 });
        f.st.quality += 1;
        simLog(f.unit.name + ' regenerates 1 Quality.', 'event');
      }
      const stone = f.st.petrify || 0;
      if (stone >= 3) {                       // the whole turn goes to breaking free
        setUnitState(fid, uid, { petrify: stone - 1 });
        simLog(f.unit.name + ' cracks some of the stone off.', 'event');
        return;
      }
      // 2 of 3: stuck in place. With nobody in reach, it spends the turn breaking one off.
      if (stone === 2 && !unitsNear(f, Math.max(1, f.unit.range || 0), false).length) {
        setUnitState(fid, uid, { petrify: 1 });
        simLog(f.unit.name + ' cracks some of the stone off.', 'event');
        return;
      }
      if (stone >= 2) { setUnitState(fid, uid, { pinned: true }); f.st.pinned = true; }
      let fullSpeed = (f.unit.move || 0) + (f.skills.has('fast') ? 2 : 0) + (f.st.paradeRound === state.round ? 3 : 0);
      // Stoke the Boiler: burn 1 coal for +3" Move and +1 attack die this activation.
      const coal = f.skills.has('stoke_the_boiler') ? (f.st.coal ?? 3) : 0;
      if (coal > 0) {
        setUnitState(fid, uid, { coal: coal - 1, stoked: true });
        Object.assign(f.st, { coal: coal - 1, stoked: true });
        fullSpeed += 3;
        simLog(f.unit.name + ' stokes the boiler (' + (coal - 1) + ' coal left).', 'event');
      }
      if (fid === CROWN && onDemesne(f.pos) && f.st.shaken) {
        setUnitState(fid, uid, { shaken: false });
        f.st.shaken = false;
      }
      const drag = fid !== CROWN && onDemesne(f.pos) ? DEMESNE_SLOW : 0;
      if (stone) fullSpeed = Math.max(0, fullSpeed - 2);
      let speed = fullSpeed - drag;
      const slowIfCarrying = () => {
        const t = carriedBy(key);
        const heavy = t && /artifact|relic|engine/i.test(t.type + ' ' + t.label) && !f.skills.has('load_and_carry');
        speed = t?.truck ? (t.speed ?? TRUCK_SPEED) : state.mission?.isRider(key) ? 0 : (heavy ? Math.ceil(fullSpeed / 2) : fullSpeed) - drag;
      };
      slowIfCarrying();
      if (f.st.blinded) speed = Math.ceil(speed / 2);
      // a driver only moves by driving (once a turn); the other action can still shoot
      const canMove = () => speed > 0 && !f.skills.has('immobile') && !f.st.pinned && !carriedBy(key)?.truck;
      let actions = spent ? 1 : 2, moved = spent || 0, attacked = false, loud = 0;

      const nearestFoe = () => {
        const n = findNearestEnemy(sideOf(key), P(f.pos));
        return n.key ? fighter(n.key) : null;
      };

      if (f.st.panicked) {
        const foe = nearestFoe();
        actions = 0;                       // one action is lost, the other is spent fleeing
        if (foe && canMove()) {
          const me = P(f.pos), them = P(foe.pos);
          moveUnitToward(key, me.x * 2 - them.x, me.y * 2 - them.y, speed);
          simLog(f.unit.name + ' flees!', 'move');
        }
      }

      // A befriended monster fights if an enemy is within 8". Otherwise its
      // Ranger (within 6") can escort it toward the nearest edge.
      const near = f.st.friend && nearestFoe();
      if (f.st.friend && !(near && inchesBetween(f.pos, near.pos) <= 8)) {
        actions = 0;
        const escorted = onTable()
          .some(o => o.fid === f.st.friend && inchesBetween(f.pos, o.pos) <= 6);
        if (escorted && canMove()) {
          const exit = nearestExit(f.pos);
          moveUnitToward(key, exit.x, exit.y, speed);
          tryExit(fighter(key));
        }
      }

      const liftOff = P(f.pos);
      // Barely Controlled: move at least 6" first, or pass a Quality test, or crash.
      if (f.skills.has('barely_controlled') && actions > 0) {
        const foe = nearestFoe();
        const aim = (foe && pickGoal(f, foe)) || (foe && P(foe.pos)) || { x: 2048, y: 2028 };
        const me = P(f.pos), dx = aim.x - me.x, dy = aim.y - me.y, len = Math.hypot(dx, dy) || 1;
        const reach = Math.max(len, 9 * GRID_PX);   // overshoot a close target
        const step = canMove() ? moveUnitToward(key, me.x + dx / len * reach, me.y + dy / len * reach, speed) : 0;
        if (step) { actions--; moved += step; updateControl(); simLog(f.unit.name + ' swoops ' + step + '".', 'move'); }
        if (step < 6 && !rollQualityDice(dicePool(f.st)).successes) { crashLand(f); actions = 0; }
      }

      while (actions-- > 0 && !getUnitState(fid, uid).out) {
        const foe = nearestFoe();
        if (demesneAction(f, used)) continue;
        if (lodgeAction(f, used)) { Object.assign(f, fighter(key)); continue; }
        const got = greatReady(f);
        if (got && actions >= 1) { greatWorking(f, got); actions = 0; continue; }   // Full Action
        if (greatAction(f, used)) { slowIfCarrying(); continue; }
        if (!f.st.turned && (state.mission ? state.mission.action(f, used) : doGoalAction(f, used))) { slowIfCarrying(); continue; }
        let errand = state.mission ? (!f.st.turned ? state.mission.errand(f) : null) : greatErrand(f) || lodgeErrand(f) ||
          (!f.st.turned && hasGoals() && canWin(getFactionById(fid)) ? goalErrand(f) : null) ||
          (!state.mission && !f.st.turned ? obeliskErrand(f) : null);
        if ((errand?.once && moved) || used.has('disengage')) errand = null;   // backed off to shoot
        const wheel = carriedBy(key)?.truck ? carriedBy(key) : null;
        if (errand && (wheel ? !used.has('drive') && !f.st.pinned : canMove()) && (wheel || !(foe && inchesBetween(f.pos, foe.pos) <= 1))) {
          const step = moveUnitToward(key, errand.x, errand.y, speed);
          if (step) {
            moved += step;
            updateControl();
            if (wheel) { used.add('drive'); if (state.mission) state.mission.drove(f); else driveTruck(f, wheel, step); simLog(f.unit.name + ' drives ' + step + '".', 'move'); }
            if (errand.exit && tryExit(fighter(key))) break;
            continue;
          }
        }
        const blindPal = unitsNear(f, 1.5, true).find(o => o.st.blinded);
        if (blindPal && !f.st.blinded) {
          setUnitState(blindPal.fid, blindPal.uid, { blinded: false });
          simLog(f.unit.name + ' cleans ' + blindPal.unit.name + '\'s eyes.', 'event');
          continue;
        }
        if (useSpecialAction(f, f.st.blinded ? null : foe, used)) continue;
        const dist = foe ? inchesBetween(f.pos, foe.pos) : Infinity;
        const meleeOk = foe && (!foe.skills.has('flying') || f.skills.has('flying'));
        const goal = pickGoal(f, foe);
        // Walk to an Objective first, then use the second action to fight
        if (goal?.objective && !moved && !used.has('disengage') && !(dist <= 1) && canMove() &&
            inchesToObjective(f.pos, goal.objective) > CONTROL_INCHES) {
          const step = moveUnitToward(key, goal.x, goal.y, speed);
          if (step) {
            moved += step;
            updateControl();
            simLog(f.unit.name + ' heads for ' + goal.objective.label + ' (' + step + '").', 'move');
            continue;
          }
        }

        const gun = f.st.blinded ? 0 : f.unit.range || 0;
        if (dist <= 1 && gun > 1 && actions > 0 && f.skills.has('disengage') && canMove() && !used.has('disengage')) {
          used.add('disengage');
          const me = P(f.pos), them = P(foe.pos);
          const dx = me.x - them.x, dy = me.y - them.y, len = Math.hypot(dx, dy) || 1, far = speed * GRID_PX;
          const step = moveUnitToward(key, me.x + dx / len * far, me.y + dy / len * far, speed);
          if (step) {
            updateControl();
            simLog(f.unit.name + ' disengages and backs away ' + step + '".', 'move');
            continue;
          }
        }
        const upHigh = x => x.skills.has('flying') && !f.skills.has('flying');   // can only be shot, even up close
        const inRange = foe && gun > 1 && (dist > 1 || !meleeOk)
          ? unitsNear(f, gun, false).filter(x => inchesBetween(f.pos, x.pos) > 1 || upHigh(x))
              .sort((x, y) => (state.mission?.prefers(f, y.key) ? 1 : 0) - (state.mission?.prefers(f, x.key) ? 1 : 0) ||
                inchesBetween(f.pos, x.pos) - inchesBetween(f.pos, y.pos))
          : [];
        const shot = inRange.find(x => canSee(f.pos, x.pos) && safeThrow(f, x));

        if (foe && dist <= 1 && meleeOk) {
          const charged = moved >= 3;
          // A unit with First Strike that gets charged hits first.
          const quick = u => u.skills.has('first_strike') || u.skills.has('quick_draw');
          if (charged && quick(foe) && !quick(f)) {
            resolveEngagement(foe.key, key, false, { ranged: false });
            if (getUnitState(fid, uid).out) break;
          }
          const r = resolveEngagement(key, foe.key, true, { ranged: false, moved });
          loud = Math.max(loud, NOISE_VALUES.melee);
          attacked = true;
          moved = 0;
          const dead = getUnitState(foe.fid, foe.uid).out;
          if (r && dead && f.skills.has('relentless') && canMove()) {
            const next = nearestFoe();
            if (next) moveUnitToward(key, P(next.pos).x, P(next.pos).y, 2);
          }
        } else if (shot) {
          simLog(f.unit.name + ' fires at ' + shot.unit.name + '!', 'combat');
          resolveEngagement(key, shot.key, true, { ranged: true });
          loud = Math.max(loud, NOISE_VALUES.shot);
          attacked = true;
        } else if (canMove() && goal) {
          const step = moveUnitToward(key, goal.x, goal.y, speed);
          if (!step) break;
          moved += step;
          updateControl();
          simLog(f.unit.name + (inRange.length ? ' has no safe, clear shot and moves ' : ' advances ') + step + '".', 'move');
        } else {
          break;
        }
      }

      if (f.skills.has('flechette_drop') && f.skills.has('flying') && !getUnitState(fid, uid).out && !f.st.panicked) {
        flechetteDrop(fighter(key), liftOff);
      }
      setUnitState(fid, uid, { stoked: false });
      if (f.skills.has('silent')) loud = 0;

      // Noise counts once per turn (the loudest attack), not once per swing
      if (loud) addNoise(loud, 'Attack');

      if (!attacked && f.skills.has('runner') && canMove()) {
        const foe = nearestFoe();
        if (foe) moveUnitToward(key, P(foe.pos).x, P(foe.pos).y, speed);
      }

      updateControl();

      setTimeout(() => {
        if (f.pos.status !== 'routed') f.pos.status = 'idle';
        f.pos.frameIdx = 0;
      }, attacked ? 1200 : 500);
    }

    // ── THE LODGE (Eaters of Thyr) ──────────────────────────────────────────
    // Members "Awaken" by doing their Working. Three Awakened members of one
    // recipe, within 3", holding 1 Mort and 1 Thyr Pearl, merge into an Arisen.
    const LODGE = 'eaters_of_thyr';
    const profession = u => skillKey(u?.name || '').replace(/^the_/, '');
    const isMember = f => f && f.fid === LODGE && Object.values(f.unit.mech || {}).some(m => m.trigger);
    const lodgeOn = () => state.factions.some(fa => fa.id === LODGE);
    const members = () => onTable().filter(isMember);
    const held = (key, kind) => (state.materials || []).find(m => m.holder === key && !m.spent && (!kind || m.kind === kind));
    const looseStuff = kind => (state.materials || []).filter(m => !m.holder && !m.spent && m.kind === kind);
    const stuffName = kind => kind === 'mort' ? 'Mort' : kind === 'thyr' ? 'THYR' : 'a Thyr Pearl';
    const recipes = () => (getFactionById(LODGE)?.summons || []).map(a => ({
      arisen: a, needs: Object.values(a.mech || {}).find(m => m.recipe)?.recipe || [] })).filter(r => r.needs.length);

    function addMaterial(kind, x, y) {
      (state.materials = state.materials || []).push({ kind, x, y: MAP_SIZE - y, holder: null, spent: false });
    }

    // A dead monster's Mort can be taken 3 times. Other Mort is a single portion.
    const MORT_TAKINGS = 3;
    function takeMort(pool, key) {
      if (!(pool.uses > 1)) { pool.holder = key; return pool; }
      pool.uses -= 1;
      const portion = { kind: 'mort', x: pool.x, y: pool.y, holder: key, spent: false };
      state.materials.push(portion);
      return portion;
    }
    function useMort(m) { if (m.uses > 1) m.uses -= 1; else m.spent = true; }

    // Scenario caches: 2 Mort and 2 Pearls near the middle of the table.
    function placeMaterials() {
      state.materials = [];
      state.sludge = [];
      state.obelisks = [];
      // The Great Working needs THYR. If the Scenario placed none, drop one at random.
      if (bishopOn() && !(state.objectives || []).some(o => o.carriable && /thyr/i.test(o.type + ' ' + o.label))) {
        const s = freeSpot(MAP_SIZE / 2 + (Math.random() * 16 - 8) * GRID_PX, MAP_SIZE / 2 + (Math.random() * 10 - 5) * GRID_PX);
        addMaterial('thyr', s.x, s.y);
      }
      if (!lodgeOn()) return;
      const mid = MAP_SIZE / 2;
      [['mort', -6, 3], ['mort', 6, -3], ['pearl', -3, -4], ['pearl', 3, 4]].forEach(([kind, dx, dy]) => {
        const s = freeSpot(mid + dx * GRID_PX, mid + dy * GRID_PX);
        addMaterial(kind, s.x, s.y);
      });
    }

    function awaken(key) {
      const f = fighter(key);
      if (!isMember(f) || f.st.awake || f.st.out) return;
      setUnitState(f.fid, f.uid, { awake: true });
      const work = Object.values(f.unit.mech).find(m => m.trigger);
      simLog('✦ ' + f.unit.name + ' AWAKENS! (' + work.name.replace('Working — ', '') + ')', 'event');
      playFx('level_up_pillar', key);
    }

    const materialAt = (f, m) => gridDist(P(f.pos).x, P(f.pos).y, m.x, MAP_SIZE - m.y);

    // Three living, Awakened members of this recipe, one of them `f` (null if none).
    function trioFor(f, needs) {
      if (!needs.includes(profession(f.unit))) return null;
      const trio = [f];
      for (const job of needs.filter(n => n !== profession(f.unit))) {
        const pick = members().filter(o => o.st.awake && profession(o.unit) === job && !o.st.panicked)
          .sort((a, b) => inchesBetween(f.pos, a.pos) - inchesBetween(f.pos, b.pos))[0];
        if (!pick) return null;
        trio.push(pick);
      }
      return trio;
    }

    function communion(f) {
      if (!f.st.awake || f.st.panicked) return false;
      for (const { arisen, needs } of recipes()) {
        const trio = trioFor(f, needs);
        if (!trio) continue;
        const close = trio.every(a => trio.every(b => a === b || inchesBetween(a.pos, b.pos) <= 3));
        const engaged = trio.some(a => unitsNear(a, 1, false).length);
        const stuff = ['mort', 'pearl'].map(kind => trio.map(o => held(o.key, kind)).find(Boolean));
        if (!close || engaged || !stuff.every(Boolean)) continue;

        const faction = getFactionById(LODGE);
        const id = arisen.id + '_' + faction.allUnits.length;
        const quality = Math.min(arisen.quality, trio.reduce((sum, o) => sum + o.st.quality, 0));
        const spot = P(f.pos);
        faction.allUnits.push(Object.assign({}, arisen, { id }));
        // activated: it first acts next round
        state.unitState[unitKey(LODGE, id)] = { quality, out: false, activated: true, lastRoll: null,
          shaken: trio.some(o => o.st.shaken && !arisen.special.includes('fearless')) };
        sim.unitPositions[unitKey(LODGE, id)] = { x: spot.x, y: spot.y, mapX: spot.x, mapY: MAP_SIZE - spot.y,
          animName: 'idle', frameIdx: 0, frameTimer: 0, vx: 0, vy: 0, status: 'idle' };
        playFx('arcane_portal', unitKey(LODGE, id));
        stuff.forEach(m => { m.spent = true; m.holder = null; });
        trio.forEach(o => {
          [carriedBy(o.key), held(o.key, 'mort'), held(o.key, 'pearl')].forEach(item => {
            if (!item) return;
            item.x = spot.x; item.y = MAP_SIZE - spot.y;
            item.carrier = null; item.holder = null;
          });
          // Merged, not killed: no death score and no morale tests
          setUnitState(o.fid, o.uid, { out: true, merged: true });
          o.pos.status = 'routed';
        });
        simLog('👁 GRAND COMMUNION! ' + trio.map(o => o.unit.name).join(' + ') + ' become ' + arisen.name +
               ' (Q' + quality + ')', 'round');
        const goals = goalsFor(LODGE) || [];
        goals.forEach(g => {
          const r = readGoal(g.text), once = LODGE + ':' + g.name;
          if (r?.kind !== 'manifest' || state.scored[once]) return;
          state.scored[once] = true;
          award(LODGE, r.vp, g.name);
        });
        refreshScore();
        return true;
      }
      return false;
    }

    // Lodge jobs that take one action. Returns true if it used the action.
    function lodgeAction(f, used) {
      if (!isMember(f) || f.st.turned) return false;
      if (communion(f)) return true;
      const job = profession(f.unit);

      const find = (state.materials || []).find(m => !m.spent && !m.holder && !held(f.key, m.kind) && materialAt(f, m) <= 1);
      if (find && !used.has('gather')) {
        used.add('gather');
        if (find.kind === 'mort') takeMort(find, f.key); else find.holder = f.key;
        simLog(f.unit.name + ' gathers ' + stuffName(find.kind) + '.', 'event');
        if (job === 'undertaker' && find.kind === 'mort') awaken(f.key);
        return true;
      }
      // Take an item from a member standing next to you, so the trio has both
      if (f.st.awake && !used.has('take')) {
        const give = unitsNear(f, 1.5, true).filter(isMember).map(o => held(o.key)).find(m => m && !held(f.key, m.kind));
        const inTrio = recipes().some(r => trioFor(f, r.needs));
        if (give && inTrio && !recipes().some(r => trioFor(f, r.needs)?.some(o => o.key === give.holder))) {
          used.add('take');
          give.holder = f.key;
          simLog(f.unit.name + ' is handed ' + stuffName(give.kind) + '.', 'event');
          return true;
        }
      }
      if (f.skills.has('heal') && !used.has('heal')) {
        const hurt = unitsNear(f, 1.5, true).find(o => o.st.quality < o.unit.quality);
        if (hurt) {
          used.add('heal');
          const gain = Math.min(f.st.awake ? 2 : 1, hurt.unit.quality - hurt.st.quality);
          setUnitState(hurt.fid, hurt.uid, { quality: hurt.st.quality + gain });
          simLog(f.unit.name + ' heals ' + hurt.unit.name + ' (+' + gain + ').', 'event');
          playFx('healing_aura', hurt.key);
          awaken(f.key);
          return true;
        }
      }
      if (job === 'architect' && !f.st.awake &&
          (state.objectives || []).some(o => !o.gone && inchesToObjective(f.pos, o) <= 1)) {
        simLog(f.unit.name + ' studies the site.', 'event');
        awaken(f.key);
        return true;
      }
      return false;
    }

    // ── THE GREAT WORKING (Feast Bishop) ───────────────────────────────────
    // Once a game: fetch Mort (from any dead monster) and 1 THYR
    // to the Bishop. Worth 4 VP and one boon.
    function bishopOn() {
      return state.factions.some(fa => (fa.allUnits || []).some(u => skillsOf(u).has('great_working')));
    }
    const isThyr = o => !o.gone && o.carriable && /thyr/i.test(o.type + ' ' + o.label);
    const mortLoot = () => (state.materials || []).filter(m => m.kind === 'mort' && !m.spent);
    const thyrLoot = () => (state.materials || []).filter(m => m.kind === 'thyr' && !m.spent);
    const thyrHeldBy = key => thyrLoot().find(m => m.holder === key) || (state.objectives || []).find(o => isThyr(o) && o.carrier === key);
    const waitingBishop = fid => onTable().find(o => o.fid === fid && o.skills.has('great_working') && !o.st.worked);
    // Where a token or piece of loot is right now (with its carrier, if it has one)
    function stuffAt(t) {
      const who = t.holder || t.carrier;
      const pos = who && sim.unitPositions[who];
      return pos ? P(pos) : { x: t.x, y: MAP_SIZE - t.y };
    }
    const inchesToStuff = (f, t) => { const a = P(f.pos), b = stuffAt(t); return gridDist(a.x, a.y, b.x, b.y); };

    function greatReady(f) {
      if (!f.skills.has('great_working') || f.st.worked || unitsNear(f, 1, false).length) return null;
      const reach = unitsNear(f, 3, true).some(o => /devourer adept/i.test(o.unit.name)) ? 6 : 3;
      const close = t => inchesToStuff(f, t) <= reach;
      const mort = mortLoot().find(close);
      const thyr = thyrLoot().find(close) || (state.objectives || []).find(o => isThyr(o) && close(o));
      return mort && thyr ? { mort, thyr } : null;
    }
    function greatWorking(f, got) {
      useMort(got.mort);
      if (got.thyr.carriable) { got.thyr.gone = true; got.thyr.carrier = null; } else got.thyr.spent = true;
      setUnitState(f.fid, f.uid, { worked: true });
      simLog('✦ ' + f.unit.name + ' performs the GREAT WORKING!', 'event');
      playFx('arcane_portal', f.key);
      award(f.fid, 4, 'The Great Working');
      const friends = unitsNear(f, 8, true).concat(fighter(f.key));
      const hurt = friends.filter(o => o.st.quality < o.unit.quality);
      if (hurt.reduce((n, o) => n + o.unit.quality - o.st.quality, 0) >= 2) {
        // EXCESS: heal 2 in total, then a 1 on a d6 costs one of them 1 damage
        let left = 2;
        hurt.forEach(o => {
          const gain = Math.min(left, o.unit.quality - o.st.quality);
          if (gain) { setUnitState(o.fid, o.uid, { quality: o.st.quality + gain }); playFx('healing_aura', o.key); left -= gain; }
        });
        simLog('EXCESS: the Monsterologists feast and heal.', 'event');
        if (d6() === 1) damageUnit(hurt[0].key, 1);
      } else {
        friends.forEach(o => { setUnitState(o.fid, o.uid, { supremeRound: state.round }); playFx('level_up_pillar', o.key); });
        simLog('SUPREMACY: +1 die and Fearless this round.', 'event');
      }
      refreshScore();
    }

    // Pick up Mort or THYR when standing next to it. Returns true if it used the action.
    function greatAction(f, used) {
      if (f.st.turned || f.skills.has('great_working') || !waitingBishop(f.fid) || used.has('fetch')) return false;
      const mort = mortLoot().find(m => !m.holder && inchesToStuff(f, m) <= 1);
      const loot = thyrLoot().find(m => !m.holder && inchesToStuff(f, m) <= 1);
      const cache = (state.objectives || []).find(o => isThyr(o) && !o.carrier && inchesToStuff(f, o) <= 1);
      if (mort && !held(f.key, 'mort')) {
        takeMort(mort, f.key);
        simLog(f.unit.name + ' scoops up the Mort.', 'event');
      } else if ((loot || cache) && !thyrHeldBy(f.key)) {
        used.add('fetch');
        // Thyr burns careless hands
        if (!rollQualityDice(Math.max(0, dicePool(f.st) - 1)).successes) {
          simLog(f.unit.name + ' is burned by the Thyr!', 'combat');
          playFx('fire_explosion', f.key);
          sim.actor = null;
          damageUnit(f.key, 2);
          return true;
        }
        if (loot) loot.holder = f.key; else { cache.carrier = f.key; cache.controlled_by = null; }
        reporter(f.key).loot += 1;
        simLog(f.unit.name + ' picks up the THYR.', 'event');
      } else return false;
      used.add('fetch');
      playFx('coin_burst', f.key);
      return true;
    }

    // Where a fetcher should walk (null = no fetching job right now).
    function greatErrand(f) {
      if (f.st.turned || f.skills.has('great_working') || f.skills.has('immobile')) return null;
      const bishop = waitingBishop(f.fid);
      if (!bishop) return null;
      const toBishop = { x: P(bishop.pos).x, y: P(bishop.pos).y, errand: true };
      const mine = thyrHeldBy(f.key) || mortLoot().find(m => m.holder === f.key);
      if (mine) return toBishop;
      const mates = onTable().filter(o => o.fid === f.fid && o.key !== f.key && !o.skills.has('immobile'));
      const free = t => !t.holder && !t.carrier && !mates.some(o => inchesToStuff(o, t) < inchesToStuff(f, t));
      // Mort first, then THYR
      const want = mortLoot().find(free) || thyrLoot().find(free) || (state.objectives || []).find(o => isThyr(o) && free(o));
      return want ? Object.assign(stuffAt(want), { errand: true }) : null;
    }

    // Where a Lodge member should walk (null = no Lodge job right now).
    function lodgeErrand(f) {
      if (!isMember(f) || f.st.turned) return null;
      const job = profession(f.unit);
      const toStuff = m => ({ x: m.x, y: MAP_SIZE - m.y, errand: true });
      const nearest = list => list.sort((a, b) => materialAt(f, a) - materialAt(f, b))[0];
      const toModel = o => ({ x: P(o.pos).x, y: P(o.pos).y, errand: true });

      if (job === 'undertaker' && !f.st.awake) {
        const m = nearest(looseStuff('mort'));
        if (m) return toStuff(m);
      }
      // Fetch whatever the Lodge is missing, if you are the closest free member
      for (const kind of ['pearl', 'mort']) {
        if (members().some(o => held(o.key, kind))) continue;
        const m = nearest(looseStuff(kind));
        if (m && !members().some(o => o.key !== f.key && !held(o.key) && materialAt(o, m) < materialAt(f, m))) return toStuff(m);
      }
      if (job === 'doctor') {
        const hurt = unitsNear(f, 10, true).find(o => o.st.quality < o.unit.quality);
        if (hurt) return toModel(hurt);
      }
      if (job === 'architect' && !f.st.awake) {
        const o = (state.objectives || []).filter(x => !x.gone)
          .sort((a, b) => inchesToObjective(f.pos, a) - inchesToObjective(f.pos, b))[0];
        if (o) return { x: o.x, y: MAP_SIZE - o.y, errand: true };
      }
      const carrying = held(f.key);
      for (const { needs } of recipes()) {
        // A carrier outside the recipe brings the item over to it
        if (carrying) {
          const other = members().find(o => o.st.awake && needs.includes(profession(o.unit)));
          const ready = other && trioFor(other, needs);
          if (ready && !ready.some(o => o.key === f.key) && !ready.some(o => held(o.key, carrying.kind))) return toModel(other);
        }
        if (!f.st.awake) continue;
        const trio = trioFor(f, needs);
        if (!trio) continue;
        const spots = trio.map(o => P(o.pos));
        return { x: spots.reduce((s, q) => s + q.x, 0) / 3, y: spots.reduce((s, q) => s + q.y, 0) / 3, errand: true };
      }
      // No job right now: stay near the others in the recipe closest to ready.
      const plan = recipes().map(r => r.needs.map(job2 => members().filter(o => profession(o.unit) === job2)
          .sort((a, b) => (!!b.st.awake - !!a.st.awake) || inchesBetween(f.pos, a.pos) - inchesBetween(f.pos, b.pos))[0]))
        .filter(trio => trio.every(Boolean) && trio.some(o => o.key === f.key))
        .sort((a, b) => b.filter(o => o.st.awake).length - a.filter(o => o.st.awake).length)[0];
      const foeInReach = unitsNear(f, Math.max(1, f.unit.range || 0), false).length;
      if (plan && !foeInReach) {
        const others = plan.filter(o => o.key !== f.key);
        if (others.some(o => inchesBetween(f.pos, o.pos) > 3)) {
          const spots = others.map(o => P(o.pos));
          return { x: spots.reduce((s, q) => s + q.x, 0) / 2, y: spots.reduce((s, q) => s + q.y, 0) / 2, errand: true };
        }
      }
      return null;
    }

    // Soul Siphon: an enemy nearby fails Morale, a wounded friend gets 1 back.
    function soulSiphon(failed) {
      const eater = onTable().find(o => o.skills.has('soul_siphon') && sideOf(o.key) !== sideOf(failed.key) &&
        inchesBetween(o.pos, failed.pos) <= 6 && o.st.siphonRound !== state.round);
      if (!eater) return;
      const hurt = [eater, ...unitsNear(eater, 6, true)].filter(o => o.fid === LODGE && o.st.quality < o.unit.quality)
        .sort((a, b) => a.st.quality - b.st.quality)[0];
      if (!hurt) return;
      setUnitState(eater.fid, eater.uid, { siphonRound: state.round });
      setUnitState(hurt.fid, hurt.uid, { quality: hurt.st.quality + 1 });
      simLog(eater.unit.name + ' siphons a soul: ' + hurt.unit.name + ' +1.', 'event');
    }

    // ── ITEM PICTURES (assets/sprites/tokens/<name>.png) ──────────────────────
    // Square frames side by side (1 or 4). 16 px = the size of a normal model.
    // Until a picture loads, the plain lettered circle shows.
    const tokenArt = {};
    const ART_BOOST = 6;
    // Where each new picture touches the ground: [bottom row, width] in art pixels.
    const ART_FEET = { ingot_pile: [13, 13], cask: [15, 11], coal_bin: [14, 15], spare_parts: [13, 15] };
    function drawTokenArt(ctx, name, x, y, shrink, frame) {
      let a = tokenArt[name];
      if (!a) {
        const img = new Image();
        a = tokenArt[name] = { img, ready: false };
        img.onload = () => {
          a.ready = img.naturalWidth % img.naturalHeight === 0;
          // A big sharp copy, so pixels stay even when the table is zoomed out.
          a.big = document.createElement('canvas');
          a.big.width = img.naturalWidth * ART_BOOST; a.big.height = img.naturalHeight * ART_BOOST;
          const g = a.big.getContext('2d');
          g.imageSmoothingEnabled = false;
          g.drawImage(img, 0, 0, a.big.width, a.big.height);
        };
        img.src = SHEET_BASE + 'tokens/' + name + '.png';
      }
      if (!a.ready) return false;
      const c = a.img.naturalHeight, frames = a.img.naturalWidth / c;
      const n = frame === undefined ? Math.floor(performance.now() / 220) : frame;
      const size = SPRITE_DRAW_SIZE * mapSpriteScale * c / 16 * (shrink || 1);
      ctx.save();
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      const b = c * ART_BOOST;
      ctx.drawImage(a.big, (n % frames) * b, 0, b, b, x - size / 2, y - size / 2, size, size);
      ctx.restore();
      return true;
    }

    // Mort gets smaller each time some is taken: [picture, size] for 1, 2, 3 takings left.
    const MORT_LOOKS = {
      normal: [['small', 1], ['medium', 0.75], ['medium', 1]],
      big:    [['small', 1.5], ['medium', 1.5], ['large', 0.8]],
    };
    const MORT_SPREAD_MS = 300;   // time for each frame as the pool spreads

    // Returns false while the picture is still loading.
    function drawMortPool(ctx, m, x, y) {
      const left = Math.max(1, Math.min(3, m.uses || 1));
      const [look, size] = MORT_LOOKS[m.big ? 'big' : 'normal'][left - 1];
      if (m.born && left === MORT_TAKINGS) {
        const since = performance.now() - m.born - FALL_TIME;   // wait for the body to fall
        if (since < 0) return true;
        if (since < MORT_SPREAD_MS * 4) {
          return drawTokenArt(ctx, 'mort_spread_' + look, x, y, size, Math.floor(since / MORT_SPREAD_MS));
        }
      }
      return drawTokenArt(ctx, 'mort_shimmer_' + look, x, y, size);
    }

    // Which picture an Objective uses: [on the ground, when carried].
    // First match wins. Only people keep the flag and name.
    const ITEM_LOOKS = [
      [/\b(oil|fuel)\b/i,                             'fuel_can'],
      [/doomshine/i,                                  'doomshine_barrel'],
      [/thyr/i,                                       'thyr_large', 'thyr_carried'],
      [/silver|ingot|\blead\b|\bore\b|loot/i,           'ingot_pile', 'silver_ingot'],
      [/\bcoal\b/i,                                  'coal_bin'],
      [/crate|suppl|cargo/i,                          'crate_pile', 'crate'],
      [/coal|train/i,                                 'coal_bin'],
      [/engine|machin|generator|derail|wreck|parts/i, 'spare_parts'],
      [/cask|contamin|foul|water/i,                   'cask'],
      [/medicine|ammo/i,                              'crate_pile', 'crate'],
      [/ritual|sanctuary|altar|artifact|circle/i,     'magic_circle'],
    ];
    const PEOPLE = /informant|civilian|hostage|captive|prisoner|prison|ally|animal/i;
    // Objectives with no telling name. In a campaign battle they match the region.
    const REGION_LOOKS = {
      Mine: ['ingot_pile'], Town: ['crate_pile', 'cask', 'coal_bin'], Thyr: ['thyr_large'],
      Ruin: ['magic_circle'], Wilds: ['spare_parts', 'cask', 'crate_pile'],
    };
    const ANY_LOOKS = ['crate_pile', 'ingot_pile', 'spare_parts', 'coal_bin', 'cask'];
    // These get only a soft glow underneath, so the picture stays easy to see.
    const QUIET_LOOKS = ['ingot_pile', 'coal_bin', 'spare_parts', 'cask', 'magic_circle'];
    const isQuiet = obj => !obj.truck && QUIET_LOOKS.includes((itemArt(obj) || [])[0]);

    function itemArt(obj) {
      const t = obj.type + ' ' + obj.label;
      if (obj.part) return ['fuel_can', 'fuel_can'];
      if (obj.truck || PEOPLE.test(t)) return null;
      const found = ITEM_LOOKS.find(([words]) => words.test(t));
      if (found) return [found[1], found[2] || found[1]];
      const looks = REGION_LOOKS[battle?.kind] || ANY_LOOKS;
      const look = looks[(Number(String(obj.id).replace(/\D/g, '')) || 0) % looks.length];
      return [look, look === 'ingot_pile' ? 'silver_ingot' : look === 'crate_pile' ? 'crate' : look];
    }

    // Things being carried are drawn on top of the model that has them.
    function drawCarried(ctx) {
      const size = SPRITE_DRAW_SIZE * mapSpriteScale;
      const count = {};
      const show = (key, name, letter, colour) => {
        const pos = sim.unitPositions[key];
        if (!pos) return;
        const n = count[key] = (count[key] || 0) + 1;   // a second item goes on the other side
        const horse = isMounted(fighter(key)?.unit);    // horses are big: hang things lower and wider
        const x = pos.x + (n % 2 ? 1 : -1) * size * (horse ? 0.6 : 0.4), y = pos.y + size * (horse ? 0.45 : 0.15);
        if (drawTokenArt(ctx, name, x, y, 0.6)) return;
        ctx.fillStyle = colour;
        ctx.beginPath(); ctx.arc(x, y, GRID_PX * 0.4, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#222';
        ctx.fillText(letter, x, y);
      };
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = 'bold ' + Math.round(GRID_PX * 0.7) + 'px sans-serif';
      (state.objectives || []).filter(o => o.carrier && !o.gone && !o.truck).forEach(o =>
        show(o.carrier, (itemArt(o) || ['', 'crate'])[1], 'O', '#ffd600'));
      (state.materials || []).filter(m => m.holder && !m.spent).forEach(m => {
        if (m.kind === 'mort') show(m.holder, 'mort_shimmer_small', 'M', '#e9dcc0');
        else show(m.holder, 'thyr_carried', m.kind === 'thyr' ? 'T' : 'P', '#4de3d0');
      });
      ctx.restore();
    }

    // Mort, THYR and Pearls on the map, and a star over each Awakened member.
    function drawMaterials(ctx) {
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = 'bold ' + Math.round(GRID_PX * 0.8) + 'px sans-serif';
      const standing = (sim.mapData?.instances || []).map(terrainBox).filter(t => t && !t.flat);
      (state.materials || []).filter(m => !m.spent).forEach(m => {
        const carrier = m.holder && sim.unitPositions[m.holder];
        if (carrier) { m.x = carrier.x; m.y = MAP_SIZE - carrier.y; return; }
        const x = m.x, y = MAP_SIZE - m.y;
        if (m.kind === 'mort') {                  // gore lies on the ground, never on a roof
          const half = SPRITE_DRAW_SIZE * mapSpriteScale * (m.big ? 0.75 : 0.5);
          const covers = coversFor(standing, { x, y }, half);
          let drawn = true;
          const paint = c => { drawn = drawMortPool(c, m, x, y); };
          if (covers.length) drawBehindTerrain(ctx, { x, y }, half, covers, paint, 0); else paint(ctx);
          if (drawn) return;
        } else if (drawTokenArt(ctx, 'thyr_small', x, y)) return;
        ctx.fillStyle = m.kind === 'mort' ? '#e9dcc0' : m.kind === 'thyr' ? '#8cff4f' : '#4de3d0';
        ctx.beginPath(); ctx.arc(x, y, GRID_PX * 0.5, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#222';
        ctx.fillText(m.kind === 'mort' ? 'M' : m.kind === 'thyr' ? 'T' : 'P', x, y);
      });
      ctx.fillStyle = '#ff4f9a';
      ctx.font = 'bold ' + Math.round(GRID_PX * 1.3) + 'px sans-serif';
      members().filter(f => f.st.awake).forEach(f => ctx.fillText('✦', f.pos.x, f.pos.y - GRID_PX * 1.6));
      ctx.restore();
    }

    // ── SCORING (data/src/05_quickstart.json) ──────────────────────────────
    // 3 Objectives, 6 rounds. Most Objectives at the end of Round 6 wins.
    const LAST_ROUND = 6;
    const MAX_ROUND_PAYS = 4;   // an "every round" goal pays at most this many times
    const CONTROL_INCHES = 3;

    // Every faction in the scenario can win, Monsters included. Wandering encounter
    // monsters with no Monsters faction in the scenario cannot.
    const canWin = fa => fa.id !== 'encounters';

    // Snap to a free square, spiralling out if terrain is in the way.
    // For things lying on the ground: not on top of a building or rail car.
    function openSpot(cx, cy) {
      const hidden = (x, y) => (sim.cover || []).some(c =>
        Math.abs(x - c.x) < c.w + GRID_PX / 2 && y + FEET_PX > c.top && y < c.top + c.h);
      return freeSpot(cx, cy, hidden);
    }

    function freeSpot(cx, cy, avoid) {
      for (let r = 0; r < 12; r++) {
        for (let dx = -r; dx <= r; dx++) {
          for (let dy = -r; dy <= r; dy++) {
            const x = (Math.floor(cx / GRID_PX) + dx) * GRID_PX + GRID_PX / 2;
            const y = (Math.floor(cy / GRID_PX) + dy) * GRID_PX + GRID_PX / 2;
            if (!isSquareBlocked(x, y, null) && !avoid?.(x, y)) return { x, y };
          }
        }
      }
      return { x: cx, y: cy };
    }

    // Board tokens. A scenario objective can be several tokens (a "group").
    function placeObjectives(list) {
      const mid = MAP_SIZE / 2;
      const spots = [[-22, 0], [0, 0], [22, 0], [-11, -9], [11, 9], [11, -9], [-11, 9], [0, -16], [0, 16],
                     [-33, 1], [33, -1], [-2, 6]];
      return list.slice(0, spots.length).map((item, i) => {
        const truck = isTruck({ type: item.type || '', label: item.name });
        const spot = truck ? freeSpot(TRUCK_START.x, TRUCK_START.y)
                           : openSpot(mid + spots[i][0] * GRID_PX, mid + spots[i][1] * GRID_PX);
        // objectives are stored with y flipped, like the rest of the map data
        return { id: 'obj_' + i, group: item.group, haul: item.haul, x: spot.x, y: MAP_SIZE - spot.y, type: item.type || 'capture',
                 truck, facing: 5, driven: 0,
                 carriable: !truck && CARRIABLE.test((item.type || '') + ' ' + item.name),
                 label: item.name.slice(0, 24), controlled_by: null };
      });
    }

    // Resource scatter from the Scenario Builder. Some are carried off for 1 VP,
    // the rest are used where they sit. Each works once. None count as Objectives
    // for control goals.
    const SCATTER_SPOTS = [[-15, 6], [15, -6], [4, 11]];
    const SCATTER_USE = { 'Ammo Crate': 'ammo', 'Parts Pile': 'repair', 'Food and Water': 'calm', 'Medicine Crate': 'heal' };
    function scatterItems(scn) {
      const mid = MAP_SIZE / 2;
      return (scn.resource_scatter || []).slice(0, SCATTER_SPOTS.length).map((item, i) => {
        const spot = openSpot(mid + SCATTER_SPOTS[i][0] * GRID_PX, mid + SCATTER_SPOTS[i][1] * GRID_PX);
        const use = SCATTER_USE[item.name] || null;
        return { id: 'scatter_' + (i + 2), scatter: true, use, haul: use ? 0 : 1, x: spot.x, y: MAP_SIZE - spot.y,
                 type: 'scatter', truck: false, driven: 0, carriable: !use, label: item.name, controlled_by: null };
      });
    }

    function useScatter(f, o) {
      const hurt = f.st.quality < f.unit.quality;
      const machine = ['tank', 'titan'].includes(skillKey(f.unit.type)) ||
        [].concat(f.unit.unit_tags || []).map(skillKey).some(t => t === 'mechanical' || t === 'construct');
      let change = null;
      if (o.use === 'ammo' && !f.st.ammo) change = { ammo: true };
      else if (o.use === 'calm' && f.st.shaken) change = { shaken: false };
      else if (o.use === 'heal' && hurt) change = { quality: f.st.quality + 1 };
      else if (o.use === 'repair' && hurt && machine) change = { quality: f.st.quality + 1 };
      if (!change) return false;
      setUnitState(f.fid, f.uid, change);
      o.gone = true;
      simLog(f.unit.name + ' uses the ' + o.label + '.', 'event');
      playFx('healing_aura', f.key);
      return true;
    }

    // The scenario lists its objectives, and how many tokens each one has.
    function tokensFor(scn) {
      const list = [];
      (scn.objectives || []).forEach((o, group) => {
        if (o.type === 'cargo_vehicle') o = { ...o, type: 'scattered_crates', name: 'Cargo Crates' };
        const marker = (scn.objective_markers || []).find(m => m.type === o.type);
        const count = Math.min(3, parseInt(marker?.count) || 1);
        for (let i = 0; i < count; i++) list.push({ group, i, type: o.type, haul: o.haul, name: (o.name || 'Objective') + (count > 1 ? ' ' + (i + 1) : '') });
      });
      list.sort((a, b) => a.i - b.i || a.group - b.group);
      return list.length ? list : [1, 2, 3].map((n, group) => ({ group, name: 'Objective ' + n }));
    }

    // ── VICTORY POINTS (the scenario's own faction goals) ───────────────────
    // Goals are written as sentences, so only the kinds below can be counted:
    //   round  "+N VP per round controlled"      scored at the end of every round
    //   end    "+N VP base" / "at game end"      scored once, if you control it at the end
    //   kill   "+N VP per monster eliminated"    scored for each monster you remove
    // plus three finales: monsters alive, hold everything, hold the centre 3 rounds.
    // Anything about extracting, escorting, converting etc. is listed as not counted.
    function readGoal(text) {
      const t = String(text || '');
      let m;
      if ((m = t.match(/(\d+) VP per monster eliminated/i))) return { kind: 'kill', vp: +m[1] };
      if ((m = t.match(/(\d+) VP if an Arisen is manifested/i))) return { kind: 'manifest', vp: +m[1] };
      if ((m = t.match(/(\d+) VP if (\d+)\+ monster units alive/i))) return { kind: 'alive', vp: +m[1], need: +m[2] };
      if ((m = t.match(/(\d+) VP if you hold all objectives/i))) return { kind: 'all', vp: +m[1] };
      if ((m = t.match(/(\d+) VP if .*holds center objective for (\d+)/i))) return { kind: 'centre', vp: +m[1], need: +m[2] };
      if ((m = t.match(/(\d+) VP if Boss exits with .*?before Round (\d+)/i))) return { kind: 'boss', vp: +m[1], before: LAST_ROUND };
      if ((m = t.match(/(\d+) VP if all objectives extracted/i))) return { kind: 'allout', vp: +m[1] };
      if ((m = t.match(/(\d+) VP per monster safely escorted off/i))) {
        return { kind: 'escort', vp: +m[1], ally: +(t.match(/(\d+) VP if befriended and fighting/i)?.[1] || 0) };
      }
      if ((m = t.match(/(\d+) VP per (?:thyr|[\w-]+ crate|crate|parts)\b.*extracted/i))) return { kind: 'each', vp: +m[1] };
      if ((m = t.match(/(\d+) VP if no permanent terrain is destroyed/i))) return { kind: 'intact', vp: +m[1] };
      m = t.match(/(\d+) VP/i);
      if (!m) return null;
      if (/extract|exit with it|off board/i.test(t) &&
          !/\bper\b|monster|vehicle|animal|specimen|captive|entit|deny|denied|prevent|first faction/i.test(t)) {
        return { kind: 'extract', vp: +m[1], before: /before Round \d+/i.test(t) ? LAST_ROUND : 99 };
      }
      if (/per round (you )?(control|controlled|territory held)/i.test(t)) return { kind: 'round', vp: +m[1] };
      if (/\bper\b|escort|extract|exit|convert|befriend|avoid|redirect|destroy|captur|terrain|if /i.test(t)) return null;
      return { kind: 'end', vp: +m[1] };
    }

    function goalsFor(fid) {
      const card = state.scenarioSave?.victory_conditions?.[fid];
      if (!card) return null;
      // Match each goal to its objective by name ("Feed — Thyr Cache"); otherwise by position.
      const names = (state.scenarioSave.objectives || []).map(o => o.name);
      const list = (card.objectives || []).map((o, i) => {
        const named = names.findIndex(n => n && String(o.name).includes(n));
        // In a campaign every goal must count: one the simulator can't judge means "hold it at the end".
        const vp = battle && !readGoal(o.vp) ? (String(o.vp).match(/\d+/)?.[0] || 2) + ' VP at game end' : o.vp;
        return { name: o.name, text: vp, group: named >= 0 ? named : i };
      });
      if (card.finale) list.push({ name: card.finale.name, text: card.finale.vp, group: null });
      return list;
    }

    const hasGoals = () => !!(state.scenarioSave?.victory_conditions || state.mission);

    function award(fid, vp, why) {
      state.vp[fid] = (state.vp[fid] || 0) + vp;
      simLog(getFactionById(fid).name + ' +' + vp + ' VP: ' + why, 'round');
    }

    const holds = (fid, group) => (state.objectives || []).some(o => o.group === group && o.controlled_by === fid);

    // Called at the end of every round; `last` is true for the final round.
    function scoreRound(last) {
      if (state.mission) return state.mission.endRound(last);
      // A fuel can still in someone's hands when the game ends is worth a little.
      if (last) (state.objectives || []).filter(o => o.carrier && !o.gone && isOil(o)).forEach(o => {
        const holder = fighter(o.carrier);
        if (holder && !getFactionById(holder.fid)?.isMonster) award(holder.fid, OIL_HELD_VP, 'holding ' + o.label);
      });
      state.factions.filter(canWin).forEach(fa => {
        const goals = goalsFor(fa.id);
        if (!goals) {   // no written goals: 2 VP per Objective held at the end
          if (last && scoreOf(fa.id)) award(fa.id, 2 * scoreOf(fa.id), 'Objectives held');
          return;
        }
        goals.forEach(g => {
          const r = readGoal(g.text);
          if (!r) return;
          const once = fa.id + ':' + g.name;
          if (r.kind === 'round' && holds(fa.id, g.group) && (state.scored[once] || 0) < MAX_ROUND_PAYS) {
            state.scored[once] = (state.scored[once] || 0) + 1;
            award(fa.id, r.vp, g.name);
          }
          if (r.kind === 'end' && last && holds(fa.id, g.group)) award(fa.id, r.vp, g.name);
          if (r.kind === 'escort' && r.ally && last) {
            onTable().filter(o => o.st.friend === fa.id)
              .forEach(o => award(fa.id, r.ally, o.unit.name + ' fights alongside'));
          }
          if (r.kind === 'all' && !state.scored[once] && scoreOf(fa.id) === state.objectives.filter(o => !o.gone && !o.scatter).length) {
            state.scored[once] = true;
            award(fa.id, r.vp, g.name);
          }
          if (r.kind === 'centre') {
            const mid = state.objectives.filter(o => !o.gone && !o.scatter).sort((x, y) => Math.abs(x.x - MAP_SIZE / 2) - Math.abs(y.x - MAP_SIZE / 2))[0];
            state.streak[once] = mid?.controlled_by === fa.id ? (state.streak[once] || 0) + 1 : 0;
            if (state.streak[once] === r.need) award(fa.id, r.vp, g.name);
          }
          if (r.kind === 'intact' && last && getActiveUnits(fa).length) award(fa.id, r.vp, g.name);
          if (r.kind === 'alive' && last) {
            const own = getActiveUnits(fa).filter(u => !getUnitState(fa.id, u.id).friend && !getUnitState(fa.id, u.id).turned);
            const ghouls = Object.values(state.unitState).filter(s => s.ghoul && !s.out && s.turned === fa.id);
            if (own.length + ghouls.length >= r.need) award(fa.id, r.vp, g.name);
          }
        });
      });
      refreshScore();
    }

    // "+N VP per monster eliminated", counted the moment it happens.
    function scoreKill(victimFid, isGhoul) {
      const by = sim.actor;
      if (!by || by === victimFid || !(isGhoul || getFactionById(victimFid)?.isMonster)) return;
      (goalsFor(by) || []).forEach(g => {
        const r = readGoal(g.text);
        if (r?.kind === 'kill') award(by, r.vp, g.name);
      });
      refreshScore();
    }

    // ── CARRYING AND ESCORTING ──────────────────────────────────────────────
    // A faction with an "extract" goal can pick a token up (1 action) and walk
    // it off any table edge. Relics and artifacts slow the carrier to half speed
    // (not with Carry), as in the objective vault. Thyr and supplies do not.
    // A Ranger with the matching Befriend skill can befriend a monster, then
    // escort it off the table (the Ranger must stay within 6").
    const CARRIABLE = /doomshine|barrel|thyr|cache|supply|crate|artifact|salvage|engine|cargo|wagon|component|prize|resource|\b(oil|fuel)\b/i;
    // Big things need a big hauler: a unit with Carry, a Tank or a Titan.
    const HEAVY = /engine|cargo|wagon|vehicle/i;
    const canLift = (f, o) => !HEAVY.test(o.type + ' ' + o.label) ||
      f.skills.has('load_and_carry') || ['tank', 'titan'].includes(skillKey(f.unit.type));
    const EXTRACT_KINDS = ['extract', 'boss', 'allout', 'each'];

    // ── THE CARGO TIGER TRUCK (data/src/240_objective_vault.json, cargo_vehicle) ──
    // Parked, it is an Objective anyone can fight over. A Cargo Tiger can get in and
    // drive it to the far side: speed 6", 1 VP per 6" driven, +5 VP if it arrives.
    const isTruck = () => false;   // the truck is only in truck missions
    const canDrive = f => /cargo tiger/i.test(f.unit.name);
    const freeTruck = () => (state.objectives || []).find(o => o.truck && !o.gone && !o.carrier);
    const TRUCK_SPEED = 8, TRUCK_MILE = 6, TRUCK_VP = 1, TRUCK_ARRIVES_VP = 5;
    const TRUCK_CLOSE = 4;   // inches from the far side that counts as arrived
    const TRUCK_START = { x: 2048, y: 2028 }, TRUCK_GOAL = { x: 2048 + 983, y: 2028 - 492 };

    function driveTruck(f, truck, inches) {
      truck.driven += inches;
      for (; inches > 0 && truck.paid < Math.floor(truck.driven / TRUCK_MILE); truck.paid++) {
        award(f.fid, TRUCK_VP, truck.label + ' rolls on');
      }
      refreshScore();
    }

    // Which of the six pictures shows the truck heading this way (screen directions)
    function truckFacing(dx, dy) {
      if (Math.abs(dx) < Math.abs(dy) * 0.3) return dy > 0 ? 2 : 3;
      return dy > 0 ? (dx > 0 ? 0 : 1) : (dx > 0 ? 5 : 4);
    }

    const wants = (fid, kinds) => (goalsFor(fid) || []).some(g => kinds.includes(readGoal(g.text)?.kind));
    const carriedBy = key => (state.objectives || []).find(o => o.carrier === key && !o.gone);
    const loose = () => (state.objectives || []).filter(o => o.carriable && !o.gone && !o.carrier);
    const isOil = o => /\b(oil|fuel)\b/i.test(o.type + ' ' + o.label);
    const OIL_VP = 4, OIL_HELD_VP = 1;   // carried off the table / still held at the end
    const mayTake = (fid, o) => wants(fid, EXTRACT_KINDS) || ((isOil(o) || o.haul) && !getFactionById(fid)?.isMonster);

    // The table is a diamond. 1 = on the very edge, 0 = the middle.
    const edgeness = p => Math.abs(p.x - 2048) / 1966 + Math.abs(p.y - 2028) / 983;
    function nearestExit(pos) {
      const p = P(pos), dx = p.x - 2048, dy = p.y - 2028;
      // Step straight toward the closest side of the diamond
      const t = Math.max(0, 1 - edgeness(p)) / 2;
      return { x: p.x + (dx < 0 ? -1 : 1) * t * 1966, y: p.y + (dy < 0 ? -1 : 1) * t * 983, exit: true };
    }

    function leaveTable(fid, uid) {
      setUnitState(fid, uid, { out: true, exited: true });
      const pos = sim.unitPositions[unitKey(fid, uid)];
      if (pos) { const p = P(pos); Object.assign(pos, { x: p.x, y: p.y, targetX: undefined, targetY: undefined, status: 'routed' }); }
    }

    // Has this unit (carrier or befriended monster) reached the edge?
    function tryExit(f) {
      if (!f.pos || f.st.out) return false;
      if (state.mission) return state.mission.tryExit(f);
      const token = carriedBy(f.key);
      // the truck has arrived once it is near its spot on the far side; anyone else must reach an edge
      const p = P(f.pos);
      if (token?.truck ? gridDist(p.x, p.y, TRUCK_GOAL.x, TRUCK_GOAL.y) > TRUCK_CLOSE : edgeness(p) < 0.9) return false;
      if (token?.truck) {
        simLog(f.unit.name + ' drives ' + token.label + ' safely across!', 'event');
        token.gone = true;
        leaveTable(f.fid, f.uid);
        award(f.fid, TRUCK_ARRIVES_VP, token.label + ' arrives');
        refreshScore();
        return true;
      }
      if (token) {
        simLog(f.unit.name + ' carries ' + token.label + ' off the table!', 'event');
        token.gone = true;
        leaveTable(f.fid, f.uid);
        scoreExtract(f, token);
        if (f.skills.has('extraction_priority')) award(f.fid, 2, 'Extraction Priority');
        return true;
      }
      if (f.st.friend) {
        simLog(f.unit.name + ' is escorted safely off the table.', 'event');
        leaveTable(f.fid, f.uid);
        (goalsFor(f.st.friend) || []).forEach(g => {
          const r = readGoal(g.text);
          if (r?.kind === 'escort') award(f.st.friend, r.vp, g.name);
        });
        refreshScore();
        return true;
      }
      return false;
    }

    function scoreExtract(f, token) {
      token.takenBy = f.fid;
      if (isOil(token)) award(f.fid, OIL_VP, 'Royal Oil');
      else if (token.haul && !getFactionById(f.fid)?.isMonster) award(f.fid, token.haul, token.label);
      const all = (state.objectives || []).filter(o => o.carriable && !o.scatter);
      (goalsFor(f.fid) || []).forEach(g => {
        const r = readGoal(g.text), once = f.fid + ':' + g.name;
        if (!r || !EXTRACT_KINDS.includes(r.kind)) return;
        if (r.kind === 'each') return award(f.fid, r.vp, g.name);
        if (state.scored[once]) return;
        const ok = r.kind === 'extract' ? state.round < r.before
          : r.kind === 'boss' ? skillKey(f.unit.type) === 'leader' && state.round < r.before
          : all.every(o => o.takenBy === f.fid);
        if (!ok) return;
        state.scored[once] = true;
        award(f.fid, r.vp, g.name);
      });
      refreshScore();
    }

    function canBefriend(f, m) {
      if (!m || m.st.friend || m.st.turned || !getFactionById(m.fid)?.isMonster || !getFactionById(m.fid).isNPC) return false;
      const tags = new Set([].concat(m.unit.unit_tags || []).map(skillKey));
      if (tags.has('vendor')) return false;
      const flags = [].concat(m.unit.flags || []);
      if (flags.includes('CannotBeBefriended')) return false;
      if (flags.includes('SkullRangerBefriendOnly') && !/skull ranger/i.test(f.unit.name)) return false;
      const bloodless = tags.has('bloodless') || tags.has('undead') || m.skills.has('bloodless');
      const automat = tags.has('mechanical') || tags.has('construct');
      const kaiju = tags.has('titan') || skillKey(m.unit.type) === 'titan';
      return f.skills.has('befriend') || f.skills.has('befriend_any') ||
        (f.skills.has('befriend_bloodless') && bloodless) ||
        (f.skills.has('befriend_spirits') && tags.has('spirit')) ||
        (f.skills.has('befriend_automat') && automat) ||
        (f.skills.has('befriend_kaiju') && kaiju) ||
        (f.skills.has('befriend_beast') && !bloodless && !automat && !kaiju);
    }

    const onTable = () => Object.keys(sim.unitPositions).map(fighter)
      .filter(o => o && o.pos && !o.st.out && !o.pos.staged);

    // Pick up a token or befriend a monster. Returns true if it used the action.
    function doGoalAction(f, used) {
      const handy = (state.objectives || []).find(o => o.use && !o.gone && inchesToObjective(f.pos, o) <= 1);
      if (handy && useScatter(f, handy)) { reporter(f.key).loot += 1; return true; }
      // Coal on the table refuels the boiler.
      const fuel = f.skills.has('stoke_the_boiler') && (f.st.coal ?? 3) < 2 && !carriedBy(f.key) &&
        loose().find(o => /coal/i.test(o.label) && inchesToObjective(f.pos, o) <= 1);
      if (fuel) {
        fuel.gone = true;
        setUnitState(f.fid, f.uid, { coal: (f.st.coal ?? 3) + 2 });
        reporter(f.key).loot += 1;
        simLog(f.unit.name + ' shovels in the coal.', 'event');
        return true;
      }
      const truck = freeTruck();
      if (truck && !carriedBy(f.key) && canDrive(f) && !used.has('pickup') && inchesToObjective(f.pos, truck) <= 1.5) {
        used.add('pickup');
        truck.carrier = f.key;
        truck.controlled_by = null;
        truck.paid = Math.floor(truck.driven / TRUCK_MILE);
        simLog(f.unit.name + ' climbs into ' + truck.label + '.', 'event');
        return true;
      }
      if (!carriedBy(f.key)) {
        const token = loose().find(o => mayTake(f.fid, o) && canLift(f, o) && inchesToObjective(f.pos, o) <= 1);
        if (token && !used.has('pickup')) {
          used.add('pickup');
          if (/thyr/i.test(token.type + ' ' + token.label) &&
              !rollQualityDice(Math.max(0, dicePool(f.st) - 1)).successes) {
            simLog(f.unit.name + ' is burned by the Thyr!', 'combat');
            playFx('fire_explosion', f.key);
            sim.actor = null;
            damageUnit(f.key, 2);
            return true;
          }
          token.carrier = f.key;
          token.controlled_by = null;
          reporter(f.key).loot += 1;
          simLog(f.unit.name + ' picks up ' + token.label + '.', 'event');
          if (token.label === 'Bad Cask' && !rollQualityDice(dicePool(f.st)).successes) applyShaken(f.fid, f.uid);
          playFx('coin_burst', f.key);
          return true;
        }
      }
      if (wants(f.fid, ['escort']) && !used.has('befriend')) {
        const m = onTable().find(o => canBefriend(f, o) && inchesBetween(f.pos, o.pos) <= 1.5);
        if (m) {
          used.add('befriend');
          let sweet = 0;
          if (f.skills.has('haunt_candy') && (f.st.candy ?? 3) > 0 && m.skills.has('bloodless')) {
            setUnitState(f.fid, f.uid, { candy: (f.st.candy ?? 3) - 1 });
            simLog(f.unit.name + ' offers Haunt Candy: +1 die.', 'event');
            sweet = 1;
          } else if (f.skills.has('pocket_snacks') && !f.st.snacked) {
            setUnitState(f.fid, f.uid, { snacked: true });
            simLog(f.unit.name + ' offers a Pocket Snack: +1 die.', 'event');
            sweet = 1;
          }
          if (rollQualityDice(f.st.quality + sweet).successes > rollQualityDice(m.st.quality).successes) {
            setUnitState(m.fid, m.uid, { friend: f.fid });
            setUnitState(f.fid, f.uid, { ward: m.key });
            simLog(f.unit.name + ' befriends ' + m.unit.name + '!', 'event');
            playFx('healing_aura', m.key);
          } else {
            simLog(f.unit.name + ' fails to befriend ' + m.unit.name + '.', 'event');
          }
          return true;
        }
      }
      return false;
    }

    // Where a carrier, escort or befriender should walk (null = no such job).
    function goalErrand(f) {
      const load = carriedBy(f.key);
      if (load?.truck) return { ...TRUCK_GOAL, exit: true };
      if (load) return nearestExit(f.pos);
      const truck = canDrive(f) && freeTruck();
      if (truck) return { x: truck.x, y: MAP_SIZE - truck.y, errand: true };
      const at = o => ({ x: P(o.pos).x, y: P(o.pos).y, errand: true });
      const ward = f.st.ward && fighter(f.st.ward);
      if (ward && !ward.st.out) return at(ward);
      {
        const token = loose().filter(o => mayTake(f.fid, o) && canLift(f, o)).sort((x, y) => inchesToObjective(f.pos, x) - inchesToObjective(f.pos, y))[0];
        if (token) return { x: token.x, y: MAP_SIZE - token.y, errand: true };
      }
      if (wants(f.fid, ['escort'])) {
        const m = onTable().filter(o => canBefriend(f, o))
          .sort((x, y) => inchesBetween(f.pos, x.pos) - inchesBetween(f.pos, y.pos))[0];
        if (m) return at(m);
      }
      return null;
    }

    function uncountedGoals() {
      if (state.mission) return [];
      return state.factions.filter(canWin).flatMap(fa =>
        (goalsFor(fa.id) || []).filter(g => !readGoal(g.text)).map(g => fa.name + ': ' + g.text));
    }

    function inchesToObjective(pos, obj) {
      const p = P(pos);
      return gridDist(p.x, p.y, obj.x, MAP_SIZE - obj.y);
    }

    // Who holds each Objective: most non-Grunt models within 3".
    // Enemy Grunts block control, but Grunts never control.
    function updateControl() {
      const near = Object.keys(sim.unitPositions).map(fighter)
        .filter(o => o && o.pos && !o.st.out && !o.pos.staged && !o.st.friend && !o.st.turned);
      (state.objectives || []).forEach(obj => {
        if (obj.gone || obj.carrier || obj.scatter) { obj.controlled_by = null; return; }
        const count = {}, grunts = new Set();
        near.filter(o => inchesToObjective(o.pos, obj) <= CONTROL_INCHES).forEach(o => {
          if (skillKey(o.unit.type) === 'grunt') grunts.add(o.fid);
          else count[o.fid] = (count[o.fid] || 0) + 1;
        });
        const ranked = Object.keys(count).sort((x, y) => count[y] - count[x]);
        const top = ranked[0];
        const blocked = !top || (ranked[1] && count[ranked[1]] === count[top]) ||
                        [...grunts].some(fid => fid !== top);
        obj.controlled_by = blocked ? null : top;
        // A Demesne Marker holds the ground for the Crown while no enemy is on the Objective.
        if (!obj.controlled_by && !ranked.some(x => x !== CROWN) && ![...grunts].some(x => x !== CROWN) &&
            demesne().some(z => inchesToObjective(z.pos, obj) <= z.r)) obj.controlled_by = CROWN;
      });
      refreshScore();
    }

    function scoreOf(fid) { return (state.objectives || []).filter(o => o.controlled_by === fid).length; }
    const points = fid => hasGoals() ? (state.vp[fid] || 0) : scoreOf(fid);

    function scoreText() {
      return (hasGoals() ? 'VP: ' : 'Objectives: ') +
        state.factions.filter(canWin).map(fa => fa.name + ' ' + points(fa.id)).join(' · ');
    }

    function refreshScore() {
      const el = document.getElementById('cc-sim-score-badge');
      if (el) el.textContent = scoreText();
    }

    // Where should this unit walk? Returns canvas {x, y}, or null to hold position.
    function pickGoal(f, foe) {
      const toFoe = foe ? P(foe.pos) : { x: MAP_SIZE / 2, y: MAP_SIZE / 2 };
      if (f.st.friend || f.st.turned) return toFoe;
      if (!canWin(getFactionById(f.fid))) return toFoe;
      const objs = state.objectives || [];
      const mine = objs.find(o => o.controlled_by === f.fid && inchesToObjective(f.pos, o) <= CONTROL_INCHES);
      // Stay as guard if nobody else is holding it
      if (mine && !unitsNear(f, 12, true).some(x => inchesToObjective(x.pos, mine) <= CONTROL_INCHES)) return null;
      const open = objs.filter(o => !o.gone && !o.carrier && o.controlled_by !== f.fid)
        .sort((x, y) => inchesToObjective(f.pos, x) - inchesToObjective(f.pos, y))[0];
      if (!open || (foe && inchesToObjective(f.pos, open) <= CONTROL_INCHES)) return toFoe;
      return { x: open.x, y: MAP_SIZE - open.y, objective: open };
    }

    function finishGame(winnerText, winnerId) {
      state.over = true;
      state.winnerId = winnerId || null;
      sim.autoRunning = false;
      simLog('🏁 ' + winnerText, 'round');
      const after = winnerId && state.scenarioSave?.victory_conditions?.[winnerId]?.aftermath;
      const land = after?.canyon_state ? 'This territory becomes ' + after.canyon_state + '.' : '';
      if (land) simLog(land, 'round');
      const b = document.getElementById('cc-sim-auto-btn');
      if (b) b.innerHTML = '<i class="fa fa-play"></i> Auto';
      showResult(winnerText, land);
      return true;
    }

    // ── THE NEWSPAPER (end of battle) ──────────────────────────────────────
    // Art: assets/newspaper/<name>.jpg, 800 x 1200. The top 330px is the header.
    // Add a picture and its name here to add a newspaper.
    const PAPERS = ['canyon_chronicle', 'coffin_star', 'diablo_desperado', 'liberty_ledger', 'rangers_bugle', 'monsterology_monograph'];

    // What the reporters saw. Reset when a new game starts.
    const press = () => state.press || (state.press = { who: {}, fallen: [], coward: null });
    function reporter(key) {
      const who = press().who;
      if (!who[key]) {
        const [fid, uid] = key.split('::'), f = fighter(key);
        who[key] = { key, fid, name: f?.unit.name || unitName(fid, uid), unit: f?.unit, dealt: 0, taken: 0, big: 0, ff: 0, loot: 0 };
      }
      return who[key];
    }

    // A fancy picture frame: two lines, a curl in each corner, a diamond top and bottom.
    function fancyFrame(g, x, y, w, h) {
      g.lineCap = 'round';
      g.lineWidth = 6; g.strokeRect(x, y, w, h);
      g.lineWidth = 2; g.strokeRect(x + 10, y + 10, w - 20, h - 20);
      [[x, y, 1, 1], [x + w, y, -1, 1], [x, y + h, 1, -1], [x + w, y + h, -1, -1]].forEach(([cx, cy, sx, sy]) => {
        g.save(); g.translate(cx, cy); g.scale(sx, sy);
        g.lineWidth = 4;
        g.beginPath();                                   // curl along the top
        g.moveTo(0, 0); g.bezierCurveTo(22, -20, 56, -6, 46, 8); g.bezierCurveTo(38, 18, 26, 6, 36, 2);
        g.stroke();
        g.beginPath();                                   // curl down the side
        g.moveTo(0, 0); g.bezierCurveTo(-20, 22, -6, 56, 8, 46); g.bezierCurveTo(18, 38, 6, 26, 2, 36);
        g.stroke();
        g.beginPath(); g.arc(2, 2, 7, 0, Math.PI * 2); g.fill();
        g.restore();
      });
      [y, y + h].forEach(cy => {
        const mid = x + w / 2;
        g.beginPath(); g.moveTo(mid, cy - 11); g.lineTo(mid + 15, cy); g.lineTo(mid, cy + 11); g.lineTo(mid - 15, cy); g.closePath(); g.fill();
        [-26, 26].forEach(d => { g.beginPath(); g.arc(mid + d, cy, 4, 0, Math.PI * 2); g.fill(); });
      });
    }

    // Want ads. Add your own line. Keep it under about 58 letters so it fits.
    const WANT_ADS = [
      "Gold wanted. See Hank at the Wet Mule, Broktown.",
      "Coal shovelers. Apply at the top of Gore Mule Drop.",
      "Honest card dealer. Santos Grin. None have applied yet.",
      "Rope, lots of it. Ask at Yult's Arch. Do not ask why.",
      "Well digger, urgent. Dustbuck. Bring your own water.",
      "Mule, any temper. See Big Ida, Cowtown stockyards.",
      "Night watchman. Mindshaft. Last three did not say goodbye.",
      "Stilt repair. Bayou City. Come quickly. We are leaning.",
      "Lost: one glass eye. Reward at the Fortune saloon.",
      "Spare wheels. Quinine Jimmy pays cash, some of it real.",
      "Brave cook. Camp Coffin. Rangers are not picky eaters.",
      "Ghost remover. Apply in daylight, Ghost Mountain.",
      "Harpy eggs. Lost Yots. Payment on safe return only.",
      "Gravedigger. Martygrail. Steady work, quiet customers.",
      "Boat that floats. Gull Landing. No questions asked.",
      "Someone to whisper back. Splitglass Arroyo.",
      "Map out of the Hoodoo Maze. Will trade anything.",
      "Banjo strings and clean socks. Ask for Lou in Diablo.",
    ];

    // What the land becomes when each side wins (same words as the Scenario Builder).
    const BECOMES = { monster_rangers: 'Restored', liberty_corps: 'Occupied', monsterology: 'Depleted',
      shine_riders: 'Lawless', crow_queen: 'Consecrated', monsters: 'Wild', eaters_of_thyr: 'Poisoned' };

    function drawPaper(c, bg, winnerText) {
      const g = c.getContext('2d'), INK = '#2b180c', W = 800;
      const serif = (px, style) => (style || 'bold') + ' ' + px + 'px Georgia, "Times New Roman", serif';
      g.fillStyle = '#e9cf9f'; g.fillRect(0, 0, W, 1200);
      if (bg) g.drawImage(bg, 0, 0, W, 1200);
      g.fillStyle = INK; g.textBaseline = 'alphabetic';
      const say = (text, x, y, px, o) => {
        o = o || {};
        g.textAlign = o.align || 'left';
        const max = o.max || 330;
        do { g.font = serif(px, o.style); } while (g.measureText(text).width > max && --px > 12);
        g.fillText(text, x, y);
      };
      const wrap = (text, x, y, px, max, o) => {
        o = Object.assign({}, o, { max });
        g.font = serif(px, o.style);
        let line = '';
        text.split(' ').forEach(w => {
          if (line && g.measureText(line + ' ' + w).width > max) { say(line, x, y, px, o); y += px * 1.25; line = w; g.font = serif(px, o.style); }
          else line = line ? line + ' ' + w : w;
        });
        say(line, x, y, px, o);
        return y + px * 1.25;
      };
      const rule = y => { g.fillRect(50, y, 700, 3); g.fillRect(50, y + 6, 700, 1); };

      const p = press(), all = Object.values(p.who);
      const winner = state.winnerId && getFactionById(state.winnerId);
      const place = battle?.placeName || state.scenarioSave?.location?.name || state.scenarioSave?.location_name || '';

      say((winner ? 'VICTORY FOR ' + winner.title + '!' : 'NOBODY WINS!').toUpperCase(), 400, 378, 58, { align: 'center', max: 700 });
      const state_ = state.scenarioSave?.victory_conditions?.[state.winnerId]?.aftermath?.canyon_state || BECOMES[state.winnerId];
      const second = !winner ? 'The territory is still up for grabs.'
        : state_ ? (place || 'The territory') + ' becomes ' + state_ + '.'
        : (place || 'The territory') + ' changes hands.';
      const after = wrap(second, 400, 422, 36, 680, { align: 'center', style: 'italic' });
      // Everything below sits right under the sub headline, however long it is.
      const shift = after - 26 - 490, roomy = Math.max(0, -shift - 10);
      g.save();
      g.translate(0, shift);
      rule(490);

      // The photograph: whoever did the most damage.
      const best = key => all.filter(w => w[key] > 0).sort((a, b) => b[key] - a[key])[0];
      const star = best('dealt') || best('taken') || all[0];
      say('STAR OF THE DAY', 215, 528, 24, { align: 'center' });
      g.strokeStyle = INK; fancyFrame(g, 62, 548, 306, 288);
      const sheet = star?.unit && getSheet(star.unit);
      if (sheet) {
        const cell = sheet.naturalWidth / 4;
        g.imageSmoothingEnabled = false;
        // Re-ink the picture in brown, then multiply it into the paper.
        const ink = document.createElement('canvas');
        ink.width = ink.height = cell;
        const x = ink.getContext('2d'), stamp = () => x.drawImage(sheet, 0, 2 * cell, cell, cell, 0, 0, cell, cell);
        stamp();
        x.globalCompositeOperation = 'color'; x.fillStyle = '#66574a'; x.fillRect(0, 0, cell, cell);
        x.globalCompositeOperation = 'screen'; x.fillStyle = '#2b180c'; x.fillRect(0, 0, cell, cell);   // black becomes ink brown
        x.globalCompositeOperation = 'destination-in'; stamp();
        g.globalCompositeOperation = 'multiply';
        g.drawImage(ink, 85, 564, 260, 260);
        g.globalCompositeOperation = 'source-over';
      }
      else say('No Sepiagraph Available.', 215, 698, 21, { align: 'center', style: 'italic' });
      if (star) say(star.name, 215, 874, 26, { align: 'center', max: 290 });

      // Pie chart: wounds dealt to the enemy, by fighter.
      say('WHO DID THE HARM', 585, 528, 24, { align: 'center' });
      const hitters = all.filter(w => w.dealt > 0).sort((a, b) => b.dealt - a.dealt);
      const total = hitters.reduce((n, w) => n + w.dealt, 0);
      const slices = hitters.slice(0, 4).map(w => [w.name, w.dealt]);
      const rest = hitters.slice(4).reduce((n, w) => n + w.dealt, 0);
      if (rest) slices.push(['Everyone else', rest]);
      const SHADES = ['#2e231b', '#685648', '#968471', '#bfaf99', '#e8ddc8'];   // muted, like old ink
      let angle = -Math.PI / 2, y = 718;
      slices.forEach(([name, n], i) => {
        const next = angle + n / total * Math.PI * 2;
        g.beginPath(); g.moveTo(585, 620); g.arc(585, 620, 74, angle, next); g.closePath();
        g.globalCompositeOperation = 'multiply';         // let the paper grain show through
        g.fillStyle = SHADES[i]; g.fill(); g.lineWidth = 2; g.stroke();
        angle = next;
        g.fillRect(430, y - 14, 16, 16); g.strokeRect(430, y - 14, 16, 16);
        g.globalCompositeOperation = 'source-over';
        g.fillStyle = INK;
        say(name + '  ' + Math.round(n / total * 100) + '%', 456, y, 19, { max: 290, style: 'normal' });
        y += 29;
      });
      if (!total) say('Not a scratch on anyone.', 585, 630, 21, { align: 'center', style: 'italic' });
      rule(888);

      // The numbers.
      say('THE NUMBERS', 215, 924, 23, { align: 'center' });
      const facts = [];
      const add = (label, w, detail) => w && facts.push([label, w.name + detail]);
      const dealt = best('dealt'), hide = all.filter(w => w.taken > 0 && !getUnitState(w.fid, w.key.split('::')[1])?.out)
        .sort((a, b) => b.taken - a.taken)[0], big = best('big'), ff = best('ff'), loot = best('loot');
      add('Deadliest', dealt, ', ' + dealt?.dealt + ' wounds');
      add('First to fall', p.fallen[0], p.fallen[0]?.by ? ', to ' + p.fallen[0].by : '');
      add('Iron hide', hide, ', took ' + hide?.taken + ' and stood');
      add('Biggest hit', big, ', ' + big?.big + ' at once');
      add('Cold feet', p.coward, ' panicked first');
      add('Friendly fire', ff, ', ' + ff?.ff + ' on own side');
      add('Scavenger', loot, ', ' + loot?.loot + ' grabbed');
      let ly = 946;
      facts.slice(0, 6).forEach(([label, text]) => {
        say(label.toUpperCase(), 62, ly, 13);
        say(text, 62, ly + 17, 17, { style: 'normal' });
        ly += 35 + roomy / 6;
      });

      // The dead, then a want ad.
      say('GONE BUT NOT FORGOTTEN', 585, 924, 22, { align: 'center' });
      let oy = 950;
      p.fallen.slice(0, 3).forEach(f => {
        say('✝ ' + f.name + ', Round ' + f.round, 430, oy, 17, { style: 'normal' });
        oy += 22;
      });
      if (p.fallen.length > 3) say('...and ' + (p.fallen.length - 3) + ' more.', 430, oy, 17, { style: 'italic' });
      if (!p.fallen.length) say('Nobody died. The undertaker is upset.', 430, oy, 17, { style: 'italic' });
      const ads = [];
      if (p.coward) ads.push('A braver heart. Ask for ' + p.coward.name + '.');
      if (ff) ads.push('Spectacles for ' + ff.name + '. Urgent.');
      if (p.fallen.length) ads.push('Someone to fill the boots of ' + p.fallen[0].name + '.');
      // Half the time the ad is about this battle, half the time it is town news.
      const pool = ads.length && Math.random() < 0.5 ? ads : WANT_ADS;
      g.translate(0, roomy * 0.35);          // the poster uses some of the spare room
      g.lineWidth = 5; g.strokeRect(422, 1028, 326, 126 + roomy * 0.6);
      g.lineWidth = 1.5; g.strokeRect(429, 1035, 312, 112 + roomy * 0.6);
      say('★ WANTED ★', 585, 1077, 42, { align: 'center', max: 300, style: '900' });
      g.fillRect(445, 1088, 280, 3);
      wrap(pool[Math.floor(Math.random() * pool.length)], 585, 1116 + roomy * 0.2, 21, 295, { align: 'center', style: 'italic' });

      g.restore();
      say(state.factions.filter(canWin).map(fa => fa.title + ' ' + points(fa.id)).join('  ·  '), 400, 1176, 18, { align: 'center', max: 660, style: 'normal' });
    }

    function showResult(text, land) {
      const el = document.createElement('div');
      el.className = 'cc-sim-result';
      el.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.8);z-index:10003;overflow:auto;' +
        'text-align:center;color:#fff;padding:12px;';
      const skipped = uncountedGoals();
      el.innerHTML = '<div style="width:min(600px,100%);margin:0 auto;">' +
        '<canvas width="800" height="1200" style="width:100%;height:auto;display:block;" aria-label="' +
        text.replace(/"/g, '&quot;') + '"></canvas>' +
        '<div class="cc-sim-result-buttons" style="padding:.8rem 0;"><button class="cc-btn">Close</button></div>' +
        (skipped.length ? '<details style="text-align:left;font-size:.8rem;color:#aaa;">' +
          '<summary>' + skipped.length + ' goals the simulator cannot count yet</summary>' +
          skipped.map(x => '<div>• ' + x + '</div>').join('') + '</details>' : '') + '</div>';
      el.querySelector('button').onclick = () => el.remove();
      if (battle) {
        const send = document.createElement('button');
        send.className = 'cc-btn cc-sim-send';
        send.style.marginLeft = '8px';
        send.textContent = 'Record in the campaign';
        send.onclick = () => battle.onResult(state.winnerId);
        el.querySelector('.cc-sim-result-buttons').appendChild(send);
      }
      root.appendChild(el);
      const canvas = el.querySelector('canvas'), bg = new Image();
      const print = () => drawPaper(canvas, bg.naturalWidth ? bg : null, text);
      // Print again shortly if the photo had not arrived yet.
      const retry = n => {
        print();
        const stars = Object.values(press().who).filter(w => w.unit);
        if (n && stars.some(w => stillLoading(w.unit))) setTimeout(() => retry(n - 1), 700);
      };
      bg.onload = () => retry(8); bg.onerror = () => retry(8);
      bg.src = RAW_BASE + 'assets/newspaper/' + PAPERS[Math.floor(Math.random() * PAPERS.length)] + '.jpg';
    }

    // Is the game over? It ends after Round 6, or if every model is gone.
    function checkGameOver() {
      if (state.over) return true;
      updateControl();
      const sides = state.factions.filter(canWin);
      if (!sides.some(fa => getActiveUnits(fa).length)) return finishGame('Every faction was wiped out. Nobody wins.');
      if (!isRoundComplete()) return false;
      const last = state.round >= LAST_ROUND || !!state.mission?.done;
      if (hasGoals()) scoreRound(last);
      simLog('End of Round ' + state.round + '. ' + scoreText(), 'round');
      if (!last) return false;
      const best = Math.max(...sides.map(fa => points(fa.id)));
      let top = sides.filter(fa => points(fa.id) === best);
      // Campaign battles play on until somebody is ahead. Round 12 is the hard stop.
      if (battle && top.length > 1) {
        const left = fa => getActiveUnits(fa).length;
        const most = Math.max(...top.map(left));
        const standing = top.filter(left);
        if (standing.length > 1 && state.round < 12) { simLog('Tied. Play one more round.', 'round'); return false; }
        top = state.round < 12 ? standing : top.filter(fa => left(fa) === most);
        if (top.length === 1) return finishGame(top[0].name + ' wins the tie-break.', top[0].id);
      }
      const unit = hasGoals() ? ' VP' : (best === 1 ? ' Objective' : ' Objectives');
      return top.length === 1
        ? finishGame(top[0].name + ' wins with ' + best + unit + '.', top[0].id)
        : finishGame('Draw: ' + top.map(fa => fa.name).join(' and ') + ' with ' + best + unit + ' each.');
    }

    // Fight news lives in its own strip under the NEXT row, so it never covers the map.
    const NEWS_IDLE = '<div style="grid-column:1/-1;text-align:center;color:#555;font-size:.8rem;">Fights show up here.</div>';
    function newsBar() { return document.getElementById('cc-sim-news'); }

    function showRollDialog(attacker, defender, dice, successes, defense, damage, critFail, luckyBreak) {
      const bar = newsBar();
      if (!bar) return;

      let resultColor = damage > 0 ? '#4caf50' : '#ef5350';
      if (critFail)   resultColor = '#ef5350';

      const diceHtml = dice.map(d => {
        let cls = d >= 4 ? 'success' : 'fail';
        if (d === 6) cls = 'success'; // highlight sixes
        return '<div class="cc-sim-die ' + cls + '" style="width:28px;height:28px;font-size:.95rem;' + (d === 6 ? 'border-color:#ffd600;color:#ffd600;' : '') + '">' + d + '</div>';
      }).join('');

      let resultText = '';
      if (critFail)        resultText = 'CRITICAL FAILURE — Shaken!';
      else if (damage > 0) resultText = damage + ' damage dealt! (' + successes + ' hits vs D' + defense + ')';
      else                 resultText = 'Blocked! (' + successes + ' hits vs D' + defense + ')';

      sim.newsAt = performance.now();   // Auto waits a bit so you can read this
      bar.innerHTML =
        '<canvas id="cc-sim-spotlight-canvas" width="480" height="220" style="grid-column:1;width:454px;max-width:46vw;height:calc(clamp(140px,30vh,220px) - 12px);object-fit:contain;"></canvas>' +
        '<div style="grid-column:2;min-width:0;text-align:center;justify-self:start;padding-left:12px;">' +
          '<div class="cc-sim-roll-title" style="margin:0 0 4px;">' + attacker.name + ' <span style="color:#666;">vs</span> ' + defender.name + '</div>' +
          '<div class="cc-sim-dice-row" style="margin:0;gap:5px;">' + diceHtml + '</div>' +
          '<div class="cc-sim-roll-result" style="color:' + resultColor + ';margin:4px 0 0;font-size:.85rem;">' + resultText + '</div>' +
          '<div id="cc-sim-news-deaths" style="font-size:.8rem;font-weight:800;"></div>' +
        '</div>';
    }

    // ═════════════════════════════════════════════════════════════════════════
    // MONSTER ALERT OVERLAY
    // ═════════════════════════════════════════════════════════════════════════

    function showMonsterAlert(monsterDef) {
      const bar = newsBar();
      if (!bar) return;
      bar.innerHTML = '<div style="grid-column:1/-1;text-align:center;">' +
        '<div style="font-size:1.1rem;font-weight:800;color:#ef5350;">💀 ENCOUNTER! ' + monsterDef.name + '</div>' +
        '<div style="font-size:.8rem;color:#aaa;margin-top:4px;">Q' + monsterDef.quality + ' · M' + monsterDef.move + '"' +
          (monsterDef.defense ? ' · D' + monsterDef.defense : '') + (monsterDef.isTitan ? ' · TITAN' : '') + '</div>' +
        (monsterDef.special?.length ? '<div style="font-size:.75rem;color:#ff7518;margin-top:4px;">' + monsterDef.special.join(', ') + '</div>' : '') +
      '</div>';
    }

    // ═════════════════════════════════════════════════════════════════════════
    // HTML RENDER
    // ═════════════════════════════════════════════════════════════════════════

    function render() {
      if (_destroyed || !root) return;
      if      (state.phase === 'setup')   root.innerHTML = renderSetup();
      else if (state.phase === 'loading') root.innerHTML = renderLoading();
      else if (state.phase === 'playing') renderPlaying();
      if (state.phase === 'setup') fillRosterPicks();
    }

    // The army drop-down beside each faction: best match, one of your saved armies, or random.
    function fillRosterPicks() {
      root.querySelectorAll('.cc-sim-roster-pick').forEach(sel => {
        const fid = sel.dataset.faction;
        const mine = (state.rosters || []).filter(r => r.faction === fid);
        sel.innerHTML = '';
        if (mine.length) sel.add(new Option('Saved (best match)', ''));
        mine.forEach(r => sel.add(new Option(r.name, String(r.id))));
        sel.add(new Option('Random army', 'random'));
        const was = state.rosterPick?.[fid];
        if (was && [...sel.options].some(o => o.value === was)) sel.value = was;
        sel.onchange = () => { (state.rosterPick = state.rosterPick || {})[fid] = sel.value; };
      });
    }

    async function loadRosterList() {
      try {
        const docs = await window.CC_STORAGE.loadDocumentList(FACTION_SAVE_FOLDER);
        const armies = (docs || []).filter(d => d.name && d.name.toLowerCase().indexOf('scn_') !== 0);
        state.rosters = (await Promise.all(armies.map(async d => {
          const parsed = await safeLoadDocument(d.id);
          const data = parsed ? docToJson(parsed) : null;
          return data?.faction ? { id: d.id, faction: data.faction, name: (data.armyName || data.name || d.name).replace(/\.json$/i, '') } : null;
        }))).filter(Boolean);
        if (state.phase === 'setup') fillRosterPicks();
      } catch (e) { console.warn('Could not list saved armies:', safeErr(e)); }
    }

    function renderSetup() {
      const loggedIn = !!window.CC_STORAGE;
      const scenarios = state.availableScenarios || [];
      const scenarioItems = scenarios.length
        ? scenarios.map(s => `
            <div class="cc-sim-scenario-card ${state.selectedScenarioId === s.id ? 'selected' : ''}"
                 onclick="window.CC_SIM.selectScenario(${s.id})">
              <div style="font-weight:700;color:var(--cc-text);">${s.name || 'Unnamed Scenario'}</div>
              <div style="font-size:.75rem;color:var(--cc-text-dim);margin-top:3px;">${s.factions ? s.factions.length + ' factions' : ''}</div>
            </div>`).join('')
        : `<div class="cc-sim-empty">No scenarios found in Odoo folder ${SCENARIO_FOLDER}.</div>`;

      return `
        <div style="padding:24px 20px;max-width:480px;margin:0 auto;animation:cc-fade-in .25s ease;">
          <div class="cc-sim-setup-title">🎮 Game Simulator</div>
          <div class="cc-sim-setup-sub">Load a saved scenario from Odoo to begin. All faction rosters will load automatically.</div>

          <div class="${loggedIn ? 'cc-login-status logged-in' : 'cc-login-status logged-out'}">
            <i class="fa ${loggedIn ? 'fa-check-circle' : 'fa-times-circle'}"></i>
            ${loggedIn ? 'Odoo connected' : 'Odoo not connected — CC_STORAGE missing'}
          </div>

          <div style="margin:16px 0 8px;font-size:.78rem;color:var(--cc-text-dim);text-transform:uppercase;letter-spacing:.07em;">
            Saved Scenarios
          </div>

          ${scenarios.length === 0 && loggedIn ? `
            <div style="margin-bottom:10px;">
              <button class="cc-btn cc-btn-secondary" onclick="window.CC_SIM.fetchScenarios()">
                <i class="fa fa-sync"></i> Load Scenarios
              </button>
            </div>` : ''}

          ${scenarioItems}

          <div style="margin:18px 0 8px;font-size:.78rem;color:var(--cc-text-dim);text-transform:uppercase;letter-spacing:.07em;">
            🚚 Cargo Tiger Truck Missions
          </div>
          ${(state.truckData?.missions || []).map(m => `
            <div class="cc-sim-scenario-card ${state.selectedScenarioId === 'truck:' + m.id ? 'selected' : ''}"
                 onclick="window.CC_SIM.selectScenario('truck:${m.id}')">
              <div style="font-weight:700;color:var(--cc-text);">${m.name}</div>
              <div style="font-size:.75rem;color:var(--cc-text-dim);margin-top:3px;">${m.story}</div>
              ${state.selectedScenarioId === 'truck:' + m.id ? '<ul style="font-size:.75rem;margin:6px 0 0;padding-left:18px;">' +
                m.rules.map(r => '<li>' + r + '</li>').join('') + '</ul>' : ''}
            </div>`).join('')}

          ${state.selectedScenarioId ? `
            <div style="margin-top:20px;">
              <div style="margin-bottom:8px;font-size:.78rem;color:var(--cc-text-dim);text-transform:uppercase;letter-spacing:.07em;">
                Factions Playing (tick any two or more)
              </div>
              <div id="cc-sim-faction-toggles" style="display:flex;flex-direction:column;gap:6px;margin-bottom:14px;">
                ${Object.entries(FACTION_META).filter(([, m]) => !m.hidden).map(([id, m]) =>
                  '<div style="display:flex;gap:6px;align-items:center;">' +
                  '<label style="flex:1;display:flex;align-items:center;gap:5px;padding:4px 10px;border-radius:6px;border:1px solid ' + m.color + '33;cursor:pointer;font-size:.78rem;">' +
                  '<input type="checkbox" class="cc-sim-faction-check" value="' + id + '"' + ((state.scenarioFactions || []).includes(id) ? ' checked' : '') + ' style="accent-color:' + m.color + ';"> ' +
                  '<span style="color:' + m.color + ';font-weight:700;">' + m.name + '</span>' +
                  '</label>' +
                  '<select class="cc-sim-roster-pick" data-faction="' + id + '" style="width:200px;max-width:50%;padding:4px;background:var(--cc-bg-soft);border:1px solid var(--cc-border);border-radius:6px;color:var(--cc-text);font-size:.75rem;"></select>' +
                  '</div>'
                ).join('')}
              </div>
              <div style="margin-bottom:8px;font-size:.78rem;color:var(--cc-text-dim);text-transform:uppercase;letter-spacing:.07em;">
                Map (optional)
              </div>
              <select id="cc-sim-map-id-input"
                style="width:100%;padding:8px 10px;background:var(--cc-bg-soft);border:1px solid var(--cc-border);
                       border-radius:6px;color:var(--cc-text);font-size:.85rem;margin-bottom:14px;cursor:pointer;">
                <option value="">-- Match the scenario's place --</option>
                ${Object.entries(PLACE_MAPS).map(([id, p]) => '<option value="place:' + id + '">' + p.name + '</option>').join('')}
                ${MAP_LIST.map(m => '<option value="' + m.id + '">Old map: ' + m.name + '</option>').join('')}
                ${RANDOM_PLACES.map(([id, name]) => '<option value="random:' + id + '">Random: ' + name + '</option>').join('')}
              </select>
              <div class="cc-sim-solo-faction-select">
                <label>Solo Mode (optional)</label>
                <select id="cc-sim-solo-select">
                  <option value="">-- Auto-simulate all factions --</option>
                  ${Object.entries(FACTION_META).filter(([, m]) => !m.hidden).map(([id, m]) => '<option value="' + id + '">' + m.name + '</option>').join('')}
                </select>
              </div>
              <div class="cc-sim-solo-faction-select">
                <label>Random army size (optional, replaces "best match" saved armies)</label>
                <select id="cc-sim-army-size">
                  <option value="">Default (the scenario's points)</option>
                  ${ARMY_SIZES.map(n => '<option value="' + n + '"' + (state.armySize === n ? ' selected' : '') + '>' + n + ' points</option>').join('')}
                </select>
              </div>
              <button class="cc-btn" style="width:100%;" onclick="window.CC_SIM.launchSimulator()">
                <i class="fa fa-play"></i> Launch Simulator
              </button>
            </div>` : ''}
        </div>`;
    }

    function renderLoading() {
      return `
        <div class="cc-sim-loading-screen">
          <div class="cc-sim-loading-icon">⚙️</div>
          <div class="cc-sim-loading-text">${state.loadingMsg}</div>
        </div>`;
    }

    function renderPlaying() {
      // Build full simulator layout (only once — canvas persists in the map wrap)
      if (!document.getElementById('cc-sim-map-wrap')) {
        root.innerHTML =
          '<div class="cc-sim-layout" id="cc-sim-layout">' +

            '<!-- MAIN ROW -->' +
            '<div class="cc-sim-main-row">' +

              '<!-- LEFT SIDEBAR: Active Unit on top, Factions below -->' +
              '<div class="cc-sim-sidebar">' +
                '<div class="cc-sim-panel-header"><i class="fa fa-bolt"></i> Active Unit</div>' +
                '<div id="cc-sim-active-unit" style="overflow-y:auto;flex-shrink:0;border-bottom:1px solid var(--cc-border,#333);"></div>' +
                '<div class="cc-sim-panel-header"><i class="fa fa-users"></i> Factions</div>' +
                '<div class="cc-sim-sidebar-scroll" id="cc-sim-faction-list"></div>' +
              '</div>' +

              '<!-- MAP COLUMN -->' +
              '<div style="display:flex;flex-direction:column;flex:1;min-width:0;overflow:hidden;">' +
                '<!-- Controls bar above map -->' +
                '<div style="display:flex;align-items:center;gap:8px;padding:7px 12px;border-bottom:1px solid var(--cc-border,#333);flex-shrink:0;background:var(--cc-bg-darker,#0d0d0d);">' +
                  '<button class="cc-btn cc-btn-sm" id="cc-sim-next-btn" onclick="window.CC_SIM.nextActivation()">' +
                    '<i class="fa fa-step-forward"></i> <span id="cc-sim-next-label">Next</span>' +
                  '</button>' +
                  '<button class="cc-btn cc-btn-sm cc-btn-secondary" id="cc-sim-auto-btn" onclick="window.CC_SIM.toggleAuto()">' +
                    '<i class="fa fa-play"></i> Auto' +
                  '</button>' +
                  '<button class="cc-btn cc-btn-sm cc-btn-secondary" title="Centre the table" onclick="window.CC_SIM.zoomFit()">' +
                    '<i class="fa fa-compress"></i> Center' +
                  '</button>' +
                  '<div style="flex:1;text-align:center;font-family:var(--cc-font-display,serif);font-size:1rem;font-weight:800;color:#d4822a;letter-spacing:.05em;text-transform:uppercase;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' +
                    (state.scenarioName || '') +
                  '</div>' +
                  '<div style="display:flex;flex-direction:column;gap:4px;align-items:flex-start;min-width:0;">' +
                    '<div style="display:flex;gap:6px;align-items:center;">' +
                    '<div class="cc-sim-round-badge" id="cc-sim-round-badge">Round ' + state.round + '</div>' +
                    '<div class="cc-sim-round-badge" id="cc-sim-queue-badge" style="font-size:.75rem;"></div>' +
                    '</div>' +
                    '<div class="cc-sim-round-badge" id="cc-sim-score-badge" style="font-size:.75rem;white-space:normal;"></div>' +
                  '</div>' +
                '</div>' +
                '<!-- Fight news: always here, fixed height so the map never jumps -->' +
                '<div id="cc-sim-news" style="height:clamp(140px,30vh,220px);flex-shrink:0;display:grid;grid-template-columns:auto 1fr;align-items:center;gap:12px;padding:5px 12px;box-sizing:border-box;overflow:auto;border-bottom:1px solid var(--cc-border,#333);background:#0d0d0d;">' +
                  NEWS_IDLE +
                '</div>' +
                '<!-- Map canvas area -->' +
                '<div class="cc-sim-map-wrap" id="cc-sim-map-wrap" style="flex:1;min-height:0;">' +
                  '<div class="cc-sim-ruler-hud" id="cc-sim-ruler-hud"></div>' +
                  '<div class="cc-sim-waiting-badge" id="cc-sim-waiting-badge">Your turn &mdash; drag to move</div>' +
                  '<!-- Battle log: lies over the top of the map. Click to see more. -->' +
                  '<div class="cc-sim-log-over" id="cc-sim-log-over" title="Click to see more" onclick="window.CC_SIM.toggleLog()">' +
                    '<div class="cc-sim-log" id="cc-sim-log"></div>' +
                  '</div>' +
                '</div>' +
              '</div>' +

            '</div>' + // end main-row

            // spotlight canvas lives inside the roll dialog

          '</div>';

        initCanvas();
      }

      // Update dynamic panels without destroying the canvas
      refreshFactionList();
      refreshActiveUnitPanel();
      refreshQueueBadge();
    }

    function refreshFactionList() {
      const el = document.getElementById('cc-sim-faction-list');
      if (!el) return;
      const curItem = currentQueueItem();
      el.innerHTML = state.factions.map(f => {
        const zone   = sim.factionZones[f.id];
        const active = getActiveUnits(f).length;
        const total  = f.allUnits.length;
        const isCur  = curItem && curItem.factionId === f.id;
        const style  = isCur ? '--active-color:' + f.color + ';border-left-color:' + f.color + ';' : '';
        return '<div class="cc-sim-faction-entry ' + (isCur ? 'is-active' : '') + '" style="' + style + '" onclick="window.CC_SIM.focusFaction(\'' + f.id + '\')">' +
          '<div class="cc-sim-faction-dot" style="background:' + f.color + ';box-shadow:0 0 6px ' + f.color + '66;color:' + f.color + ';"></div>' +
          '<div class="cc-sim-faction-name">' + f.name + '</div>' +
          '<div style="display:flex;flex-direction:column;align-items:flex-end;gap:2px;">' +
            '<div class="cc-sim-faction-count">' + active + '/' + total + '</div>' +
            (zone && zone.key ? '<div class="cc-sim-faction-zone-tag" style="background:' + f.color + '22;color:' + f.color + ';">' + zone.key.replace('_',' ') + '</div>' : '') +
          '</div>' +
        '</div>';
      }).join('');
    }

    let _previewAnimId   = null;
    let _spotlightAnimId = null;

    function showCombatSpotlight(attackerKey, defenderKey, hitFx) {
      if (_spotlightAnimId) { cancelAnimationFrame(_spotlightAnimId); _spotlightAnimId = null; }
      if (!sim.spriteSheet || !sim.spriteData) return;

      const [aFid, aUid] = attackerKey.split('::');
      const [dFid, dUid] = defenderKey.split('::');
      const aFaction  = getFactionById(aFid);
      const dFaction  = getFactionById(dFid);
      const aColor    = (aFaction && aFaction.color) || '#ff7518';
      const dColor    = (dFaction && dFaction.color) || '#42a5f5';

      // Resolve animation names
      const aSet  = FACTION_SPRITE[aFid] || FACTION_SPRITE['encounters'];
      const dSet  = FACTION_SPRITE[dFid] || FACTION_SPRITE['encounters'];
      const aAnim = aSet && sim.spriteData[aSet.attack] ? sim.spriteData[aSet.attack] : null;
      const dAnim = dSet && sim.spriteData[dSet.attack] ? sim.spriteData[dSet.attack] : null;
      const aIdle = aSet && sim.spriteData[aSet.idle]   ? sim.spriteData[aSet.idle]   : null;
      const dIdle = dSet && sim.spriteData[dSet.idle]   ? sim.spriteData[dSet.idle]   : null;
      const aSheet = getSheet(fighter(unitKey(aFaction.id, aUid))?.unit);
      const dSheet = getSheet(fighter(unitKey(dFaction.id, dUid))?.unit);
      const gunFight = !!fighter(attackerKey)?.pos?.gun;   // shooting, not stabbing

      // Use attack anim if available, else fall back to idle
      const aDraw = aAnim || aIdle;
      const dDraw = dAnim || dIdle;

      let aFrame = 0, dFrame = 0, aTimer = 0, dTimer = 0, lastTs = 0;
      let downAt = null;   // when the defender fell, in the close-up
      let startAt = null;

      function drawFighter(ctx, anim, frame, cx, cy, r, color, flipX) {
        if (!anim || !anim.frames || !anim.frames[frame]) return;
        const f = anim.frames[frame % anim.frames.length];
        ctx.save();
        // Clip to circle (no fill — transparent background)
        ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.clip();
        const sz = r * 2;
        // Draw sprite with multiply-style blend so dark bg shows through
        ctx.globalCompositeOperation = 'source-over';
        if (flipX) {
          ctx.translate(cx, cy);
          ctx.scale(-1, 1);
          ctx.drawImage(sim.spriteSheet, f.x, f.y, SPRITE_SRC_SIZE, SPRITE_SRC_SIZE,
            -r, -r, sz, sz);
        } else {
          ctx.drawImage(sim.spriteSheet, f.x, f.y, SPRITE_SRC_SIZE, SPRITE_SRC_SIZE,
            cx - r, cy - r, sz, sz);
        }
        ctx.restore();
        // Faction colour ring only — no fill
        ctx.beginPath(); ctx.arc(cx, cy, r + 2, 0, Math.PI * 2);
        ctx.strokeStyle = color; ctx.lineWidth = 4; ctx.stroke();
      }

      function advanceAnim(anim, frame, timer, dt) {
        if (!anim || !anim.frames) return { frame, timer };
        timer += dt;
        const f = anim.frames[frame % anim.frames.length];
        if (f && timer >= f.duration) { timer -= f.duration; frame = (frame + 1) % anim.frames.length; }
        return { frame, timer };
      }

      function step(ts) {
        // Re-query canvas every frame — dialog may have been recreated
        const canvas = document.getElementById('cc-sim-spotlight-canvas');
        if (!canvas) { _spotlightAnimId = null; return; }
        const ctx = canvas.getContext('2d');
        const W = canvas.width, H = canvas.height;
        const dt = lastTs > 0 ? ts - lastTs : 16;
        lastTs = ts;

        const ra = advanceAnim(aDraw, aFrame, aTimer, dt);
        aFrame = ra.frame; aTimer = ra.timer;
        const rd = advanceAnim(dDraw, dFrame, dTimer, dt);
        dFrame = rd.frame; dTimer = rd.timer;

        // No backdrop: the strip's own colour shows through
        ctx.clearRect(0, 0, W, H);

        const r = Math.min(W / 4 - 8, H / 2 - 8);
        const leftX = r + 4, rightX = W - r - 4;   // fighters at both ends, room for the shield between
        // Unit sheets face each other and take turns: lunge in, swing, step back.
        const SWING = SHEET_MS.attack * 4;
        if (startAt === null) startAt = ts;
        const elapsed = ts - startAt;
        const over  = elapsed >= SWING * 2;    // each side has had its one swing
        const turn  = Math.min(elapsed, SWING * 2 - 1);
        const lunge = over ? 0 : Math.sin(Math.PI * (turn % SWING) / SWING) * r * 0.35;
        // A defender who was killed swings no more: one hit, then they fall and stay down.
        const dead = !!getUnitState(dFid, dUid)?.out;
        if (dead && downAt === null) downAt = ts + SWING / 2;
        const down = dead && ts >= downAt;
        const aTurn = dead ? !down && !over : turn < SWING;
        // Facing a Titan (or anything with 32 px art), a normal fighter is drawn
        // small and stood on the same ground line, so the big one towers over it.
        const big = sh => sheetScale(sh) > 1;
        const shrink = (me, other) => !big(me) && big(other) ? 0.55 : 1;
        const aS = shrink(aSheet, dSheet), dS = shrink(dSheet, aSheet);
        const footY = k => H / 2 + r * (1 - k) * 0.75;
        const aY = footY(aS), dY = footY(dS);
        const ring = (cx, color, cy, k) => {
          ctx.beginPath(); ctx.arc(cx, cy, r * k + 2, 0, Math.PI * 2);
          ctx.strokeStyle = color; ctx.lineWidth = 4; ctx.stroke();
        };
        if (aSheet) {
          drawSheetFrame(ctx, aSheet, !over && aTurn ? (gunFight ? 'shoot' : 'attack') : 'idle', 'right', over ? 0 : ts, leftX + (aTurn ? lunge : 0), aY, r * 2 * aS);
          ring(leftX, aColor, aY, aS);
        } else drawFighter(ctx, aDraw, aFrame, leftX + (aTurn ? lunge : 0), aY, r * aS, aColor, false);
        if (dSheet) {
          if (down) drawSheetFrame(ctx, dSheet, 'fall', 'left', ts - downAt, rightX, dY, r * 2 * dS);
          else drawSheetFrame(ctx, dSheet, over || aTurn ? 'idle' : 'attack', 'left', over ? 0 : ts, rightX - (aTurn ? 0 : lunge), dY, r * 2 * dS);
          ring(rightX, dColor, dY, dS);
        } else drawFighter(ctx, dDraw, dFrame, rightX - (aTurn ? 0 : lunge), dY, r * dS, dColor, true);

        // The hit effect plays over the defender once, and only if the hit did damage
        const fx = hitFx && fxImage(hitFx);
        if ((!down || hitFx === 'fire_explosion') && fx && fx.complete && fx.naturalWidth && elapsed < SWING * 2) {
          const frame = Math.floor(elapsed / (SWING * 2) * FX_FRAMES);
          ctx.save();
          ctx.imageSmoothingEnabled = false;
          ctx.save();
          ctx.globalCompositeOperation = 'hard-light';
          ctx.globalAlpha = 0.5;
          ctx.drawImage(fx, frame * 48, 0, 48, 48, rightX - r * 1.3, H / 2 - r * 1.3, r * 2.6, r * 2.6);
          ctx.restore();
          ctx.restore();
        }

        drawVsShield(ctx, W / 2, H / 2);

        // Freeze on the last picture once the swings (and any fall) are done
        _spotlightAnimId = elapsed < 2500 ? requestAnimationFrame(step) : null;
      }

      _spotlightAnimId = requestAnimationFrame(step);
    }

    // The shield behind "VS"
    function drawVsShield(ctx, x, y) {
      ctx.save();
      ctx.translate(x, y);
      ctx.beginPath();
      ctx.moveTo(0, -36);
      ctx.quadraticCurveTo(16, -27, 29, -28);
      ctx.quadraticCurveTo(32, 16, 0, 38);
      ctx.quadraticCurveTo(-32, 16, -29, -28);
      ctx.quadraticCurveTo(-16, -27, 0, -36);
      ctx.closePath();
      ctx.fillStyle = '#2a2a2a'; ctx.fill();
      ctx.lineWidth = 4; ctx.strokeStyle = '#ff7518'; ctx.stroke();
      ctx.fillStyle = '#fff'; ctx.font = 'bold 22px sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('VS', 0, -1);
      ctx.restore();
    }

    function startUnitPreview(fid, uid, status) {
      // Animate the small sprite canvas in the active unit panel
      const previewCanvas = document.getElementById('cc-sim-unit-preview');
      if (!previewCanvas) return;
      if (_previewAnimId) cancelAnimationFrame(_previewAnimId);

      const unit = fighter(unitKey(fid, uid))?.unit || getUnitById(getFactionById(fid), uid);
      getSheet(unit);   // start loading
      if (skillKey(unit?.name || '')) {
        const draw = ts => {
          const el = document.getElementById('cc-sim-unit-preview');
          if (el !== previewCanvas) return;
          const sheet = getSheet(unit);
          if (sheet) {
            const c = el.getContext('2d');
            c.clearRect(0, 0, el.width, el.height);
            drawSheetFrame(c, sheet, status === 'fighting' ? 'attack' : 'idle', 'front', ts, el.width / 2, el.height / 2, el.width);
          } else if (stillLoading(unit)) {
            _previewAnimId = requestAnimationFrame(draw);
            return;
          } else {
            startUnitPreview(fid, uid, status);   // no sheet: use the old sprite
            return;
          }
          _previewAnimId = requestAnimationFrame(draw);
        };
        if (getSheet(unit) || stillLoading(unit)) { _previewAnimId = requestAnimationFrame(draw); return; }
      }
      if (!sim.spriteSheet || !sim.spriteData) return;

      const ctx    = previewCanvas.getContext('2d');
      const W      = previewCanvas.width;
      const H      = previewCanvas.height;
      // For encounter/monster factions, check if sprites actually exist
      let animSet = FACTION_SPRITE[fid];
      if (!animSet) animSet = FACTION_SPRITE['encounters'];
      const animKey = status === 'fighting' ? 'attack' : 'idle';
      let animName = animSet ? animSet[animKey] : null;
      // Fallback: try other monster sprite sets if chosen one doesn't exist
      if (!animName || !sim.spriteData[animName]) {
        const fallbacks = ['lizard_idle','troll_idle','knight_yellow_idle','lizard_run'];
        for (const fb of fallbacks) {
          if (sim.spriteData[fb]) { animName = fb; break; }
        }
      }
      if (!animName || !sim.spriteData[animName]) return;

      const anim = sim.spriteData[animName];
      let frameIdx  = 0;
      let lastTime  = 0;
      let frameTimer = 0;

      function step(ts) {
        if (!document.getElementById('cc-sim-unit-preview')) return;
        frameTimer += ts - lastTime;
        lastTime    = ts;
        const frame = anim.frames[frameIdx % anim.frames.length];
        if (frame && frameTimer >= frame.duration) {
          frameTimer = 0;
          frameIdx   = (frameIdx + 1) % anim.frames.length;
        }
        ctx.clearRect(0, 0, W, H);
        if (frame) {
          ctx.drawImage(sim.spriteSheet, frame.x, frame.y, 20, 20, 0, 0, W, H);
        }
        _previewAnimId = requestAnimationFrame(step);
      }
      _previewAnimId = requestAnimationFrame(step);
    }

    function refreshActiveUnitPanel() {
      const el = document.getElementById('cc-sim-active-unit');
      if (!el) return;
      const curItem = currentQueueItem();
      if (!curItem) {
        el.innerHTML = '<div class="cc-sim-empty" style="color:#ffd600;">Round ' + state.round + ' complete! Press NEXT to begin Round ' + (state.round+1) + '.</div>';
        return;
      }
      const faction = getFactionById(curItem.factionId);
      const unit    = getUnitById(faction, curItem.unitId);
      const us      = getUnitState(curItem.factionId, curItem.unitId);
      if (!faction || !unit || !us) return;

      const color  = faction.color || '#888';
      const maxQ   = unit.quality || 1;
      const curQ   = us.quality   || 0;
      const dots   = Array.from({ length: maxQ }, (_, i) =>
        `<div class="cc-sim-health-dot ${i < curQ ? 'filled' : 'empty'}" style="${i < curQ ? 'border-color:' + color + ';background:' + color + ';' : ''}"></div>`
      ).join('');

      const abilities = Array.isArray(unit.special) && unit.special.length ? abilityTags(unit.special) : '';

      el.innerHTML = `
        <div class="cc-sim-active-card">
          <div style="display:flex;align-items:center;gap:8px;margin-bottom:8px;cursor:pointer;" onclick="window.CC_SIM.zoomToUnit('${unitKey(faction.id, unit.id)}')">
            <div style="width:8px;height:8px;border-radius:50%;background:${color};box-shadow:0 0 8px ${color};flex-shrink:0;"></div>
            <div>
              <div class="cc-sim-active-name">${unit.name}</div>
              <div class="cc-sim-active-faction">${faction.name}</div>
            </div>
          </div>
          <div class="cc-sim-health-track">${dots}</div>
          ${us.shaken   ? '<div style="color:#ffd600;font-size:.75rem;font-weight:700;margin:4px 0;">⚡ SHAKEN (-1 die)</div>' : ''}
          ${us.panicked ? '<div style="color:#ef5350;font-size:.75rem;font-weight:700;margin:4px 0;">💀 PANICKED</div>' : ''}
          <div class="cc-sim-stat-row">
            ${unit.move    ? `<span class="cc-sim-stat-pill move"><i class="fa fa-shoe-prints"></i> ${unit.move}"</span>` : ''}
            ${unit.defense ? `<span class="cc-sim-stat-pill defense"><i class="fa fa-shield-alt"></i> D${unit.defense}</span>` : ''}
            ${unit.range   ? `<span class="cc-sim-stat-pill range"><i class="fa fa-crosshairs"></i> ${unit.range}"</span>` : ''}
            ${unit.cost    ? `<span class="cc-sim-stat-pill cost">${unit.cost}pts</span>` : ''}
          </div>
          ${abilities}
          ${unit.weapon ? '<div style="font-size:.74rem;color:#9e8e78;margin-top:6px;font-style:italic;">' + unit.weapon + '</div>' : ''}
          <canvas id="cc-sim-unit-preview" width="80" height="80" style="display:block;margin:8px auto 0;border-radius:50%;border:2px solid ${color};background:${color}22;"></canvas>
          ${unit.lore ? `<div style="font-size:.73rem;color:var(--cc-text-dim);margin-top:8px;line-height:1.5;font-style:italic;">${unit.lore.slice(0,140)}${unit.lore.length>140?'…':''}</div>` : ''}
          <div style="margin-top:10px;display:flex;gap:6px;flex-wrap:wrap;">
            <button class="cc-btn cc-btn-sm" onclick="window.CC_SIM.soloActivateInPlace('${curItem.factionId}::${curItem.unitId}')">
              <i class="fa fa-bolt"></i> Activate
            </button>
            <button class="cc-btn cc-btn-sm cc-btn-secondary" onclick="window.CC_SIM.markOut('${curItem.factionId}','${curItem.unitId}')">
              Out
            </button>
          </div>
        </div>`;
    }

    function refreshQueueBadge() {
      const el       = document.getElementById('cc-sim-queue-badge');
      const roundEl  = document.getElementById('cc-sim-round-badge');
      const labelEl  = document.getElementById('cc-sim-next-label');
      const remaining = state.queue.length - state.queueIndex;
      const complete  = remaining <= 0;
      if (el)      el.textContent = complete ? 'Round ' + state.round + ' complete' : remaining + ' activations left';
      if (roundEl) roundEl.textContent = 'Round ' + state.round;
      if (labelEl) labelEl.textContent = complete ? 'New Round' : 'Next';
    }

    // ═════════════════════════════════════════════════════════════════════════
    // CONTROLS — public CC_SIM.* functions
    // ═════════════════════════════════════════════════════════════════════════

    let _zoomTimer = null;

    window.CC_SIM.zoomToUnit = function(key) {
      if (!sim.canvas) return;
      const pos = sim.unitPositions[key];
      if (!pos) return;

      // Save original view
      const origScale = sim.viewScale;
      const origX     = sim.viewX;
      const origY     = sim.viewY;
      const targetScale = Math.min(1.2, origScale * 4); // zoom to 4x current, max 1.2
      const targetX   = sim.canvas.width  / 2 - pos.x * targetScale;
      const targetY   = sim.canvas.height / 2 - pos.y * targetScale;

      // Eased zoom in
      const STEPS  = 30;
      const DELAY  = 16;
      let   step   = 0;

      if (_zoomTimer) clearInterval(_zoomTimer);
      _zoomTimer = setInterval(() => {
        step++;
        const t = step / STEPS;
        const ease = t < 0.5 ? 2*t*t : -1+(4-2*t)*t; // ease in-out quad
        sim.viewScale = origScale + (targetScale - origScale) * ease;
        sim.viewX     = origX     + (targetX     - origX)     * ease;
        sim.viewY     = origY     + (targetY     - origY)     * ease;
        if (step >= STEPS) {
          clearInterval(_zoomTimer);
          // Hold for 1.5s then zoom back out
          setTimeout(() => {
            step = 0;
            _zoomTimer = setInterval(() => {
              step++;
              const t2   = step / STEPS;
              const ease2 = t2 < 0.5 ? 2*t2*t2 : -1+(4-2*t2)*t2;
              sim.viewScale = targetScale + (origScale - targetScale) * ease2;
              sim.viewX     = targetX     + (origX     - targetX)     * ease2;
              sim.viewY     = targetY     + (origY     - origY)       * ease2;
              // Just lerp back to original
              sim.viewScale = targetScale + (origScale - targetScale) * ease2;
              sim.viewX     = targetX + (origX - targetX) * ease2;
              sim.viewY     = targetY + (origY - targetY) * ease2;
              if (step >= STEPS) clearInterval(_zoomTimer);
            }, DELAY);
          }, 1500);
        }
      }, DELAY);
    };

    window.CC_SIM.closeUnitInspector = function() {
      const el = document.getElementById('cc-sim-unit-inspector');
      if (el) el.remove();
      if (_inspectorAnimId) { cancelAnimationFrame(_inspectorAnimId); _inspectorAnimId = null; }
    };

    window.CC_SIM.showUnitInspector = function(key) {
      const existing = document.getElementById('cc-sim-unit-inspector');
      if (existing) existing.remove();

      const [fid, uid] = key.split('::');
      const faction = getFactionById(fid);
      const unit    = getUnitById(faction, uid);
      const us      = getUnitState(fid, uid);
      if (!unit) return;

      const color   = (faction && faction.color) || '#ff7518';
      const curQ    = us ? (us.quality || 0) : (unit.quality || 0);
      const maxQ    = unit.quality || 0;
      const isOut   = us && us.out;
      const shaken  = us && us.shaken;
      const panicked= us && us.panicked;

      // Build quality dots
      const qDots = '<div class="cc-sim-health-track">' +
        Array.from({ length: maxQ }, (_, i) =>
          '<div class="cc-sim-health-dot ' + (i < curQ ? 'filled' : 'empty') + '" ' +
          'style="border-color:' + color + ';' + (i < curQ ? 'background:' + color + ';' : '') + '"></div>'
        ).join('') + '</div>';

      // Build special abilities list (tap one to read it)
      const specials = (fighter(key)?.unit.special || unit.special || []);
      const specialHtml = specials.length
        ? abilityTags(specials)
        : '<span style="color:#555;font-size:.75rem;">None</span>';

      // Status tags
      let statusHtml = '';
      if (us && us.petrify) statusHtml += '<span style="background:#90a4ae22;color:#cfd8dc;border:1px solid #90a4ae55;border-radius:4px;padding:2px 8px;font-size:.72rem;margin-right:4px;">STONE ' + us.petrify + ' OF 3</span>';
      if (isOut)    statusHtml += '<span style="background:#ef535022;color:#ef9090;border:1px solid #ef535055;border-radius:4px;padding:2px 8px;font-size:.72rem;margin-right:4px;">OUT</span>';
      if (shaken)   statusHtml += '<span style="background:#fb8c0022;color:#ffb74d;border:1px solid #fb8c0055;border-radius:4px;padding:2px 8px;font-size:.72rem;margin-right:4px;">SHAKEN</span>';
      if (panicked) statusHtml += '<span style="background:#ffd60022;color:#fff176;border:1px solid #ffd60055;border-radius:4px;padding:2px 8px;font-size:.72rem;">PANICKED</span>';

      // Weapon properties
      const wpProps = (unit.weapon_properties || []);
      const wpHtml = wpProps.length
        ? abilityTags(wpProps)
        : '';

      const overlay = document.createElement('div');
      overlay.id = 'cc-sim-unit-inspector';
      overlay.style.cssText = 'position:fixed;inset:0;z-index:10010;background:rgba(0,0,0,0.8);display:flex;align-items:center;justify-content:center;animation:cc-fade-in .15s ease;';
      overlay.addEventListener('click', e => { if (e.target === overlay) overlay.remove(); });

      overlay.innerHTML =
        '<div style="background:#141414;border:1px solid ' + color + '44;border-radius:14px;' +
        'width:min(420px,92vw);max-height:85vh;overflow-y:auto;box-shadow:0 8px 40px #000c;">' +

          // Header
          '<div style="display:flex;align-items:center;gap:12px;padding:1.25rem 1.5rem 1rem;border-bottom:1px solid #222;">' +
            '<div style="width:76px;height:76px;border-radius:50%;overflow:hidden;background:' + color + '22;border:2px solid ' + color + ';' +
              'display:flex;align-items:center;justify-content:center;flex-shrink:0;">' +
              '<canvas id="cc-inspector-sprite" width="72" height="72"></canvas>' +
            '</div>' +
            '<div style="flex:1;min-width:0;">' +
              '<div style="font-size:1.05rem;font-weight:800;color:#fff;">' + unit.name + '</div>' +
              '<div style="font-size:.78rem;color:' + color + ';margin-top:1px;">' + (faction ? faction.name : '') + '</div>' +
            '</div>' +
            '<button onclick="window.CC_SIM.closeUnitInspector()" ' +
              'style="background:none;border:none;color:#666;font-size:1.3rem;cursor:pointer;padding:4px;line-height:1;">&times;</button>' +
          '</div>' +

          // Quality bar
          '<div style="padding:1rem 1.5rem;border-bottom:1px solid #1e1e1e;">' +
            '<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:6px;">' +
              '<span style="font-size:.7rem;text-transform:uppercase;letter-spacing:.08em;color:#666;">Quality</span>' +
              '<span style="font-size:.8rem;color:#ccc;">' + curQ + ' / ' + maxQ + '</span>' +
            '</div>' +
            '<div>' + qDots + '</div>' +
            (statusHtml ? '<div style="margin-top:8px;">' + statusHtml + '</div>' : '') +
          '</div>' +

          // Stats grid
          '<div style="display:flex;flex-wrap:wrap;gap:6px;padding:.75rem 1.5rem;border-bottom:1px solid #1a1a1a;">' +
            _statCell('Move', (unit.move || 6) + '"', 'move') +
            _statCell('Defense', unit.defense ? 'D' + unit.defense : '—', 'defense') +
            _statCell('Range', unit.range ? unit.range + '"' : '—', 'range') +
          '</div>' +

          // Cost
          (unit.cost ? '<div style="padding:.6rem 1.5rem;border-bottom:1px solid #1a1a1a;font-size:.75rem;color:#666;">' +
            '<span style="color:#aaa;font-weight:700;">' + unit.cost + ' pts</span>' +
          '</div>' : '') +

          // Weapon
          (unit.weapon ? '<div style="padding:.75rem 1.5rem;border-bottom:1px solid #1a1a1a;">' +
            '<div style="font-size:.7rem;text-transform:uppercase;letter-spacing:.08em;color:#666;margin-bottom:4px;">Weapon</div>' +
            '<div style="font-size:.85rem;color:#ddd;font-weight:600;">' + unit.weapon + '</div>' +
            (wpHtml ? '<div style="margin-top:5px;">' + wpHtml + '</div>' : '') +
          '</div>' : '') +

          // Special abilities
          '<div style="padding:.75rem 1.5rem;border-bottom:1px solid #1a1a1a;">' +
            '<div style="font-size:.7rem;text-transform:uppercase;letter-spacing:.08em;color:#666;margin-bottom:8px;">Abilities</div>' +
            specialHtml +
          '</div>' +

          // Lore
          (unit.lore ? '<div style="padding:.75rem 1.5rem;">' +
            '<div style="font-size:.7rem;text-transform:uppercase;letter-spacing:.08em;color:#666;margin-bottom:6px;">Lore</div>' +
            '<div style="font-size:.78rem;color:#888;line-height:1.6;font-style:italic;">' + unit.lore + '</div>' +
          '</div>' : '') +

        '</div>';

      document.body.appendChild(overlay);

      // Animate sprite in inspector
      _startInspectorSprite(fid, uid);
    };

    function _statCell(label, value, cssClass) {
      return '<div class="cc-sim-stat-pill ' + cssClass + '" style="flex-direction:column;gap:1px;padding:.5rem .75rem;border-radius:8px;text-align:center;">' +
        '<span style="font-size:.6rem;text-transform:uppercase;letter-spacing:.08em;opacity:.6;font-weight:400;">' + label + '</span>' +
        '<span style="font-size:.95rem;font-weight:800;">' + value + '</span>' +
      '</div>';
    }

    let _inspectorAnimId = null;
    // The card shows the same picture as the model on the table.
    function _startInspectorSprite(fid, uid) {
      if (_inspectorAnimId) { cancelAnimationFrame(_inspectorAnimId); _inspectorAnimId = null; }
      const key = unitKey(fid, uid);
      function step(ts) {
        const canvas = document.getElementById('cc-inspector-sprite');
        const f = fighter(key);
        if (!canvas || !f) { _inspectorAnimId = null; return; }
        const ctx = canvas.getContext('2d'), size = canvas.width;
        ctx.clearRect(0, 0, size, size);
        const sheet = (carriesObelisk(f, key) && getSheet({ name: f.unit.name + ' carry' })) || getSheet(f.unit);
        if (sheet) drawSheetFrame(ctx, sheet, 'idle', 'front', ts, size / 2, size / 2, size);
        else if (!stillLoading(f.unit)) {                       // no art yet: same stand-in as the table
          const set = FACTION_SPRITE[fid] || FACTION_SPRITE['encounters'];
          const frame = set && getSpriteFrame(set.idle, 0);
          ctx.imageSmoothingEnabled = false;
          if (frame && sim.spriteSheet) ctx.drawImage(sim.spriteSheet, frame.x, frame.y, SPRITE_SRC_SIZE, SPRITE_SRC_SIZE, 0, 0, size, size);
        }
        _inspectorAnimId = requestAnimationFrame(step);
      }
      _inspectorAnimId = requestAnimationFrame(step);
    }

    window.CC_SIM.toggleLog = function() {
      const log = document.getElementById('cc-sim-log-over');
      if (log) { log.classList.toggle('open'); document.getElementById('cc-sim-log').scrollTop = 0; }
    };

    function showDeathCallout(unitName, faction) {
      const bar = newsBar();
      if (!bar) return;
      let list = document.getElementById('cc-sim-news-deaths');
      if (!list) {
        bar.innerHTML = '<div id="cc-sim-news-deaths" style="grid-column:1/-1;text-align:center;font-weight:800;"></div>';
        list = bar.firstChild;
      }
      const line = document.createElement('div');
      line.style.color = (faction && faction.color) || '#ef5350';
      line.textContent = '☠ ' + unitName + ' is KILLED';
      list.appendChild(line);
    }

    window.CC_SIM.soloActivateInPlace = function(key) {
      // Player clicked Activate without dragging — show action menu at current position
      const [fid] = key.split('::');
      if (sim.soloFactionId && fid === sim.soloFactionId) {
        // Mark as moved so the menu appears
        sim.soloMovedThisTurn = true;
        sim.soloWaiting = false;
        window.CC_SIM.showSoloActionMenu(key);
      } else {
        window.CC_SIM.activateAndAdvance();
      }
    };

    window.CC_SIM.showSoloActionMenu = function(key) {
      // Show action choice for solo player unit
      const [fid, uid] = key.split('::');
      const faction = getFactionById(fid);
      const unit    = getUnitById(faction, uid);
      const us      = getUnitState(fid, uid);
      if (!unit || !us) return;

      const color = (faction && faction.color) || '#ff7518';
      const existing = document.getElementById('cc-sim-solo-action-menu');
      if (existing) existing.remove();

      // Find enemies in range
      const pos = sim.unitPositions[key];
      const rangeInches = unit.range || 0;
      const enemies = [];
      Object.entries(sim.unitPositions).forEach(([eKey, ePos]) => {
        if (!ePos || ePos.status === 'routed') return;
        const [eFid] = eKey.split('::');
        if (eFid === fid) return;
        const dist = gridDist(pos.x, pos.y, ePos.x, ePos.y);
        const eFaction = getFactionById(eFid);
        const eUnit    = getUnitById(eFaction, eKey.split('::')[1]);
        if (!eUnit) return;
        // Flying: only another flyer can reach it by hand. Everyone else has to shoot.
        const outOfReach = (fighter(eKey)?.skills.has('flying') && !fighter(key)?.skills.has('flying'));
        if (isGridAdjacent(pos.x, pos.y, ePos.x, ePos.y) && !outOfReach) {
          enemies.push({ key: eKey, name: eUnit.name, type: 'melee', dist });
        } else if (rangeInches > 0 && dist <= rangeInches) {
          enemies.push({ key: eKey, name: eUnit.name, type: 'ranged', dist });
        }
      });

      const menu = document.createElement('div');
      menu.id = 'cc-sim-solo-action-menu';
      menu.style.cssText = 'position:fixed;inset:0;z-index:10003;background:rgba(0,0,0,0.75);display:flex;align-items:center;justify-content:center;';

      let buttonsHtml = '';
      if (enemies.length > 0) {
        enemies.forEach(e => {
          const icon = e.type === 'ranged' ? 'fa-crosshairs' : 'fa-sword';
          buttonsHtml += '<button class="cc-btn" style="width:100%;margin-bottom:6px;background:' + color + '22;color:' + color + ';border:1px solid ' + color + ';" ' +
            'onclick="window.CC_SIM.soloAttack(this)" data-akey="' + key + '" data-dkey="' + e.key + '" data-type="' + e.type + '">' +
            '<i class="fa ' + icon + '"></i> ' + (e.type === 'ranged' ? 'Shoot' : 'Melee') + ': ' + e.name + ' (' + e.dist + '")</button>';
        });
      }

      // Skills that use an action
      const abilities = (unit.special || []).filter(a => SOLO_ACTIONS.has(skillKey(a)));
      abilities.forEach(a => {
        const name = typeof a === 'string' ? a : (a.name || a);
        buttonsHtml += '<button class="cc-btn cc-btn-secondary" style="width:100%;margin-bottom:6px;" ' +
          'onclick="window.CC_SIM.soloAbility(this)" data-key="' + key + '" data-ability="' + name + '">' +
          '<i class="fa fa-magic"></i> ' + name + '</button>';
      });

      buttonsHtml += '<button class="cc-btn cc-btn-secondary" style="width:100%;margin-top:6px;" ' +
        'onclick="window.CC_SIM.soloSkipAction(this)" data-key="' + key + '">' +
        '<i class="fa fa-forward"></i> Skip / Hold</button>';

      menu.innerHTML = '<div style="background:var(--cc-bg-darker,#0d0d0d);border:1px solid ' + color + ';border-radius:12px;padding:1.5rem;min-width:280px;max-width:380px;">' +
        '<div style="font-size:1rem;font-weight:700;color:#fff;margin-bottom:1rem;">' + unit.name + ' — Choose Action</div>' +
        buttonsHtml + '</div>';
      document.body.appendChild(menu);
    };

    window.CC_SIM.soloAttack = function(btnOrKey, defenderKey, type) {
      const menu = document.getElementById('cc-sim-solo-action-menu');
      // Support both direct call and data-attribute button call
      let attackerKey = btnOrKey;
      if (btnOrKey && btnOrKey.dataset) {
        attackerKey = btnOrKey.dataset.akey;
        defenderKey = btnOrKey.dataset.dkey;
        type        = btnOrKey.dataset.type;
      }
      if (menu) menu.remove();
      const aPos = sim.unitPositions[attackerKey];
      if (aPos) aPos.status = 'fighting';
      resolveEngagement(attackerKey, defenderKey, true, { ranged: type === 'ranged' });
      addNoise(type === 'ranged' ? NOISE_VALUES.shot : NOISE_VALUES.melee, type);
      setTimeout(() => window.CC_SIM.soloMoveComplete(), 800);
    };

    window.CC_SIM.soloAbility = function(btnOrKey, abilityName) {
      let key = btnOrKey;
      if (btnOrKey && btnOrKey.dataset) { key = btnOrKey.dataset.key; abilityName = btnOrKey.dataset.ability; }
      const menu = document.getElementById('cc-sim-solo-action-menu');
      if (menu) menu.remove();
      applyAbilityEffect(key, abilityName || '');
      setTimeout(() => window.CC_SIM.soloMoveComplete(), 600);
    };

    window.CC_SIM.soloSkipAction = function(btnOrKey) {
      let key = btnOrKey;
      if (btnOrKey && btnOrKey.dataset) key = btnOrKey.dataset.key;
      const menu = document.getElementById('cc-sim-solo-action-menu');
      if (menu) menu.remove();
      window.CC_SIM.soloMoveComplete();
    };

    function applyAbilityEffect(attackerKey, abilityName) {
      const f = fighter(attackerKey);
      if (!f || !f.pos) return;
      const n = findNearestEnemy(f.fid, P(f.pos));
      // Offer only the chosen skill to the rules
      f.skills = new Set([skillKey(abilityName)]);
      if (!useSpecialAction(f, n.key ? fighter(n.key) : null, new Set())) {
        simLog(f.unit.name + ': no target for ' + abilityName + '.', 'event');
      }
    }

    window.CC_SIM.soloMoveComplete = function() {
      // Called after player finishes dragging their unit
      const cur = currentQueueItem();
      if (!cur) return;
      // Check for engagement after move
      const key = unitKey(cur.factionId, cur.unitId);
      const pos = sim.unitPositions[key];
      if (pos) {
        const { key: enemyKey, dist: enemyDist } = findNearestEnemy(cur.factionId, pos);
        if (enemyKey && enemyDist <= GRID_PX * 2) {
          resolveEngagement(key, enemyKey, true);
          addNoise(NOISE_VALUES.melee, 'Melee');
        }
      }
      sim.soloWaiting = false;
      const waitEl = document.getElementById('cc-sim-waiting-badge');
      if (waitEl) waitEl.classList.remove('visible');
      // Advance to next unit
      setTimeout(() => window.CC_SIM.nextActivation(), 800);
    };

    window.CC_SIM.nextActivation = function() {
      if (state.over) return;
      if (newsBar()) newsBar().innerHTML = NEWS_IDLE;   // the last fight is old news
      if (isRoundComplete()) {
        startNewRound();
        render();
        return;
      }
      advanceQueue();
      if (checkGameOver()) { refreshFactionList(); return; }

      const cur = currentQueueItem();

      // Solo mode: if this unit belongs to the player, wait for drag input
      if (cur && sim.soloFactionId && cur.factionId === sim.soloFactionId) {
        sim.soloMovedThisTurn = false;
        // If solo unit is still staged, slide onto table before allowing drag
        const _soloKey = unitKey(cur.factionId, cur.unitId);
        const _soloPos = sim.unitPositions[_soloKey];
        if (_soloPos && _soloPos.staged) {
          _soloPos.staged = false;
          const _soloUnit = getUnitById(getFactionById(cur.factionId), cur.unitId);
          const _moveIn   = Math.max(2, (_soloUnit ? _soloUnit.move || 6 : 6));
          const _bCX = MAP_SIZE / 2, _bCY = MAP_SIZE / 2;
          const _sdx = _bCX - _soloPos.x, _sdy = _bCY - _soloPos.y;
          const _in  = freeSpot(_soloPos.x + _sdx * _moveIn / Math.max(1, tableInches(0, 0, _sdx, _sdy)), _soloPos.y + _sdy * _moveIn / Math.max(1, tableInches(0, 0, _sdx, _sdy)));
          const _seX = _in.x, _seY = _in.y;
          _soloPos.targetX = _seX; _soloPos.targetY = _seY; _soloPos.status = 'moving';
          setTimeout(() => {
            _soloPos.x = _seX; _soloPos.y = _seY;
            _soloPos.mapX = _seX; _soloPos.mapY = MAP_SIZE - _seY;
            _soloPos.targetX = undefined; _soloPos.targetY = undefined;
            sim.soloWaiting = true;
            const waitEl = document.getElementById('cc-sim-waiting-badge');
            if (waitEl) waitEl.classList.add('visible');
          }, 700);
        } else {
          sim.soloWaiting = true;
          const waitEl2 = document.getElementById('cc-sim-waiting-badge');
          if (waitEl2) waitEl2.classList.add('visible');
        }
      } else {
        sim.soloWaiting = false;
        const waitEl = document.getElementById('cc-sim-waiting-badge');
        if (waitEl) waitEl.classList.remove('visible');
      }

      // Smooth camera follow
      if (cur) smoothCameraToUnit(unitKey(cur.factionId, cur.unitId));

      refreshActiveUnitPanel();
      refreshFactionList();
      refreshQueueBadge();
      // Defer sprite preview until after DOM has updated
      const _cur = currentQueueItem();
      if (_cur) setTimeout(() => startUnitPreview(_cur.factionId, _cur.unitId, 'idle'), 50);
    };

    // How long a fight result stays up before Auto moves on. Bigger = longer pause.
    const RESULT_HOLD_MS = 2500;
    const holdFor = moveMs => Math.max(moveMs, (sim.newsAt || -RESULT_HOLD_MS) + RESULT_HOLD_MS - performance.now());

    window.CC_SIM.activateAndAdvance = function(callback) {
      const cur = currentQueueItem();
      if (!cur || state.over) { if (callback) callback(); return; }

      // Skip solo player's units — they control manually
      if (sim.soloFactionId && cur.factionId === sim.soloFactionId && !sim.autoRunning) {
        // Manual solo mode: wait for player input (nextActivation already set soloWaiting)
        if (callback) callback();
        return;
      }

      const key = unitKey(cur.factionId, cur.unitId);
      const pos = sim.unitPositions[key];
      const unit = getUnitById(getFactionById(cur.factionId), cur.unitId);

      // Camera first — center on this unit before it acts
      smoothCameraToUnit(key);

      // Short delay then activate
      setTimeout(() => {
        // If unit is still staged off-table, slide it onto the table first
        // If unit is still staged on edge, slide it INWARD one move distance
        if (pos && pos.staged) {
          pos.staged = false;
          // Entry point: move inward from edge toward board center
          const _unit3 = unit;
          const _moveIn = _unit3?.move ?? 6;
          const _boardCX = MAP_SIZE / 2 * sim.viewScale + sim.viewX;  // canvas center
          const _boardCY = MAP_SIZE / 2 * sim.viewScale + sim.viewY;
          // direction from current pos toward board center in canvas coords
          const _dx3 = MAP_SIZE / 2 - pos.x, _dy3 = MAP_SIZE / 2 - pos.y;
          // Never walk on inside a building
          const _spot = freeSpot(pos.x + _dx3 * _moveIn / Math.max(1, tableInches(0, 0, _dx3, _dy3)), pos.y + _dy3 * _moveIn / Math.max(1, tableInches(0, 0, _dx3, _dy3)));
          const _entX = _spot.x, _entY = _spot.y;
          pos.targetX = _entX; pos.targetY = _entY; pos.status = 'moving';
          setTimeout(() => {
            pos.x = _entX; pos.y = _entY;
            pos.mapX = _entX; pos.mapY = MAP_SIZE - _entY;
            pos.targetX = undefined; pos.targetY = undefined;
            simulateActivation(cur.factionId, cur.unitId, _moveIn);
            const moveDuration = unit ? Math.max(600, (unit.move || 6) * 80) : 800;
            setTimeout(() => { window.CC_SIM.nextActivation(); if (callback) callback(); }, holdFor(moveDuration));
          }, 700);
        } else {
          if (pos) pos.status = 'moving';
          simulateActivation(cur.factionId, cur.unitId);
          const moveDuration = unit ? Math.max(600, (unit.move || 6) * 80) : 800;
          setTimeout(() => { window.CC_SIM.nextActivation(); if (callback) callback(); }, holdFor(moveDuration));
        }
      }, 350);
    };

    window.CC_SIM.markOut = function(fid, uid) {
      setUnitState(fid, uid, { out: true });
      const pos = sim.unitPositions[unitKey(fid, uid)];
      if (pos) pos.status = 'routed';
      const faction = getFactionById(fid);
      const unit    = getUnitById(faction, uid);
      simLog(`${unit?.name || uid} marked as OUT.`, 'combat');
      window.CC_SIM.nextActivation();
    };

    window.CC_SIM.addNoise = function(amount, label) {
      addNoise(amount, label || 'Manual');
      refreshNoiseBars();
    };

    window.CC_SIM.rollEvent = function() {
      const ev = rollCanyonEvent();
      if (!ev) simLog('[Event] Nothing happens this round.', 'event');
    };

    const truckMission = id => String(id).startsWith('truck:') &&
      (state.truckData?.missions || []).find(m => 'truck:' + m.id === id);

    window.CC_SIM.selectScenario = async function(id) {
      state.selectedScenarioId = id;
      state.scenarioFactions = [];
      render();
      loadRosterList();
      const mission = truckMission(id);
      if (mission) {                                    // built in: Rangers always play
        const rival = mission.required?.[0] || 'shine_riders';
        state.scenarioFactions = ['monster_rangers', rival];
        document.querySelectorAll('.cc-sim-faction-check').forEach(cb => { cb.checked = state.scenarioFactions.includes(cb.value); });
        return;
      }
      // Look inside the scenario so the right boxes start ticked
      try {
        const data = docToJson(await safeLoadDocument(id));
        const list = data?.factions || data?.scenario?.factions || [];
        if (state.selectedScenarioId !== id || state.phase !== 'setup') return;
        state.scenarioFactions = list.map(f => f.id);
        document.querySelectorAll('.cc-sim-faction-check').forEach(cb => { cb.checked = state.scenarioFactions.includes(cb.value); });
      } catch (e) { console.warn('Could not read scenario factions:', safeErr(e)); }
    };

    window.CC_SIM.fetchScenarios = async function() {
      if (!window.CC_STORAGE) { render(); return; }
      state.loadingMsg = 'Fetching scenarios…';
      state.phase = 'loading';
      render();
      try {
        // CC_STORAGE uses loadDocumentList() — filter to SCN_ files only (same as turn counter)
        const allDocs = await window.CC_STORAGE.loadDocumentList(SCENARIO_FOLDER);
        // Case-insensitive match — handles both SCN_ and scn_ prefixes
        const scenarios = (allDocs || []).filter(d => d.name && d.name.toLowerCase().indexOf('scn_') === 0);
        state.availableScenarios = scenarios.map(d => ({
          id:   d.id,
          // Strip SCN_ prefix, timestamp suffix, underscores — same as turn counter
          name: d.name.replace(/^scn_/i, '').replace(/_\d{13}(\.json)?$/i, '').replace(/\.json$/i, '').replace(/_/g, ' ').trim() || 'Scenario ' + d.id,
          date: d.write_date ? new Date(d.write_date).toLocaleDateString() : '',
        }));
      } catch (e) { console.warn('fetchScenarios error:', safeErr(e)); state.availableScenarios = []; }
      state.phase = 'setup';
      render();
    };

    window.CC_SIM.launchSimulator = async function() {
      if (!state.selectedScenarioId) return;
      // Grab mapId from input BEFORE we replace the setup screen
      const mapIdInput  = document.getElementById('cc-sim-map-id-input');
      const mapIdValue  = (mapIdInput  ? mapIdInput.value  : '').trim();
      const soloInput   = document.getElementById('cc-sim-solo-select');
      sim.soloFactionId = (soloInput   ? soloInput.value   : '') || null;
      // 0 = default size (the scenario's points)
      state.armySize = Number(document.getElementById('cc-sim-army-size')?.value) || 0;
      // Read faction checkboxes — unchecked = exclude from sim
      const factionChecks = document.querySelectorAll('.cc-sim-faction-check');
      const enabledFactions = new Set();
      factionChecks.forEach(cb => { if (cb.checked) enabledFactions.add(cb.value); });
      if (enabledFactions.size === 1) { alert('Tick at least two factions so there is someone to fight.'); return; }
      const mission = truckMission(state.selectedScenarioId);
      if (mission) {
        ['monster_rangers', ...(mission.required || [])].forEach(id => enabledFactions.add(id));
        if (enabledFactions.size < 2) enabledFactions.add('shine_riders');
      }
      state.scenarioFactions = [...enabledFactions];
      state.rosterPick = {};
      document.querySelectorAll('.cc-sim-roster-pick').forEach(sel => { state.rosterPick[sel.dataset.faction] = sel.value; });
      sim.enabledFactions = enabledFactions.size > 0 ? enabledFactions : null; // null = all
      if (sim.soloFactionId) simLog('Solo mode: you control ' + (FACTION_META[sim.soloFactionId] && FACTION_META[sim.soloFactionId].name || sim.soloFactionId), 'deploy');
      state.phase      = 'loading';
      state.loadingMsg = 'Loading scenario…';
      render();

      try {
        // 1. Load scenario
        // A truck mission comes from the built-in list, or a saved scenario that names one
        const scenario = battle?.story || (battle
          ? { name: 'Battle for ' + battle.placeName, danger: 3, location: battle.place, scenario: {},
              factions: [battle.attacker, battle.defender].map(id => ({ id, npc: false })) }
          : mission
          ? { name: mission.name, danger: 3, factions: [], scenario: { truck_mission: mission.id } }
          : docToJson(await safeLoadDocument(state.selectedScenarioId)));
        if (!scenario) throw new Error('Scenario data empty');
        // Scenario builder wraps data as { scenario: {...}, factions: [...], name, danger, ... }
        // Turn counter uses: payload.scenario for the actual scenario, payload.factions for faction list
        const payload = scenario;
        state.scenarioSave   = payload.scenario || payload;
        state.scenarioName   = payload.name || (payload.scenario && payload.scenario.name) || 'Scenario';
        // Load objectives from scenario data
        const _scn = payload.scenario || payload;
        const _rawObjs = _scn.objectives || _scn.mission_objectives || [];
        state.objectives = _rawObjs
          .filter(o => o && typeof o === 'object' && (o.x || o.map_x))
          .map((o, i) => ({
            id:    o.id   || 'obj_' + i,
            x:     parseFloat(o.x   || o.map_x || MAP_SIZE / 2),
            y:     parseFloat(o.y   || o.map_y || MAP_SIZE / 2),
            type:  o.type || o.objective_type || 'capture',
            label: (o.label || o.name || o.title || ('Obj ' + (i + 1))).toString().slice(0, 16),
            controlled_by: null,
          }));
        const truckId = state.scenarioSave.truck_mission;
        const truckDef = truckId && (await loadTruckData())?.missions.find(m => m.id === truckId);
        if (truckDef) ['monster_rangers', ...(truckDef.required || [])].forEach(id => sim.enabledFactions?.add(id));
        state.mission        = null;
        state.round          = 1;
        root.querySelectorAll('.cc-sim-result').forEach(e => e.remove());
        state.over           = false;
        state.vp             = {};
        state.scored         = {};
        state.streak         = {};
        state.materials      = [];
        state.lastEncounterRound = 0;
        state.sky            = null;
        state.unitState      = {};
        sim.unitPositions    = {};
        sim.deathMarkers     = [];
        state.noiseThreshold = 16 + ((payload.danger || (payload.scenario && payload.scenario.danger_rating) || 3) * 2);
        const mp = state.scenarioSave && state.scenarioSave.monster_pressure;
        state.monsterRoster  = (mp && mp.monsters) || [];

        // 2. Load factions — mirrors turn counter logic exactly
        // Scenario save has: factions: [{ id, npc }]
        // We then load saved rosters from Odoo folder 90 (non-SCN_ files)
        state.loadingMsg = 'Loading faction rosters...';
        render();

        const rawFactions = payload.factions || (payload.scenario && payload.scenario.factions) || [];
        // Your ticked boxes decide who plays. Nothing ticked = the scenario's own list.
        const wanted = sim.enabledFactions
          ? [...sim.enabledFactions].map(id => rawFactions.find(f => f.id === id) || { id, npc: id === 'monsters' })
          : rawFactions;
        const pendingFactions = wanted
          .map(f => ({ id: f.id, npc: f.npc !== undefined ? f.npc : (f.isNPC !== undefined ? f.isNPC : true) }))
          .filter(f => !!FACTION_META[f.id]);

        // Load all non-SCN docs from folder 90 to find matching rosters
        let factionSaveDocs = [];
        if (window.CC_STORAGE) {
          try {
            const allDocs2 = await window.CC_STORAGE.loadDocumentList(FACTION_SAVE_FOLDER).catch(() => []);
            const nonScenario = (allDocs2 || []).filter(d => d.name && d.name.toLowerCase().indexOf('scn_') !== 0);
            factionSaveDocs = await Promise.all(nonScenario.map(async d => {
              const parsed = await safeLoadDocument(d.id);
              const data   = parsed ? docToJson(parsed) : null;
              if (data) {
                d._factionId = data.faction || null;
                d._armyName  = data.armyName || data.name || null;
                d._data      = data;
              }
              return d;
            }));
          } catch (e) { console.warn('Faction save list failed:', safeErr(e)); }
        }

        const loadedFactions = [];

        for (const fDef of pendingFactions) {
          const fid = fDef.id;
          let faction = null;

          // Match saved roster by faction id — prefer one matching the scenario point value
          const pts = battle ? battle.points[fid] : payload.pts || 0;
          const pick = state.rosterPick?.[fid] || '';
          // Choosing an army size means a new random army, unless you pick a saved one by name.
          const skipSaved = pick === 'random' || (!!state.armySize && !pick);
          const matches = skipSaved ? [] : factionSaveDocs.filter(d => d._factionId === fid);
          let matchDoc = matches.find(d => String(d.id) === pick) || null;
          if (matchDoc) {
            // you chose this one
          } else if (matches.length === 1) {
            matchDoc = matches[0];
          } else if (matches.length > 1 && pts) {
            // Prefer the roster whose budget matches the scenario point value
            matchDoc = matches.find(d => d._data && (d._data.budget === pts || d._data.totalCost === pts))
                    || matches[0];
          } else if (matches.length > 1) {
            matchDoc = matches[0];
          }
          // In a campaign you can only field what you can pay for.
          if (battle && matchDoc && !(matchDoc._data?.totalCost <= pts)) matchDoc = null;
          if (matchDoc && matchDoc._data) {
            faction = buildFactionFromSave(fid, matchDoc._data, fDef.npc, await loadFactionData(fid));
            console.log('Loaded saved roster for', fid, ':', matchDoc.name);
          }

          // Fallback: load default faction data from CDN
          if (!faction) {
            const data = await loadFactionData(fid);
            if (data) faction = trimToPoints(buildFactionEntry(fid, data, fDef.npc, null), state.armySize || pts || 500, data, !!state.armySize || fid === 'local_rabble');
            if (faction) {
              const total = faction.allUnits.reduce((sum, u) => sum + (u.cost || 0), 0);
              const why = skipSaved ? ': a random army was picked' : ': no saved roster, so a random army was picked';
              simLog(faction.name + why + ' (' + faction.allUnits.length + ' models, ' + total + ' points).', 'deploy');
            }
          }

          if (faction) {
            // Monsters hired in Hrothville come along to this campaign battle.
            const hired = battle?.hired?.[fid] || [];
            if (hired.length) {
              const beasts = buildFactionEntry(fid, await loadFactionData('monsters'), false, false).allUnits;
              hired.forEach((name, i) => {
                const u = beasts.find(b => b.name === name);
                if (u) faction.allUnits.push({ ...u, id: 'hired_' + i });
              });
            }
            if (truckDef) await crewUp(faction, truckDef);
            initUnitStates(faction);
            loadedFactions.push(faction);
          } else {
            console.warn('Could not load faction:', fid);
          }
        }

        // Filter to only enabled factions
        const filteredFactions = sim.enabledFactions
          ? loadedFactions.filter(f => sim.enabledFactions.has(f.id))
          : [...loadedFactions];   // a copy: the list is emptied just below
        if (!filteredFactions.length) throw new Error('No factions loaded');
        loadedFactions.length = 0;
        filteredFactions.forEach(f => loadedFactions.push(f));
        if (!loadedFactions.length) throw new Error('No factions loaded');
        state.factions       = loadedFactions;
        state.noiseLevel     = scenario.noiseLevel     || 0;
        state.noiseThreshold = scenario.noiseThreshold || state.noiseThreshold;
        state.monstersTriggered = scenario.monstersTriggered || 0;
        state.monsterRoster  = scenario.monsterRoster  || [];

        // 3. Load monster pool
        await loadMonsterPool();

        // 4. Load map (optional) — use value captured before loading screen rendered
        // No map chosen? Use the one named after the scenario's place, if there is one.
        const place = String(payload.location || state.scenarioSave?.location?.name || '')
          .toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
        await loadPlaceList();
        let mapId = mapIdValue || battle?.map || scenario.mapId ||
          (placeMapId(place) ? 'place:' + place : MAP_LIST.some(m => m.id === place) ? place : '');
        if (truckDef && !mapId) mapId = 'random:' + truckDef.map;
        if (battle && !mapId && RANDOM_PLACES.some(([id]) => id === place)) mapId = 'random:' + place;
        sim.mapData = null;
        sim.groundLayer = null;
        if (mapId.startsWith('place:')) {
          state.loadingMsg = 'Setting up the map…';
          render();
          await loadPlaceMap(mapId.slice(6));
          buildTerrainBlockedMap();
          simLog('🗺️ ' + sim.mapData.map_title + '.', 'event');
        } else if (mapId.startsWith('random:')) {
          state.loadingMsg = 'Building a random map…';
          render();
          await loadRandomMap(mapId.slice(7));
          buildTerrainBlockedMap();
          simLog('🗺️ ' + sim.mapData.map_title + ' built.', 'event');
        } else if (mapId) {
          state.loadingMsg = `Loading map "${mapId}"…`;
          render();
          try {
            const mapUrl = RAW_BASE + 'data/src/terrain_instances/map_' + mapId + '.json?t=' + Date.now();
            const res    = await fetch(mapUrl);
            if (res.ok) {
              sim.mapData = safeParseJson(await res.text());
              if (sim.mapData) {
                await loadTerrainCatalog();
                await preloadTerrainImages();
                buildTerrainBlockedMap();
                console.log('Map loaded:', mapId);
              }
            }
          } catch (e) { console.warn('Map load failed:', safeErr(e)); }
        }

        // 5. Load sprites + tabletop
        state.loadingMsg = 'Loading sprite assets…';
        render();
        state.press = null;
        await Promise.all([loadSpriteAssets(), loadTabletop()]);

        // 6. Deploy and build queue
        // Saved scenarios have no Objective positions, so place the standard 3
        if (!state.objectives.length && !truckDef) {
          state.objectives = placeObjectives(tokensFor(_scn));
        }
        if (!truckDef) state.objectives.push(...scatterItems(_scn));
        placeMaterials();
        await planStorm();
        placeScatter();
        simLog('📍 ' + state.objectives.length + ' objectives placed. The game lasts ' + LAST_ROUND + ' rounds.', 'event');
        fxList = [];
        try { deployAllFactions(); } catch(e) { throw new Error('deployAllFactions failed: ' + e.message); }
        if (truckDef) {
          state.mission = window.CC_TRUCK.create(state.truckData, truckId, truckTools());
          state.mission.setup();
        }
        try { buildQueue(); }        catch(e) { throw new Error('buildQueue failed: ' + e.message); }

        state.phase = 'playing';
        simLog('Game start: ' + state.scenarioName + ' Round ' + state.round, 'round');

        try { render(); }            catch(e) { throw new Error('render failed: ' + e.message); }

      } catch (err) {
        // Log full stack so we can see exactly which line crashed
        console.error('❌ Simulator launch failed:', err);
        console.error('Stack:', err && err.stack ? err.stack : '(no stack)');
        state.phase = 'setup';
        render();
        alert('Failed to launch simulator: ' + (err && err.message ? err.message : String(err)));
      }
    };

    window.CC_SIM.focusFaction = function(fid) {
      // Pan camera to show this faction's units
      const units = Object.entries(sim.unitPositions)
        .filter(([k, pos]) => pos && k.startsWith(fid + '::'))
        .map(([, pos]) => pos);
      if (!units.length || !sim.canvas) return;
      const cx = units.reduce((s, p) => s + p.x, 0) / units.length;
      const cy = units.reduce((s, p) => s + p.y, 0) / units.length;
      sim.viewX = sim.canvas.width  / 2 - cx * sim.viewScale;
      sim.viewY = sim.canvas.height / 2 - cy * sim.viewScale;
    };

    // ── CAMERA ───────────────────────────────────────────────────────────
    // The table's middle is (2048, 2000): a touch above centre so tall things fit.
    function fitScale() {
      return Math.min(sim.canvas.width / 4100, sim.canvas.height / 2300);
    }
    function fitTable() {
      sim.viewScale = fitScale();
      sim.viewX = sim.canvas.width  / 2 - 2048 * sim.viewScale;
      sim.viewY = sim.canvas.height / 2 - 2000 * sim.viewScale;
    }
    // The middle of the screen always stays over the table, so it can't get lost
    function keepTableInView() {
      const k = sim.viewScale, w = sim.canvas.width / 2, h = sim.canvas.height / 2;
      const x = Math.max(600, Math.min(3500, (w - sim.viewX) / k));
      const y = Math.max(1300, Math.min(2800, (h - sim.viewY) / k));
      sim.viewX = w - x * k;
      sim.viewY = h - y * k;
    }
    // Zoom toward a spot. Zooming out glides back to the centred whole-table view.
    function zoomAt(px, py, factor) {
      const fit = fitScale();
      const next = Math.max(fit, Math.min(2, sim.viewScale * factor));
      const k = next / sim.viewScale;
      sim.viewX = px - (px - sim.viewX) * k;
      sim.viewY = py - (py - sim.viewY) * k;
      sim.viewScale = next;
      if (factor < 1) {
        const pull = Math.min(1, (1 - factor) * (next < fit * 1.5 ? 6 : 1));
        sim.viewX += (sim.canvas.width / 2 - 2048 * next - sim.viewX) * pull;
        sim.viewY += (sim.canvas.height / 2 - 2000 * next - sim.viewY) * pull;
        if (next === fit) fitTable();
      }
      keepTableInView();
    }

    window.CC_SIM.zoom = function(factor) {
      if (!sim.canvas) return;
      zoomAt(sim.canvas.width / 2, sim.canvas.height / 2, factor);
    };

    window.CC_SIM.zoomFit = function() {
      if (!sim.canvas) return;
      fitTable();
      sim.camTargetX = null;
      sim.camTargetY = null;
    };

    window.CC_SIM.toggleAuto = function() {
      if (sim.autoRunning) {
        sim.autoRunning = false;
        const btn = document.getElementById('cc-sim-auto-btn');
        if (btn) btn.innerHTML = '<i class="fa fa-play"></i> Auto';
      } else {
        sim.autoRunning = true;
        const btn = document.getElementById('cc-sim-auto-btn');
        if (btn) btn.innerHTML = '<i class="fa fa-stop"></i> Stop';
        // Use a recursive setTimeout chain — waits for each activation to complete
        function autoStep() {
          if (!sim.autoRunning) return;
          // Play on, round after round, until the game is over
          if (state.over) {
            sim.autoRunning = false;
            const b = document.getElementById('cc-sim-auto-btn');
            if (b) b.innerHTML = '<i class="fa fa-play"></i> Auto';
            return;
          }
          if (isRoundComplete()) {
            window.CC_SIM.nextActivation();   // starts the next round
            const b = document.getElementById('cc-sim-auto-btn');
            if (b) b.innerHTML = '<i class="fa fa-stop"></i> Stop';
            setTimeout(autoStep, sim.simSpeed);
            return;
          }
          window.CC_SIM.activateAndAdvance(function() {
            if (sim.autoRunning) setTimeout(autoStep, sim.simSpeed);
          });
        }
        setTimeout(autoStep, 100);
      }
    };

    // ═════════════════════════════════════════════════════════════════════════
    // INITIAL BOOT
    // ═════════════════════════════════════════════════════════════════════════

    window.CC_SIM.stop = () => { sim.autoRunning = false; };

    // Campaign battle: skip the setup screen, start at once and play itself.
    if (battle) {
      state.selectedScenarioId = 'campaign';
      state.phase = 'loading';
      state.loadingMsg = 'Setting up the battle…';
      render();
      fetchMapList().then(() => window.CC_SIM.launchSimulator()).then(() => {
        if (state.phase !== 'playing' || _destroyed) return;
        window.CC_SIM.toggleAuto();
      });
      return;
    }

    // If CC_STORAGE is already present when we mount, fetch scenarios immediately
    // Fetch map list from GitHub, then render setup screen
    if (window.CC_STORAGE) {
      window.CC_SIM.fetchScenarios();
    }
    fetchMapList().then(() => { if (state.phase === 'setup') render(); });
    loadTruckData().then(() => { if (state.phase === 'setup') render(); }).catch(e => console.warn(safeErr(e)));

  } // end mount()

  // ── Destroy ──────────────────────────────────────────────────────────────────
  function destroy() {
    _destroyed = true;
    if (typeof destroyCanvas === 'function') destroyCanvas();
    const canvas = document.getElementById('cc-sim-canvas');
    if (canvas) canvas.remove();
    if (window.CC_SIM) {
      window.CC_SIM.stop?.();
      if (window.CC_SIM._autoTimer) clearInterval(window.CC_SIM._autoTimer);
      window.CC_SIM = {};
    }
    console.log('🎮 Game Simulator destroyed');
  }

  // ── Register ─────────────────────────────────────────────────────────────────
  window.CC_APP = {
    mount,
    init: function (o) { return mount(o.root, o.ctx || {}); },   // used by cc_loader_core.js
    destroy
  };
  console.log('🎮 CC_APP (Game Simulator) registered');

}()); // end IIFE
