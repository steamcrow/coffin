// ================================
// Rules Explorer App
// File: coffin/apps/app_rules_explorer/cc_app_rules_explorer.js
// ================================

console.log("📘 Rules Explorer app loaded");

(function () {
  var _destroyFn = null;

  async function mount(rootEl, ctx) {
    var root = rootEl;
    console.log("🚀 Rules Explorer init", ctx);

    // ---- LOAD CSS FROM GITHUB ----
    if (!document.getElementById('cc-core-ui-styles')) {
      fetch('https://raw.githubusercontent.com/steamcrow/coffin/main/ui/cc_ui.css?t=' + Date.now())
        .then(res => res.text())
        .then(css => {
          const style = document.createElement('style');
          style.id = 'cc-core-ui-styles';
          style.textContent = css;
          document.head.appendChild(style);
          console.log('✅ Core UI CSS applied!');
        })
        .catch(err => console.error('❌ Core CSS load failed:', err));
    }

    if (!document.getElementById('cc-rules-explorer-styles')) {
      fetch('https://raw.githubusercontent.com/steamcrow/coffin/main/apps/app_rules_explorer/cc_app_rules_explorer.css?t=' + Date.now())
        .then(res => res.text())
        .then(css => {
          const style = document.createElement('style');
          style.id = 'cc-rules-explorer-styles';
          style.textContent = css;
          document.head.appendChild(style);
          console.log('✅ Rules Explorer CSS applied!');
        })
        .catch(err => console.error('❌ App CSS load failed:', err));
    }

    if (!document.getElementById('cc-print-styles')) {
      fetch('https://raw.githubusercontent.com/steamcrow/coffin/main/ui/cc_print.css?t=' + Date.now())
        .then(res => res.text())
        .then(css => {
          const style = document.createElement('style');
          style.id = 'cc-print-styles';
          style.textContent = css;
          document.head.appendChild(style);
          console.log('✅ Print CSS applied!');
        })
        .catch(() => console.warn('⚠️ cc_print.css not found'));
    }

    // ---- HELPERS (robust injection + adapter) ----
    // The loader calls window.createRulesHelpers but rules_helpers.js exports
    // window.CC_RULES_HELPERS.createRulesHelpers — name mismatch means the
    // loader gets an empty helpers object and falls back to getById(rulesBase.rules[id])
    // which fails because rulesBase isn't keyed that way.
    // Fix: call createRulesHelpers ourselves with the rulesBase from ctx.

    let helpersRaw = ctx?.helpers || {};

    if (window.CC_RULES_HELPERS?.createRulesHelpers) {
      const rulesBase = ctx?.rulesBase || {};
      try {
        const freshHelpers = window.CC_RULES_HELPERS.createRulesHelpers(rulesBase);
        if (typeof freshHelpers?.getRuleSection === 'function') {
          helpersRaw = freshHelpers;
          console.log('✅ Helpers bootstrapped via CC_RULES_HELPERS.createRulesHelpers');
        }
      } catch (e) {
        console.warn('⚠️ createRulesHelpers failed:', e);
      }
    }

    // Normalise function names across loader versions
    const helpers = {
      ...helpersRaw,
      getRuleSection:
        (typeof helpersRaw.getRuleSection === 'function' && helpersRaw.getRuleSection) ||
        (typeof helpersRaw.getById        === 'function' && helpersRaw.getById)        ||
        (typeof helpersRaw.getSection     === 'function' && helpersRaw.getSection)     ||
        (typeof helpersRaw.getRule        === 'function' && helpersRaw.getRule)        ||
        (typeof helpersRaw.getRuleData    === 'function' && helpersRaw.getRuleData)    ||
        (typeof helpersRaw.fetchSection   === 'function' && helpersRaw.fetchSection)   ||
        null,
      getChildren:
        (typeof helpersRaw.getChildren    === 'function' && helpersRaw.getChildren)    ||
        (typeof helpersRaw.childrenOf     === 'function' && helpersRaw.childrenOf)     ||
        (typeof helpersRaw.getSubsections === 'function' && helpersRaw.getSubsections) ||
        null,
    };

    try {
      console.log("🧰 helpersRaw keys:", Object.keys(helpersRaw || {}));
      console.log("🧰 getRuleSection:", helpers.getRuleSection ? "OK" : "MISSING");
      console.log("🧰 getChildren:",    helpers.getChildren    ? "OK" : "MISSING");
    } catch (e) {}

    const RULES_BASE_URL = 'https://raw.githubusercontent.com/steamcrow/coffin/main/rules/';

    // Load index from GitHub if ctx didn't provide it
    let index = Array.isArray(ctx?.rulesBase?.index) ? ctx.rulesBase.index : [];
    if (index.length === 0) {
      try {
        const idxRes  = await fetch(RULES_BASE_URL + 'rules_base.json?t=' + Date.now());
        const idxData = await idxRes.json();
        index = Array.isArray(idxData) ? idxData
              : Array.isArray(idxData?.index) ? idxData.index
              : Array.isArray(idxData?.rules) ? idxData.rules
              : [];
        console.log('✅ Index loaded from GitHub:', index.length, 'entries');
      } catch (e) {
        console.error('❌ Could not load rules_base.json from GitHub:', e);
      }
    } else {
      console.log('✅ Index from ctx:', index.length, 'entries');
    }

    // Cache for directly-fetched rule files (so we don't re-fetch on every click)
    const directFileCache = {};

    // Fetch a rule's JSON file directly from GitHub using its index entry
    async function fetchRuleDirectly(id) {
      if (directFileCache[id]) return directFileCache[id];
      const meta = index.find(it => it.id === id);
      if (!meta) { console.warn('⚠️ No index entry for:', id); return null; }

      const filePaths = [
        meta.file                                   && (RULES_BASE_URL + 'src/' + meta.file.replace(/^src\//, '')),
        meta.file                                   && (RULES_BASE_URL + meta.file),
        meta.path && meta.path.includes('/')        && (RULES_BASE_URL + 'src/' + meta.path.split('.')[0] + '.json'),
      ].filter(Boolean);

      for (const url of filePaths) {
        try {
          console.log('📥 Trying direct fetch:', url);
          const res = await fetch(url + '?t=' + Date.now());
          if (!res.ok) continue;
          const data = await res.json();
          const result = { meta, content: data };
          directFileCache[id] = result;
          console.log('✅ Direct fetch success:', id, url);
          return result;
        } catch (e) {
          console.warn('⚠️ Direct fetch failed for:', url, e.message);
        }
      }
      console.error('❌ All direct fetch paths failed for:', id, filePaths);
      return null;
    }

    // ---- SAFETY CHECK ----
    if (typeof helpers.getRuleSection !== "function" || typeof helpers.getChildren !== "function") {
      const found   = Object.keys(helpersRaw || {}).join(", ");
      const globals = [
        ["window.CC_RULES_HELPERS", window.CC_RULES_HELPERS],
        ["window.rules_helpers",    window.rules_helpers],
        ["window.RULES_HELPERS",    window.RULES_HELPERS],
        ["window.CC_HELPERS",       window.CC_HELPERS],
      ]
        .filter(([, v]) => !!v)
        .map(([k, v]) => `${k} (${Object.keys((v.rules || v.api || v) || {}).length} keys)`)
        .join(" • ");

      root.innerHTML = `
        <div class="cc-app-shell h-100">
          <div class="container py-5 text-danger">
            <h4>Rules helpers not available (or missing required functions)</h4>
            <p><strong>Need:</strong> getRuleSection() and getChildren()</p>
            <p><strong>Found keys:</strong> ${found || "(none)"}</p>
            <p><strong>Globals seen:</strong> ${globals || "(none)"}</p>
            <hr/>
            <p class="mb-0">Your loader injected helpers, but the function names don't match what the app expects.</p>
          </div>
        </div>
      `;
      return;
    }

    // ---- FAVORITES SYSTEM ----
    const STORAGE_KEY = 'cc_rules_favorites';

    function getFavorites() {
      try {
        const stored = localStorage.getItem(STORAGE_KEY);
        return stored ? JSON.parse(stored) : [];
      } catch (e) { return []; }
    }

    function saveFavorites(favorites) {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(favorites));
      } catch (e) { console.error('Could not save favorites', e); }
    }

    function isFavorite(id) { return getFavorites().includes(id); }

    function toggleFavorite(id) {
      const favorites = getFavorites();
      const i = favorites.indexOf(id);
      if (i > -1) { favorites.splice(i, 1); } else { favorites.push(id); }
      saveFavorites(favorites);
    }

    // ---- FACTIONS DATA ----
    // NOTE: Crow Queen added here — was missing from original
    const FACTION_FILES = [
      { id: 'monster_rangers', title: 'Monster Rangers', emoji: '🐾', file: 'faction-monster-rangers-v5.json' },
      { id: 'liberty_corps',   title: 'Liberty Corps',   emoji: '⚙️', file: 'faction-liberty-corps-v2.json'  },
      { id: 'monsterology',    title: 'Monsterology',    emoji: '🔬', file: 'faction-monsterology-v2.json'   },
      { id: 'monsters',        title: 'Monsters',        emoji: '👾', file: 'faction-monsters-v2.json'       },
      { id: 'shine_riders',    title: 'Shine Riders',    emoji: '✨', file: 'faction-shine-riders-v2.json'   },
      { id: 'crow_queen',      title: 'Crow Queen',      emoji: '🐦', file: 'faction-crow-queen.json'        },
      { id: 'eaters_of_thyr',  title: 'Eaters of Thyr',  emoji: '👁️', file: 'faction-eaters-of-thyr-v1.json' },
    ];

    // ---- CAMPAIGN SYSTEM DATA ----
    const CAMPAIGN_FILE = {
      id:    'campaign_system',
      title: 'Campaign System',
      file:  'src/30_campaign_system.json',
    };

    let factionsData = {};
    let campaignData = null;

    // ---- GROUPED SIDEBAR NAVIGATION ----
    const NAV_GROUPS = [
      {
        id: 'core', label: '⚔️ Core Rules',
        match: (it) => ['core_mechanics', 'turn_structure'].includes(it.id),
      },
      {
        id: 'vaults', label: '📖 Vaults',
        match: (it) => ['visibility_vault', 'locomotion_vault', 'combat_vault', 'morale_vault'].includes(it.id),
      },
      {
        id: 'systems', label: '⚙️ Systems',
        match: (it) => ['unit_identities', 'ability_engine'].includes(it.id),
      },
      {
        id: 'abilities', label: '✨ Ability Dictionary',
        match: (it) => Boolean(it.id?.startsWith('ability_dict_')),
      },
      {
        id: 'factions', label: '🏴 Factions',
        match: (it) => Boolean(it.id?.startsWith('faction_')),
      },
      {
        id: 'campaign', label: '🗺️ Campaign',
        match: (it) => it.id === 'campaign_system',
      },
    ];

    // Core and Vaults open by default; others start collapsed.
    let openGroups = new Set(['core', 'vaults']);

    // ---- LOAD FACTIONS ----
    async function loadFactions() {
      const baseUrl = 'https://raw.githubusercontent.com/steamcrow/coffin/main/data/factions/';
      try {
        const promises = FACTION_FILES.map(async (f) => {
          const response = await fetch(baseUrl + f.file + '?t=' + Date.now());
          const data = await response.json();
          return { id: f.id, title: f.title, data };
        });
        const results = await Promise.all(promises);
        results.forEach(r => { factionsData[r.id] = { title: r.title, data: r.data }; });
        console.log('✅ Factions loaded:', Object.keys(factionsData));
        return true;
      } catch (e) {
        console.error('❌ Failed to load factions:', e);
        return false;
      }
    }

    // ---- LOAD CAMPAIGN ----
    async function loadCampaign() {
      const baseUrl = 'https://raw.githubusercontent.com/steamcrow/coffin/main/data/';
      try {
        const response = await fetch(baseUrl + CAMPAIGN_FILE.file + '?t=' + Date.now());
        const data = await response.json();
        campaignData = { title: CAMPAIGN_FILE.title, data };
        console.log('✅ Campaign system loaded');
        return true;
      } catch (e) {
        console.error('❌ Failed to load campaign system:', e);
        return false;
      }
    }

    // ---- RENDER FACTION ----
    function renderFaction(factionId) {
      const faction = factionsData[factionId];
      if (!faction) return '<div class="cc-muted">Faction not found</div>';

      const data = faction.data;
      let html = '';

      const { units, desc_short, faction: factionName, ...about } = data;
      html += renderDocument(about);

      if (data.units && Array.isArray(data.units)) {
        html += `<h3 class="cc-faction-units-header">Units</h3>`;

        data.units.forEach(unit => {
          html += `
            <div class="cc-ability-card cc-unit-card p-3 mb-4">

              <div class="d-flex justify-content-between align-items-baseline mb-1">
                <h4 class="fw-bold mb-0 cc-unit-name">${esc(unit.name)}</h4>
                <div class="cc-unit-cost-display">${unit.composition?.purchasable === false ? 'Summoned' : unit.cost + '₤'}</div>
              </div>

              <div class="cc-unit-type-label">${esc(unit.type || 'Unit')}</div>

              ${unit.lore ? `
                <div class="mb-3 cc-unit-lore">${esc(unit.lore)}</div>
              ` : ''}

              <div class="cc-stat-row mb-3">
                <div class="cc-stat-badge stat-q-border">
                  <div class="cc-stat-label stat-q">Q</div>
                  <div class="cc-stat-value">${unit.quality}</div>
                </div>
                <div class="cc-stat-badge stat-d-border">
                  <div class="cc-stat-label stat-d">D</div>
                  <div class="cc-stat-value">${unit.defense}</div>
                </div>
                <div class="cc-stat-badge stat-m-border">
                  <div class="cc-stat-label stat-m">M</div>
                  <div class="cc-stat-value">${unit.move}"</div>
                </div>
                ${unit.range ? `
                  <div class="cc-stat-badge stat-r-border">
                    <div class="cc-stat-label stat-r">R</div>
                    <div class="cc-stat-value">${unit.range}"</div>
                  </div>
                ` : ''}
              </div>

              ${(unit.weapon_profiles || []).map(w => `<div class="small">• <strong>${esc(w.name)}</strong> (${w.range ? w.range + '"' : 'melee'}) — ${esc((w.weapon_properties || []).join(', '))}</div>`).join('')}
              ${Object.values(unit.special_mechanics || {}).map(m => m.recipe
                ? `<div class="mb-2"><strong>Grand Communion:</strong> ${esc(m.recipe.join(' + '))}</div>`
                : m.trigger ? `<div class="mb-2"><strong>${esc(m.name)}:</strong> ${esc(m.trigger)} <em>${esc(m.effect)}</em></div>` : '').join('')}

              ${unit.weapon ? `
                <div class="mb-2">
                  <span class="fw-bold small cc-accent-label">Weapon:</span>
                  <span class="fw-semibold">${esc(unit.weapon)}</span>
                  ${unit.weapon_properties && unit.weapon_properties.length > 0
                    ? ` <span class="cc-weapon-props">(${unit.weapon_properties.map(p => esc(typeof p === 'string' ? p : p.name || '')).join(', ')})</span>`
                    : ''}
                </div>
              ` : ''}

              ${unit.abilities && unit.abilities.length > 0 ? `
                <div class="mb-3">
                  <div class="fw-bold small mb-1 cc-accent-label">Abilities:</div>
                  <div class="d-flex gap-1 flex-wrap">
                    ${unit.abilities.map(ability => {
                      let abilityName   = '';
                      let abilityEffect = '';
                      if (typeof ability === 'string') {
                        abilityName = ability;
                        try {
                          const rulesRoot = getRulesRoot();
                          if (rulesRoot && rulesRoot.ability_dictionary) {
                            for (const section in rulesRoot.ability_dictionary) {
                              if (rulesRoot.ability_dictionary[section]?.[abilityName]) {
                                const d = rulesRoot.ability_dictionary[section][abilityName];
                                abilityEffect = d.desc_short || d.desc_long || '';
                                break;
                              }
                            }
                          }
                        } catch (e) {}
                      } else if (ability && typeof ability === 'object') {
                        abilityName   = ability.name   || '';
                        abilityEffect = ability.effect || ability.desc_long || ability.desc_short || '';
                      }
                      if (abilityEffect) {
                        return `<div class="w-100"><strong>${esc(abilityName)}:</strong> ${esc(abilityEffect)}</div>`;
                      }
                      return `<span class="cc-badge">${esc(abilityName)}</span>`;
                    }).join(' ')}
                  </div>
                </div>
              ` : ''}

              ${unit.tactics ? `
                <div class="cc-unit-tactics">
                  <div class="fw-bold small mb-1 cc-accent-label">Tactics:</div>
                  <div class="cc-tactics-text">${esc(unit.tactics)}</div>
                </div>
              ` : ''}

              ${renderUnitExtras(unit)}

            </div>
          `;
        });
      }

      return html;
    }

    // Everything on a unit that the card above does not already show
    function renderUnitExtras(unit) {
      const SHOWN = ['name', 'faction', 'cost', 'type', 'lore', 'quality', 'defense', 'move', 'range',
                     'weapon', 'weapon_properties', 'abilities', 'tactics'];
      const rest = Object.fromEntries(Object.entries(unit).filter(([k]) => !SHOWN.includes(k)));
      const body = renderBody(rest, 1);
      return body ? `<details class="mt-2"><summary class="cc-accent-label">More about this unit</summary>${body}</details>` : '';
    }

    // ---- RENDER CAMPAIGN ----
    function renderCampaign() {
      if (!campaignData) return '<div class="cc-muted">Campaign system not loaded</div>';
      return renderDocument(campaignData.data);
    }

    // ---- EXCLUDED IDS ----
    const EXCLUDED_IDS = [
      'sections_philosophy',
      'philosophy',
      'philosophy_design',
      'philosophy_and_design',
      'quality_system',
      'the_roll',
      'defense_damage',
      'location_vault',
      'location_types',
      'scenario_vault',
      'objective_vault',
    ];

    // ---- APP SHELL ----
    root.innerHTML = `
      <div class="cc-app-shell cc-premium h-100">

        <div class="cc-app-header">
          <div>
            <h1 class="cc-app-title">Rules Explorer</h1>
            <div class="cc-app-subtitle">Interactive Coffin Canyon Rules Reference</div>
          </div>
          <div class="cc-header-actions">
            <button id="cc-focus-btn" class="btn btn-sm btn-outline-secondary" title="Focus mode — hides sidebars for reading">
              📖 Focus
            </button>
            <button id="cc-print-btn" class="btn btn-sm btn-outline-secondary" title="Print or save as PDF">
              🖨️ PDF
            </button>
          </div>
        </div>

        <div class="cc-rules-explorer">

          <!-- Sidebar (Grouped Table of Contents) -->
          <aside class="cc-rules-sidebar" id="cc-rules-sidebar">
            <div class="cc-panel h-100">
              <div class="cc-panel-head">
                <div class="cc-panel-title mb-3">Rules</div>

                <div class="btn-group btn-group-sm w-100 mb-3" role="group">
                  <button type="button" class="btn btn-outline-secondary active" data-filter="all">All</button>
                  <button type="button" class="btn btn-outline-secondary" data-filter="favorites">★ Starred</button>
                </div>

                <input
                  id="cc-rule-search"
                  class="form-control form-control-sm cc-input w-100"
                  placeholder="Search rules..."
                />
              </div>
              <div id="cc-rule-list" class="cc-list"></div>
            </div>
          </aside>

          <!-- Main content area -->
          <main class="cc-rules-main">
            <div class="cc-panel h-100">
              <div class="cc-panel-head d-flex justify-content-between align-items-center">
                <div class="cc-panel-title">Rule Text</div>
                <div class="cc-rules-actions">
                  <button id="cc-favorite-btn" class="btn btn-sm btn-link d-none" title="Star this rule">
                    <span class="cc-star">☆</span>
                  </button>
                </div>
              </div>

              <div id="cc-rule-detail" class="cc-body cc-rule-reader">
                <div class="mb-4">
                  <h2 class="cc-rule-title cc-intro-title">COFFIN CANYON</h2>

                  <div class="cc-intro-callout">
                    <h3>What This Game Is</h3>
                    <p class="cc-intro-text">
                      Coffin Canyon is a skirmish game about bad ground, bad choices, and things that do not stay dead.
                      It is set in a poisoned canyon where industry, monsters, and desperate people collide.
                      Victory comes from pressure, positioning, and knowing when to run — not from perfect plans.
                    </p>
                    <p class="cc-intro-tagline mb-0">This is a game of escalation.</p>
                  </div>

                  <div class="cc-intro-block">
                    <h3>Player Agency Over Optimization</h3>
                    <p>Coffin Canyon rewards:</p>
                    <ul>
                      <li>Positioning</li>
                      <li>Timing</li>
                      <li>Risk assessment</li>
                      <li>Knowing when to retreat</li>
                    </ul>
                    <p>It does not reward:</p>
                    <ul>
                      <li>Perfect list building</li>
                      <li>Static gunlines</li>
                      <li>Passive play</li>
                    </ul>
                    <p class="cc-intro-tagline">If you stand still too long, the Canyon will notice.</p>
                  </div>

                  <div class="cc-intro-block">
                    <h3>The Role of the Game Warden (Optional)</h3>
                    <p>Coffin Canyon does not require a Game Warden. Some games will include one. Some will not.</p>
                    <p>When present, the Game Warden's role is:</p>
                    <ul>
                      <li>Escalation</li>
                      <li>Consequence</li>
                      <li>Rules judgements</li>
                      <li>Atmosphere</li>
                      <li>Running NPC units</li>
                    </ul>
                    <p>They do not override rules. They do not "balance" the game.</p>
                    <p class="fst-italic">They reveal what the Canyon has been waiting to do.</p>
                  </div>

                  <div class="cc-intro-block">
                    <h3>What the Rules Assume</h3>
                    <p>The rules assume:</p>
                    <ul>
                      <li>Players agree on terrain intent during setup</li>
                      <li>Scenarios define objectives and pressure</li>
                      <li>Ambiguity is resolved quickly and fairly</li>
                    </ul>
                    <p>If a situation is unclear:</p>
                    <ul>
                      <li>Follow the scenario</li>
                      <li>Then follow the terrain</li>
                      <li>Then roll a die and move on</li>
                    </ul>
                    <p class="fst-italic">Momentum matters more than precision.</p>
                  </div>

                  <div class="cc-intro-callout">
                    <h3>One Final Truth</h3>
                    <p class="cc-intro-text">
                      Coffin Canyon is not about winning clean. It is about getting out alive, stealing everything not nailed down,
                      or hunting for monster mort.
                    </p>
                    <p class="cc-intro-text fst-italic">(Depending on your Faction, of course.)</p>
                  </div>

                  <h3 class="cc-faction-units-header">How to Use This Tool</h3>
                  <p><strong>Navigate:</strong> Click any rule in the sidebar to view it in the center panel.</p>
                  <p><strong>Star Favorites:</strong> Click the ☆ icon to save rules, subsections, or abilities you reference often. Find them all in the "★ Starred" filter.</p>
                  <p><strong>Search:</strong> Use the search box to quickly find any rule by name or keyword.</p>
                  <p class="mb-4"><strong>Print:</strong> Click the Print button in the header to generate a clean, formatted rulebook.</p>
                  <p class="cc-intro-text"><strong>Ready to start?</strong> Click "Core Mechanics" in the sidebar to begin!</p>
                </div>
              </div>

              <div id="cc-rule-nav" class="cc-rule-nav d-none">
                <button id="cc-prev-btn" class="btn btn-outline-secondary">‹ Previous</button>
                <button id="cc-next-btn" class="btn btn-outline-secondary">Next ›</button>
              </div>
            </div>
          </main>

          <!-- Context sidebar -->
          <aside class="cc-rules-context" id="cc-rules-context">
            <div class="cc-panel h-100">
              <div class="cc-panel-head">
                <div class="cc-panel-title">Subsections</div>
              </div>
              <div id="cc-rule-context" class="cc-body">
                <div class="cc-muted">Nothing selected.</div>
              </div>
            </div>
          </aside>

        </div>
      </div>
    `;

    // ---- DOM HOOKS ----
    const sidebarEl      = root.querySelector("#cc-rules-sidebar");
    const listEl         = root.querySelector("#cc-rule-list");
    const detailEl       = root.querySelector("#cc-rule-detail");
    const ctxEl          = root.querySelector("#cc-rule-context");
    const contextPanelEl = root.querySelector("#cc-rules-context");
    const searchEl       = root.querySelector("#cc-rule-search");
    const navEl          = root.querySelector("#cc-rule-nav");
    const prevBtnEl      = root.querySelector("#cc-prev-btn");
    const nextBtnEl      = root.querySelector("#cc-next-btn");
    const favoriteBtn    = root.querySelector("#cc-favorite-btn");
    const printBtn       = root.querySelector("#cc-print-btn");
    const focusBtn       = root.querySelector("#cc-focus-btn");
    const explorerEl     = root.querySelector(".cc-rules-explorer");

    let selectedId    = null;
    let currentFilter = 'all';
    let filteredIndex = [];

    // ---- SMALL UTILS ----
    const esc = (s) =>
      String(s ?? "")
        .replace(/&/g,  "&amp;")
        .replace(/</g,  "&lt;")
        .replace(/>/g,  "&gt;")
        .replace(/"/g,  "&quot;")
        .replace(/'/g,  "&#39;");

    const titleize = (k) => {
      const str = String(k || "");

      if (str.match(/^[A-H]$/)) {
        const letterMap = {
          A: 'Deployment Timing',  B: 'Movement Positioning',
          C: 'Offense Damage',     D: 'Defense Survival',
          E: 'Morale Fear',        F: 'Terrain Environment',
          G: 'Thyr Ritual',        H: 'Interaction Support',
          I: 'Monster Interactions',
        };
        return letterMap[str] ? `Abilities: ${letterMap[str]}` : `Abilities: ${str}`;
      }

      if (str.match(/^[A-I]_/)) {
        const topic = str.substring(2).replace(/_/g, " ").replace(/\b\w/g, m => m.toUpperCase());
        return `Abilities: ${topic}`;
      }

      if (str.includes('_abilities') || str.includes('_ability')) {
        return str.replace(/_abilities?/, '').replace(/_/g, " ").replace(/\b\w/g, m => m.toUpperCase()) + ' Abilities';
      }

      if (str.includes('_dictionary')) {
        return str.replace(/_dictionary/, '').replace(/_/g, " ").replace(/\b\w/g, m => m.toUpperCase()) + ' Dictionary';
      }

      return str.replace(/_/g, " ").replace(/\b\w/g, m => m.toUpperCase());
    };

    function getRulesRoot() {
      return (
        ctx?.rulesBase?.data  ||
        ctx?.rulesBase?.root  ||
        ctx?.rulesBase?.rules ||
        ctx?.rulesBase?.json  ||
        ctx?.rulesBase        ||
        ctx?.rules            ||
        {}
      );
    }

    function resolvePath(obj, path) {
      if (!obj || !path) return undefined;
      const parts = String(path).split(".");
      let cur = obj;
      for (const p of parts) {
        if (cur && typeof cur === "object" && p in cur) cur = cur[p];
        else return undefined;
      }
      return cur;
    }

    function candidatePaths(metaPath) {
      const p   = String(metaPath || "");
      const out = [p];
      out.push(p.replace(".quality_definition",    ".sections.quality"));
      out.push(p.replace(".the_roll",               ".sections.the_roll"));
      out.push(p.replace(".defense_and_damage",     ".sections.defense_and_damage"));
      out.push(p.replace(".six_based_effects",      ".sections.six_based_effects"));
      out.push(p.replace(".critical_failure",       ".sections.critical_failure"));
      out.push(p.replace(".quality_tracking",       ".sections.quality_tracking"));
      out.push(p.replace("rules_master.philosophy", "rules_master.sections.philosophy"));
      return Array.from(new Set(out)).filter(Boolean);
    }

    function pickBestResolvedContent(meta, sectionContent) {
      if (sectionContent !== undefined && sectionContent !== null) return sectionContent;
      const rootObj = getRulesRoot();
      for (const path of candidatePaths(meta?.path)) {
        const val = resolvePath(rootObj, path);
        if (val !== undefined) return val;
      }
      return sectionContent;
    }

    // ---- FILTER SYSTEM ----
    root.querySelectorAll('[data-filter]').forEach(btn => {
      btn.addEventListener('click', () => {
        root.querySelectorAll('[data-filter]').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        currentFilter = btn.dataset.filter;
        renderList(searchEl.value);
      });
    });

    // ---- RENDER A SINGLE SIDEBAR ITEM ----
    function renderListItem(it) {
      const active  = it.id === selectedId ? "active" : "";
      const starred = isFavorite(it.id);
      return `
        <button class="cc-list-item ${active}" data-id="${esc(it.id)}">
          <div class="d-flex justify-content-between align-items-center w-100">
            <div class="flex-grow-1">
              <div class="cc-list-title">${esc(it.title || it.id)}</div>
              <div class="cc-list-sub">${esc(it.type || "rule")}</div>
              ${it.snippet ? `<div class="cc-list-snippet">${esc(it.snippet)}</div>` : ''}
            </div>
            <span class="cc-star-btn" data-star-id="${esc(it.id)}" title="Star/Unstar">
              ${starred ? '★' : '☆'}
            </span>
          </div>
        </button>
      `;
    }

    // ---- FULL-TEXT SEARCH ----
    // Reads the words inside every section, not just the section titles.
    const searchText = new Map();
    let searchStarted = false;
    let searchReady   = false;
    let dataLoaded    = Promise.resolve();

    function collectText(node, out = []) {
      if (Array.isArray(node)) node.forEach(v => collectText(v, out));
      else if (node && typeof node === 'object') {
        if (node.title) out.push(node.title);
        if (node.name)  out.push(node.name);
        visibleEntries(node).forEach(([k, v]) => {
          if (v && typeof v === 'object' && !Array.isArray(v) && !PASS_KEYS.has(k)) out.push(titleize(k));
          collectText(v, out);
        });
      } else if (typeof node === 'string' || typeof node === 'number') out.push(String(node));
      return out;
    }

    async function buildSearchIndex() {
      await dataLoaded;
      await Promise.all(index.filter(it => !EXCLUDED_IDS.includes(it.id) && !it.parent).map(async (it) => {
        try {
          let content;
          if (it.id.startsWith('faction_'))  content = factionsData[it.id.slice(8)]?.data;
          else if (it.id === 'campaign_system') content = campaignData?.data;
          else content = (await helpers.getRuleSection(it.id))?.content;
          searchText.set(it.id, collectText(content).join(' · '));
        } catch (e) { console.warn('Search: could not read', it.id, e); }
      }));
      searchReady = true;
      renderList(searchEl.value);
    }

    const searchWords = (q) => q.toLowerCase().split(/\s+/).filter(Boolean);

    function searchItems(items, query) {
      const words = searchWords(query);
      return items
        .map(it => {
          const title = String(it.title || it.id).toLowerCase();
          const body  = searchText.get(it.id) || '';
          const all   = title + ' ' + body.toLowerCase();
          if (!words.every(w => all.includes(w))) return null;
          const at = body.toLowerCase().indexOf(words[0]);
          const snippet = at < 0 ? '' : (at > 30 ? '…' : '') + body.slice(Math.max(0, at - 30), at + 60) + '…';
          return { ...it, snippet, inTitle: words.every(w => title.includes(w)) };
        })
        .filter(Boolean)
        .sort((a, b) => Number(b.inTitle) - Number(a.inTitle));
    }

    // Colour the searched words in the open section and jump to the first one
    function highlightSearch() {
      const words = searchWords(searchEl.value);
      const area  = detailEl.querySelector('.cc-rule-content');
      if (!words.length || !area) return;
      const pattern = new RegExp('(' + words.map(w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')', 'gi');
      const walker = document.createTreeWalker(area, NodeFilter.SHOW_TEXT);
      const nodes  = [];
      while (walker.nextNode()) nodes.push(walker.currentNode);
      nodes.forEach(node => {
        const parts = node.nodeValue.split(pattern);
        if (parts.length < 2) return;
        const frag = document.createDocumentFragment();
        parts.forEach((part, i) => {
          if (i % 2) {
            const mark = document.createElement('mark');
            mark.textContent = part;
            frag.appendChild(mark);
          } else if (part) frag.appendChild(document.createTextNode(part));
        });
        node.replaceWith(frag);
      });
      const first = area.querySelector('mark');
      if (!first) return;
      area.querySelectorAll('details').forEach(d => { if (d.querySelector('mark')) d.open = true; });
      first.scrollIntoView({ block: 'center' });
    }

    // ---- LIST RENDER ----
    // Renders grouped navigation by default.
    // Falls back to a flat list during search or when Starred filter is active.
    function renderList(filter = "") {
      const f    = filter.trim().toLowerCase();
      const favs = getFavorites();

      let allItems = index.filter(it => !EXCLUDED_IDS.includes(it.id));

      if (currentFilter === 'favorites') {
        const indexFavorites = allItems.filter(it => favs.includes(it.id));
        const abilityFavorites = favs
          .filter(fav => fav.startsWith('ability-'))
          .map(fav => ({
            id:    fav,
            title: titleize(fav.replace('ability-', '').replace(/-/g, ' ')),
            type:  'ability',
          }));
        allItems = [...indexFavorites, ...abilityFavorites];
      }

      allItems = allItems.filter(it => {
        if (currentFilter === 'favorites') return true;
        const children = helpers.getChildren(it.id);
        if (children && children.length > 0) return true;
        return true;
      });

      if (f) {
        if (!searchStarted) { searchStarted = true; buildSearchIndex(); }
        if (!searchReady) {
          listEl.innerHTML = `<div class="cc-muted p-2">Searching…</div>`;
          return;
        }
        // child entries repeat their parent's text, so search parents only
        allItems = searchItems(allItems.filter(it => !it.parent), f);
      }

      filteredIndex = allItems;

      if (!allItems.length) {
        listEl.innerHTML = `<div class="cc-muted p-2">No matches.</div>`;
        return;
      }

      // ---- FLAT LIST: search mode or favorites mode ----
      if (f || currentFilter === 'favorites') {
        listEl.innerHTML = allItems.map(it => renderListItem(it)).join('');
        return;
      }

      // ---- GROUPED LIST: default view ----
      let html    = '';
      const claimed = new Set();

      NAV_GROUPS.forEach(group => {
        const groupItems = allItems.filter(it => group.match(it));
        if (!groupItems.length) return;
        groupItems.forEach(it => claimed.add(it.id));

        const isOpen = openGroups.has(group.id);
        html += `
          <div class="cc-nav-group">
            <button class="cc-nav-group-btn" data-toggle-group="${esc(group.id)}">
              <span>${esc(group.label)}</span>
              <span class="cc-nav-group-chevron">${isOpen ? '▲' : '▼'}</span>
            </button>
            <div class="cc-nav-group-items" style="display: ${isOpen ? 'block' : 'none'};">
              ${groupItems.map(it => renderListItem(it)).join('')}
            </div>
          </div>
        `;
      });

      // Anything not matched by a group falls through as ungrouped (future-proofing)
      const ungrouped = allItems.filter(it => !claimed.has(it.id));
      if (ungrouped.length) {
        html += ungrouped.map(it => renderListItem(it)).join('');
      }

      listEl.innerHTML = html || `<div class="cc-muted p-2">No results.</div>`;
    }

    // ============================================
    // ONE RENDERER FOR EVERY RULES FILE
    // It walks the whole JSON and shows every piece of text.
    // New fields show up on their own - no field lists to update.
    // ============================================

    // Behind-the-scenes keys that players never need to read.
    const HIDDEN_KEYS = new Set([
      'id', 'Id', 'ID', 'type_id', 'file', 'version', 'scale',
      'group', 'word', 'level', 'category', 'references', 'ability_dictionary_refs',
    ]);
    const DOC_TYPES  = new Set(['rules_section', 'ability_dictionary', 'faction', 'vault', 'system']);
    const TEXT_KEYS  = new Set(['desc_long', 'long', 'desc_short', 'short', 'text', 'description']);
    const PASS_KEYS  = new Set(['sections', 'abilities', 'properties']); // wrappers: no heading of their own

    const isCode = (v) => typeof v === 'string' && /^R-[A-Z0-9-]+$/i.test(v.trim());

    function visibleEntries(obj) {
      const hasLong = Boolean(obj.desc_long || obj.long);
      return Object.entries(obj).filter(([k, v]) => {
        if (k.startsWith('_') || HIDDEN_KEYS.has(k))    return false;
        if (k === 'title' || k === 'name')              return false; // used as the heading
        if (k === 'type' && DOC_TYPES.has(v))           return false;
        if (hasLong && (k === 'desc_short' || k === 'short')) return false;
        if (v === null || v === undefined || v === '' || isCode(v)) return false;
        return true;
      });
    }

    function headingFor(obj, key) {
      const own = obj.title || obj.name;
      const base = (typeof own === 'string' && !isCode(own)) ? own : (key ? titleize(key) : '');
      return obj.roll !== undefined ? `${obj.roll} — ${base}` : base;
    }

    function labelled(label, body) {
      return `<div class="mt-2"><div class="cc-field-label">${esc(titleize(label))}</div>${body}</div>`;
    }

    function renderValue(key, value, depth) {
      if (Array.isArray(value)) {
        if (!value.length) return '';
        if (value.every(v => typeof v !== 'object')) {
          return labelled(key, `<ul class="mb-0">${value.map(v => `<li>${esc(v)}</li>`).join('')}</ul>`);
        }
        const cards = value.map(v => (v && typeof v === 'object')
          ? renderEntry('', v, depth + 1)
          : `<p class="mb-1">${esc(v)}</p>`).join('');
        return key === 'results' ? cards : labelled(key, cards);
      }
      if (value && typeof value === 'object') {
        if (PASS_KEYS.has(key)) {
          return Object.entries(value)
            .filter(([k, v]) => !k.startsWith('_') && k !== 'title' && !isCode(v))
            .map(([k, v]) => (v && typeof v === 'object' && !Array.isArray(v))
              ? renderEntry(k, v, depth)
              : renderValue(k, v, depth)).join('');
        }
        return renderEntry(key, value, depth + 1);
      }
      const text = typeof value === 'boolean' ? (value ? 'Yes' : 'No') : value;
      if (TEXT_KEYS.has(key)) return `<p class="mb-2">${esc(text)}</p>`;
      return `<div class="mt-1"><strong>${esc(titleize(key))}:</strong> ${esc(text)}</div>`;
    }

    function renderBody(obj, depth) {
      // main description first, then everything else in file order
      return visibleEntries(obj)
        .sort(([a], [b]) => Number(TEXT_KEYS.has(b)) - Number(TEXT_KEYS.has(a)))
        .map(([k, v]) => renderValue(k, v, depth))
        .join('');
    }

    // depth 1 = a card; deeper = a labelled block inside that card
    function renderEntry(key, obj, depth) {
      const heading = headingFor(obj, key);
      const body    = renderBody(obj, depth);
      if (!body && !heading) return '';
      const head = heading ? `<div class="fw-bold mb-1">${esc(heading)}</div>` : '';
      return depth <= 1
        ? `<div class="cc-ability-card p-3 mb-2">${head}${body}</div>`
        : `<div class="mt-2 ps-2">${head}${body}</div>`;
    }

    // A whole document: intro text at the top, then one card per section
    function renderDocument(doc) {
      return visibleEntries(doc)
        .sort(([a], [b]) => Number(TEXT_KEYS.has(b)) - Number(TEXT_KEYS.has(a)))
        .map(([k, v]) => renderValue(k, v, 0))
        .join('');
    }

    function renderAbilityDictionary(dict) {
      const currentSectionId = selectedId;

      return Object.entries(dict || {})
        .filter(([key, value]) => {
          if (['id', '_id', 'ID', 'Id'].includes(key)) return false;
          if (typeof value === 'string' && value.match(/^R-[A-Z0-9-]+$/i)) return false;
          const standaloneFields = ['name', 'Name', 'effect', 'Effect', 'restriction', 'Restriction'];
          if (standaloneFields.includes(key) && typeof value === 'string') return false;
          return true;
        })
        .map(([key, ability]) => {
          const abilityId = `ability-${key}`;
          const starred   = isFavorite(abilityId);

          if (currentSectionId) {
            try {
              const abilityMap = JSON.parse(localStorage.getItem('cc_ability_sections') || '{}');
              abilityMap[abilityId] = currentSectionId;
              localStorage.setItem('cc_ability_sections', JSON.stringify(abilityMap));
            } catch (e) {
              console.warn('Could not store ability section mapping', e);
            }
          }

          if (typeof ability === 'string') {
            return `
              <div class="cc-ability-card p-3 mb-2">
                <div class="d-flex justify-content-between align-items-baseline mb-1">
                  <div class="fw-bold flex-grow-1">${esc(titleize(key))}</div>
                  <button class="btn btn-link p-0 cc-ability-star" data-star-id="${esc(abilityId)}" title="Star this ability">
                    <span class="cc-star">${starred ? '★' : '☆'}</span>
                  </button>
                </div>
                <div>${esc(ability)}</div>
              </div>
            `;
          }

          const a = ability || {};
          return `
            <div class="cc-ability-card p-3 mb-2">
              <div class="d-flex justify-content-between align-items-baseline mb-1">
                <div class="fw-bold flex-grow-1">${esc(a.name || titleize(key))}</div>
                <div class="d-flex align-items-center gap-2">
                  ${a.timing ? `<div class="cc-muted small text-uppercase">${esc(a.timing)}</div>` : ''}
                  <button class="btn btn-link p-0 cc-ability-star" data-star-id="${esc(abilityId)}" title="Star this ability">
                    <span class="cc-star">${starred ? '★' : '☆'}</span>
                  </button>
                </div>
              </div>
              ${renderBody(Object.fromEntries(Object.entries(a).filter(([k]) => k !== 'timing')), 1)}
            </div>
          `;
        })
        .join('');
    }


    function renderContentSmart(meta, content) {
      if (content === undefined || content === null) {
        return `<div class="cc-muted">No content available.</div>`;
      }
      if (typeof content !== 'object') return `<p>${esc(String(content))}</p>`;

      // Ability dictionaries get starrable cards, plus any intro notes
      if (content.abilities && typeof content.abilities === 'object') {
        const { abilities, ...rest } = content;
        return renderDocument(rest) + renderAbilityDictionary(abilities);
      }

      return renderDocument(content) || `<div class="cc-muted">No content available.</div>`;
    }

    // ---- BREADCRUMB ----
    function renderBreadcrumb(meta) {
      if (!meta) return '';

      const parts = [];
      let current = meta;
      while (current) {
        parts.unshift(current);
        current = current.parent ? index.find(it => it.id === current.parent) : null;
      }

      if (parts.length <= 1) return '';

      return parts.map((p, i) => {
        const isLast = i === parts.length - 1;
        if (isLast) {
          return `<span class="cc-breadcrumb-current">${esc(p.title || p.id)}</span>`;
        } else {
          return `<button class="cc-breadcrumb-link" data-id="${esc(p.id)}">${esc(p.title || p.id)}</button>`;
        }
      }).join(' › ');
    }

    // ---- SELECT RULE ----
    async function selectRule(id) {

      // ---- CAMPAIGN ----
      if (id === 'campaign_system') {
        selectedId = id;
        renderList(searchEl.value);

        favoriteBtn.classList.remove('d-none');
        favoriteBtn.querySelector('.cc-star').textContent = isFavorite(id) ? '★' : '☆';

        detailEl.innerHTML = `
          <article class="cc-rule-article">
            <h2 class="cc-rule-title">${esc(CAMPAIGN_FILE.title)}</h2>
            <div class="cc-rule-content">${renderCampaign()}</div>
          </article>
        `;
        contextPanelEl.style.display = 'none';
        navEl.classList.remove('d-none');
        updateNavigation();
        return;
      }

      // ---- FACTION ----
      if (id.startsWith('faction_')) {
        const factionId = id.replace('faction_', '');

        if (!factionsData[factionId]) {
          detailEl.innerHTML = `<div class="cc-status-message cc-muted">Loading faction data…</div>`;
          await loadFactions();
        }

        const faction = factionsData[factionId];

        if (faction) {
          selectedId = id;
          renderList(searchEl.value);

          favoriteBtn.classList.remove('d-none');
          favoriteBtn.querySelector('.cc-star').textContent = isFavorite(id) ? '★' : '☆';

          detailEl.innerHTML = `
            <article class="cc-rule-article">
              <h2 class="cc-rule-title">${esc(faction.title)}</h2>
              <div class="cc-rule-content">${renderFaction(factionId)}</div>
            </article>
          `;
          contextPanelEl.style.display = 'none';
          navEl.classList.remove('d-none');

          const ci = filteredIndex.findIndex(it => it.id === selectedId);
          prevBtnEl.disabled = ci <= 0;
          nextBtnEl.disabled = ci >= filteredIndex.length - 1;
          if (ci > 0)                        prevBtnEl.onclick = () => selectRule(filteredIndex[ci - 1].id);
          if (ci < filteredIndex.length - 1) nextBtnEl.onclick = () => selectRule(filteredIndex[ci + 1].id);

          return;
        } else {
          detailEl.innerHTML = `<div class="cc-status-message cc-muted">⚠️ Could not load faction: ${esc(factionId)}</div>`;
          return;
        }
      }

      // ---- SUBSECTION SCROLL (if already on parent) ----
      if (selectedId) {
        const children         = helpers.getChildren(selectedId);
        const isChildOfCurrent = children.some(c => c.id === id);

        if (isChildOfCurrent) {
          const targetSection = detailEl.querySelector(`#section-${id}`);
          if (targetSection) {
            targetSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
            targetSection.style.color = 'var(--cc-primary)';
            setTimeout(() => { targetSection.style.color = ''; }, 2000);
            return;
          }
        }
      }

      // ---- NORMAL RULE ----
      selectedId = id;
      detailEl.innerHTML = `<div class="cc-status-message cc-muted">Loading…</div>`;
      ctxEl.innerHTML    = `<div class="cc-muted">Loading…</div>`;

      const raw = await helpers.getRuleSection(id);
      console.log('📦 getRuleSection raw result for', id, '→', raw);

      let section = null;
      if (raw && raw.meta) {
        section = raw;
      } else if (raw && (raw.id || raw.title || raw.path)) {
        section = { meta: raw, content: raw.content || raw.data || null };
      } else if (raw && typeof raw === 'object') {
        const metaFromIndex = index.find(it => it.id === id);
        section = { meta: metaFromIndex || { id, title: id }, content: raw };
        console.warn('⚠️ Unexpected getRuleSection shape — salvaged:', section);
      }

      // ---- DIRECT FETCH FALLBACK ----
      if (!section || !section.meta) {
        console.warn('⚠️ getRuleSection gave nothing — trying direct GitHub fetch for:', id);
        section = await fetchRuleDirectly(id);
      }

      if (!section || !section.meta) {
        console.error('❌ Could not load rule:', id, '— raw:', raw);
        detailEl.innerHTML = `
          <div class="cc-error-state">
            <p class="cc-error-title">Could not load: ${esc(id)}</p>
            <p class="cc-error-detail">
              Check the browser console (F12) for details.<br>
              <code>getRuleSection</code> returned: <code>${esc(JSON.stringify(raw)?.slice(0, 200) ?? 'null')}</code>
            </p>
          </div>`;
        ctxEl.innerHTML    = `<div class="cc-muted">—</div>`;
        navEl.classList.add('d-none');
        favoriteBtn.classList.add('d-none');
        return;
      }

      const meta     = section.meta;
      const children = helpers.getChildren(id);

      const resolvedContent = pickBestResolvedContent(meta, section.content);

      const hasRealContent = resolvedContent && (
        typeof resolvedContent === 'string' ||
        (typeof resolvedContent === 'object' && Object.keys(resolvedContent).some(k =>
          !k.startsWith('_') && k !== 'id' && k !== 'title' && resolvedContent[k]
        ))
      );

      if (!hasRealContent) {
        detailEl.innerHTML = `<div class="cc-muted">This section has no content yet.</div>`;
        navEl.classList.add('d-none');
        favoriteBtn.classList.add('d-none');
        contextPanelEl.style.display = 'none';
        renderList(searchEl.value);
        return;
      }

      let displayTitle = meta.title || "";
      if (meta.type === 'abilities' || meta.id.includes('ability_dict')) {
        // Prefer the title from the JSON file itself over the index title
        if (resolvedContent && typeof resolvedContent === 'object') {
          const contentTitle = resolvedContent.title ||
            (resolvedContent.abilities && resolvedContent.abilities.title) ||
            (resolvedContent.meta && resolvedContent.meta.title);
          if (contentTitle && typeof contentTitle === 'string') {
            displayTitle = contentTitle;
          }
        }
      }

      const formattedContent = renderContentSmart(meta, resolvedContent);
      const breadcrumb       = renderBreadcrumb(meta);

      // ---- FAVORITE BUTTON ----
      favoriteBtn.classList.remove('d-none');
      favoriteBtn.querySelector('.cc-star').textContent = isFavorite(id) ? '★' : '☆';

      // ---- MAIN CONTENT ----
      detailEl.innerHTML = `
        <article class="cc-rule-article">
          ${breadcrumb ? `<div class="cc-breadcrumb">${breadcrumb}</div>` : ''}
          <h2 class="cc-rule-title">${esc(displayTitle)}</h2>
          <div class="cc-rule-content">${formattedContent}</div>
        </article>
      `;

      // Anchor IDs for subsection scroll
      if (children.length > 0) {
        children.forEach(child => {
          const el = detailEl.querySelector('h2, h3, h4, h5, h6');
          if (el && el.textContent.trim() === child.title) {
            el.id = `section-${child.id}`;
          }
        });
      }

      // ---- CONTEXT PANEL ----
      let contextHtml = '';

      let designIntentText = null;
      if (resolvedContent && typeof resolvedContent === 'object') {
        if      (resolvedContent.design_intent)                          designIntentText = resolvedContent.design_intent;
        else if (resolvedContent.meta?.design_intent)                    designIntentText = resolvedContent.meta.design_intent;
        else if (resolvedContent.designer_notes)                         designIntentText = resolvedContent.designer_notes;
        else if (resolvedContent.description?.design_intent)             designIntentText = resolvedContent.description.design_intent;
      }

      if (designIntentText) {
        if (typeof designIntentText === 'object') {
          designIntentText = designIntentText.text        ||
                             designIntentText.desc_long ||
                             designIntentText.note        ||
                             designIntentText.content     ||
                             JSON.stringify(designIntentText, null, 2);
        }
        contextHtml += `
          <div class="cc-callout mb-3">
            <div class="cc-context-label">Designer Notes</div>
            <div class="small">${esc(String(designIntentText))}</div>
          </div>
        `;
      }

      if (children.length > 0) {
        contextHtml += `
          <div class="cc-context-label">Subsections</div>
          <ul class="list-unstyled">
            ${children.map(c => `
              <li class="mb-2 d-flex justify-content-between align-items-center">
                <button class="btn btn-link p-0 text-start flex-grow-1" data-id="${esc(c.id)}">
                  ${esc(c.title)}
                </button>
                <button class="btn btn-link p-0 cc-context-star" data-star-id="${esc(c.id)}" title="Star this rule">
                  <span class="cc-star">${isFavorite(c.id) ? '★' : '☆'}</span>
                </button>
              </li>`).join('')}
          </ul>
        `;
      }

      if (contextHtml) {
        contextPanelEl.style.display = 'block';
        ctxEl.innerHTML = contextHtml;
      } else {
        contextPanelEl.style.display = 'none';
      }

      updateNavigation();
      renderList(searchEl.value);
    }

    // ---- NAVIGATION ----
    function updateNavigation() {
      const ci = filteredIndex.findIndex(it => it.id === selectedId);
      if (ci === -1) { navEl.classList.add('d-none'); return; }

      navEl.classList.remove('d-none');
      prevBtnEl.disabled = ci === 0;
      nextBtnEl.disabled = ci === filteredIndex.length - 1;
      if (ci > 0)                        prevBtnEl.onclick = () => selectRule(filteredIndex[ci - 1].id);
      if (ci < filteredIndex.length - 1) nextBtnEl.onclick = () => selectRule(filteredIndex[ci + 1].id);
    }

    // ---- FOCUS MODE ----
    focusBtn.addEventListener('click', () => {
      const isActive = explorerEl.classList.toggle('focus-mode');
      focusBtn.textContent = isActive ? '⬅️ Panels' : '📖 Focus';
      focusBtn.title = isActive ? 'Show sidebars' : 'Focus mode — hides sidebars for reading';
    });

    // ---- PRINT / PDF ----
    printBtn.addEventListener('click', async () => {
      const origLabel = printBtn.innerHTML;
      printBtn.disabled = true;
      printBtn.innerHTML = '⏳ Building…';

      try {
        // Print order: Quickstart first, then core, vaults, systems, abilities, factions
        const PRINT_ORDER = [
          'quickstart',
          'core_mechanics', 'turn_structure',
          'visibility_vault', 'locomotion_vault', 'combat_vault', 'morale_vault', 'terrain_vault',
          'unit_identities', 'ability_engine',
          ...index.filter(it => it.id?.startsWith('ability_dict_')).sort((a,b) => a.id.localeCompare(b.id)).map(it => it.id),
          ...index.filter(it => it.id?.startsWith('faction_')).map(it => it.id),
          'campaign_system',
        ].filter(id => id && (index.find(it => it.id === id) ||
          id.startsWith('faction_') || id.startsWith('ability_dict_') || id === 'quickstart'));

        // anything in the menu that the list above forgot goes at the end
        index.forEach(it => {
          if (!it.parent && !EXCLUDED_IDS.includes(it.id) && !PRINT_ORDER.includes(it.id)) PRINT_ORDER.push(it.id);
        });

        const sections = [];
        let done = 0;

        for (const id of PRINT_ORDER) {
          printBtn.innerHTML = '⏳ ' + Math.round((done / PRINT_ORDER.length) * 100) + '%';
          try {
            const meta  = index.find(it => it.id === id) || { id, title: id };
            const title = meta.title || id;
            let body;
            if (id.startsWith('faction_'))     body = renderFaction(id.slice(8));
            else if (id === 'campaign_system') body = renderCampaign();
            else {
              const raw = await helpers.getRuleSection(id);
              body = raw?.content ? renderContentSmart(meta, raw.content) : '';
            }
            if (body) {
              sections.push(
                '<section class="cc-print-section" id="section-' + id + '">' +
                '<h2 class="cc-print-title">' + esc(title) + '</h2>' +
                '<div class="cc-rule-content">' + body.replace(/<details /g, '<details open ') + '</div>' +
                '</section>'
              );
            }
          } catch(e) { console.warn('PDF: skipped', id, e); }
          done++;
        }

        // Fetch stylesheets
        let coreCss = '', printCss = '';
        const BASE = 'https://raw.githubusercontent.com/steamcrow/coffin/main/';
        try {
          const [coreR, printR] = await Promise.all([
            fetch(BASE + 'ui/cc_ui.css?t=' + Date.now()),
            fetch(BASE + 'ui/cc_print.css?t=' + Date.now()),
          ]);
          if (coreR.ok)  coreCss  = await coreR.text();
          if (printR.ok) printCss = await printR.text();
        } catch(e) { console.warn('Could not fetch CSS:', e); }

        // Build the complete HTML document
        const date = new Date().toLocaleDateString('en-US', {year:'numeric', month:'long'});
        const html = [
          '<!DOCTYPE html><html lang="en"><head>',
          '<meta charset="UTF-8">',
          '<title>Coffin Canyon — Complete Rulebook (' + date + ')</title>',
          '<style>',
          coreCss,
          printCss,
          'body{font-family:Georgia,serif;font-size:11pt;line-height:1.6;color:#1a1a1a;background:#fff;margin:0;padding:0;}',
          '.cc-print-document{max-width:720px;margin:0 auto;padding:40px 48px 80px;}',
          '@media print{@page{size:letter;margin:0.65in 0.7in;}}',
          '</style></head><body>',
          '<div class="cc-print-document">',
          '<div class="cc-print-cover" style="text-align:center;padding:120px 0 80px;page-break-after:always;border-bottom:3px solid #c47820;">',
          '<h1 style="font-size:48pt;color:#c47820;margin:0 0 12px;letter-spacing:.05em;font-family:Georgia,serif;">COFFIN CANYON</h1>',
          '<p style="color:#555;font-size:13pt;margin:0;">Complete Rulebook &mdash; ' + date + '</p>',
          '</div>',
          sections.join('\n'),
          '</div>',
          '</body></html>'
        ].join('\n');

        // Download as .html file — open in any browser and print to PDF at any size
        const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
        const url  = URL.createObjectURL(blob);
        const a    = document.createElement('a');
        a.href     = url;
        a.download = 'coffin-canyon-rulebook-' + new Date().toISOString().slice(0,10) + '.html';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(() => URL.revokeObjectURL(url), 5000);

      } catch(err) {
        console.error('PDF build failed:', err);
        alert('PDF build failed: ' + err.message);
      } finally {
        printBtn.disabled = false;
        printBtn.innerHTML = origLabel;
      }
    });

    // ---- EVENTS: SIDEBAR LIST ----
    listEl.addEventListener("click", async (e) => {

      const toggleBtn = e.target.closest('[data-toggle-group]');
      if (toggleBtn) {
        const gid = toggleBtn.dataset.toggleGroup;
        openGroups.has(gid) ? openGroups.delete(gid) : openGroups.add(gid);
        renderList(searchEl.value);
        return;
      }

      if (e.target.closest('.cc-star-btn')) {
        const starBtn = e.target.closest('.cc-star-btn');
        const itemId  = starBtn.dataset.starId;
        if (itemId) {
          toggleFavorite(itemId);
          renderList(searchEl.value);
          if (selectedId === itemId) {
            favoriteBtn.querySelector('.cc-star').textContent = isFavorite(itemId) ? '★' : '☆';
          }
        }
        e.stopPropagation();
        return;
      }

      const btn = e.target.closest("button[data-id]");
      if (!btn) return;

      const clickedId = btn.dataset.id;
      console.log('📍 Clicked item:', clickedId);

      // ---- ABILITY DEEP-LINK ----
      if (clickedId.startsWith('ability-')) {
        const abilityId          = clickedId.replace('ability-', '');
        const abilityNameDisplay = titleize(abilityId.replace(/_/g, ' ').replace(/-/g, ' '));

        console.log('🔍 Looking for starred ability:', clickedId);

        let foundSection = null;
        try {
          const abilityMap = JSON.parse(localStorage.getItem('cc_ability_sections') || '{}');
          foundSection = abilityMap[clickedId];
          if (foundSection) console.log('✅ Found stored section:', foundSection);
        } catch (e) {
          console.warn('Could not load ability section mapping', e);
        }

        if (!foundSection) {
          console.log('⚠️ No stored section, searching all sections...');
          const normalizedSearch = abilityId.toLowerCase().replace(/[^a-z0-9]/g, '');
          console.log('Normalized search term:', normalizedSearch);

          for (const item of index) {
            try {
              const section = await helpers.getRuleSection(item.id);
              if (section && section.content) {
                for (const key of Object.keys(section.content)) {
                  const normalizedKey = key.toLowerCase().replace(/[^a-z0-9]/g, '');
                  if (normalizedKey === normalizedSearch ||
                      normalizedKey.includes(normalizedSearch) ||
                      normalizedSearch.includes(normalizedKey)) {
                    foundSection = item.id;
                    console.log('✅ Found ability', key, 'in section', item.id, item.title);
                    break;
                  }
                }
                if (foundSection) break;
              }
            } catch (e) {
              console.error('Error loading section', item.id, e);
              continue;
            }
          }

          if (!foundSection) console.error('❌ Searched all', index.length, 'sections, could not find:', abilityId);
        }

        if (foundSection) {
          await selectRule(foundSection);

          setTimeout(() => {
            const abilityCards = detailEl.querySelectorAll('.cc-ability-card');
            let targetCard = null;

            for (const card of abilityCards) {
              const cardTitle = card.querySelector('.fw-bold');
              if (cardTitle) {
                const titleText  = cardTitle.textContent.toLowerCase().replace(/[^a-z0-9]/g, '');
                const searchText = abilityId.toLowerCase().replace(/[^a-z0-9]/g, '');
                if (titleText.includes(searchText) || searchText.includes(titleText)) {
                  targetCard = card;
                  break;
                }
              }
            }

            if (targetCard) {
              targetCard.scrollIntoView({ behavior: 'smooth', block: 'center' });
              targetCard.style.borderColor = 'var(--cc-primary)';
              targetCard.style.boxShadow   = '0 0 0 2px var(--cc-primary-dim)';
              setTimeout(() => {
                targetCard.style.borderColor = '';
                targetCard.style.boxShadow   = '';
              }, 2000);
              console.log('✅ Scrolled to ability');
            } else {
              console.warn('⚠️ Loaded section but could not find ability card');
            }
          }, 500);

        } else {
          console.error('❌ Could not find section');
          detailEl.innerHTML = `
            <div class="cc-status-message">
              <h4 class="cc-error-title">Could not locate "${esc(abilityNameDisplay)}"</h4>
              <p>The ability may have been moved or renamed in the rules.</p>
              <p><strong>Try this:</strong> Use the search box to find it manually, then star it again.</p>
            </div>
          `;
        }
        return;
      }

      await selectRule(clickedId);
      highlightSearch();
    });

    // ---- EVENTS: CONTEXT PANEL ----
    ctxEl.addEventListener("click", (e) => {
      const navBtn = e.target.closest("button[data-id]");
      if (navBtn) { selectRule(navBtn.dataset.id); return; }

      const starBtn = e.target.closest("button[data-star-id]");
      if (starBtn) {
        const starId = starBtn.dataset.starId;
        toggleFavorite(starId);
        starBtn.querySelector('.cc-star').textContent = isFavorite(starId) ? '★' : '☆';
        renderList(searchEl.value);
        e.stopPropagation();
      }
    });

    // ---- EVENTS: DETAIL PANEL ----
    detailEl.addEventListener('click', (e) => {
      const breadcrumbLink = e.target.closest('.cc-breadcrumb-link');
      if (breadcrumbLink?.dataset.id) {
        selectRule(breadcrumbLink.dataset.id);
        return;
      }

      const starBtn = e.target.closest("button.cc-ability-star");
      if (starBtn) {
        const starId = starBtn.dataset.starId;
        toggleFavorite(starId);
        starBtn.querySelector('.cc-star').textContent = isFavorite(starId) ? '★' : '☆';
        renderList(searchEl.value);
        e.stopPropagation();
      }
    });

    // ---- EVENTS: SEARCH ----
    searchEl.addEventListener("input", () => {
      if (searchEl.value.trim()) {
        NAV_GROUPS.forEach(g => openGroups.add(g.id));
      }
      renderList(searchEl.value);
    });

    // ---- EVENTS: MAIN FAVOURITE BUTTON ----
    favoriteBtn.addEventListener('click', () => {
      if (!selectedId) return;
      toggleFavorite(selectedId);
      favoriteBtn.querySelector('.cc-star').textContent = isFavorite(selectedId) ? '★' : '☆';
      renderList(searchEl.value);

      if (currentFilter === 'favorites' && !isFavorite(selectedId)) {
        if (filteredIndex.length === 0) {
          detailEl.innerHTML = `<div class="cc-muted">No starred rules yet. Click the ☆ icon on any rule to star it!</div>`;
          contextPanelEl.style.display = 'none';
          navEl.classList.add('d-none');
          favoriteBtn.classList.add('d-none');
        }
      }
    });

    // ---- INIT ----

    index.forEach(item => {
      if (item.id?.startsWith('ability_dict_') && item.path) {
        const parts    = item.path.split('.');
        const lastPart = parts[parts.length - 1];
        if (lastPart?.match(/^[A-I]_/)) {
          item.title = `Abilities: ${lastPart.substring(2).replace(/_/g, ' ').replace(/\b\w/g, m => m.toUpperCase())}`;
        }
      }
    });

    // ── Boot — canonical preloader overlay, dismiss when data resolves ─────
    const _rePreloader = document.createElement('div');
    _rePreloader.id = 'cc-re-preloader';
    _rePreloader.className = 'cc-preloader cc-preloader--page';
    _rePreloader.innerHTML = `
      <img class="cc-preloader-logo"
           src="https://raw.githubusercontent.com/steamcrow/coffin/main/assets/logos/coffin_canyon_logo.png"
           alt="Coffin Canyon"
           style="width:200px;max-width:70vw;">
      <p class="cc-preloader-title">Rules Explorer</p>
      <div class="cc-loading-bar" style="width:260px;max-width:80vw;">
        <div class="cc-loading-progress"></div>
      </div>
      <p class="cc-loading-text">Loading rules data…</p>
    `;
    root.appendChild(_rePreloader);

    function _reDismissPreloader() {
      _rePreloader.classList.add('cc-preloader--hidden');
      setTimeout(function() {
        if (_rePreloader.parentNode) _rePreloader.parentNode.removeChild(_rePreloader);
      }, 480);
    }

    renderList();

    dataLoaded = Promise.all([
      loadCampaign().then(() => {
        if (!index.find(it => it.id === CAMPAIGN_FILE.id)) {
          index.push({ id: CAMPAIGN_FILE.id, title: CAMPAIGN_FILE.title, type: 'campaign' });
        }
        renderList(searchEl.value);
      }),
      loadFactions().then(() => {
        FACTION_FILES.forEach(f => {
          const fid = 'faction_' + f.id;
          if (!index.find(it => it.id === fid)) {
            index.push({ id: fid, title: f.title, type: 'faction' });
          }
        });
        renderList(searchEl.value);
      })
    ]);
    dataLoaded.then(_reDismissPreloader).catch(_reDismissPreloader);

    return Promise.resolve();
  } // end mount()

  window.CC_APP = {
    init: function (options) {
      return mount(options.root, options.ctx || {});
    },
    destroy: function () {
      if (typeof _destroyFn === 'function') { _destroyFn(); }
    }
  };
})();
