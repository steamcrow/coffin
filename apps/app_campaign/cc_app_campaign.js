/* Coffin Canyon — Campaign (map control)
   Factions own regions. Regions pay Liberty Bucks for the next session.
   Regions, types and neighbours come from data/src/170_named_locations.json ("regions").
   Map art and region outlines are in art/. */
(function () {
  'use strict';
  const RAW = 'https://raw.githubusercontent.com/steamcrow/coffin/main/';
  const ART = RAW + 'apps/app_campaign/art/';
  const LOGO = RAW + 'assets/logos/';
  const KEY = 'cc_campaign_v2';
  const PREFIX = 'CMP_';                       // cloud saves that are campaigns
  const L = '\u0141';                          // Liberty Bucks
  const FACTIONS = [
    ['liberty_corps', 'Liberty Corps', '#3c5adc'], ['monster_rangers', 'Monster Rangers', '#f0c81e'],
    ['monsterology', 'Monsterology', '#78c83c'], ['monsters', 'Monsters', '#f5f5eb'],
    ['shine_riders', 'Shine Riders', '#a01e5a'], ['crow_queen', 'Crow Queen', '#5a5a64'],
    ['eaters_of_thyr', 'Eaters of Thyr', '#3c0e1e'],
  ].map(([id, name, color]) => ({ id, name, color }));
  const LIGHT = ['monster_rangers', 'monsterology', 'monsters'];   // dark emblem on these
  const VALUE = { Mine: 300, Town: 200, Thyr: 100, Ruin: 100, Wilds: 100 };
  const GIVES = { Mine: L + '300', Town: L + '200', Thyr: L + '100 and 1 Thyr', Ruin: L + '100 and an artifact search', Wilds: L + '100 and 1 Storm Jar' };
  const HOME_PAY = 200, SESSION_PAY = 400, SECT_PAY = 200;
  const SIZES = { short: ['Short', 4, 0], medium: ['Medium', 7, 1], epic: ['Epic', 99, 2] };
  const TUNNELS = ['the-needles', 'plata-diggings', 'silver-basin', 'bullet-gulch'];
  const EAST_LINE = ['witch-heights', 'cattle-flats'];       // rail that does not reach Fort Plunder

  // Places with their own battle map (data/src/terrain_instances), and random map makers.
  const HAND_MAPS = ['bandit-buck', 'camp-coffin', 'diablo', 'dustbuck', 'fort-plunder', 'ghost-mountain', 'huck',
    'little-rica', 'martygrail', 'quinine-jimmy', 'silverpit', 'witches-roost'];
  const RANDOM_MAPS = ['widowflow', 'river-city', 'yults-arch'];
  const BORROWED = { 'plata-diggings': 'silverpit' };        // regions with no map of their own yet
  const ownMap = id => HAND_MAPS.includes(id) ? id : RANDOM_MAPS.includes(id) ? 'random:' + id : '';
  const mapFor = (regionId, placeId) => ownMap(placeId) || region(regionId).places.map(ownMap).find(Boolean) ||
    BORROWED[regionId] || 'random:widowflow';

  // Hrothville rolls into one region each session. Win there and you can shop.
  const HROTH_ICON = RAW + 'apps/app_canyon_map/data/icon_hrothville.png';
  const JAR_PRICE = 100;
  const HIRES = [['Canyon Skeleton', 70], ['Ridge Satyr', 105], ['Halloween Golem', 115], ['Feratu', 155], ['Patchwork Wonder', 165]];

  let root, regions = [], places = {}, art = null, camp = null, picked = null, message = '';

  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  // Not a player: they only defend regions nobody owns.
  const RABBLE = { id: 'local_rabble', name: 'Poisonfolk', color: '#a1887f' };
  const RABBLE_UNITS = 'Poisonfolk Rabble Ł25: Quality 1, Defense 1, Move 5, Range 6.<br>Poisonfolk Soured Ł65: Quality 2, Defense 2, Move 6, Range 12.<br>Poisonfolk Stormed Ł110: Quality 3, Defense 2, Move 6, Range 12, Pierce.<br>Blotto Burster Ł85: Quality 2, Defense 1, Move 7. Runs at crowds and bursts, leaving caustic sludge.<br>All are Storm-Breathed: the storm cannot hurt them.';
  const faction = id => id === RABBLE.id ? RABBLE : FACTIONS.find(f => f.id === id);
  const region = id => regions.find(r => r.id === id);
  const inPlay = id => !!camp.regions[id];
  const playing = id => camp.factions.some(f => f.id === id);
  const homeOf = id => {                        // the faction whose home this is, if it is playing
    const f = FACTIONS.find(x => x.name === region(id).home_faction);
    return f && (!camp || playing(f.id)) ? f.id : null;
  };
  const owner = id => camp.regions[id]?.owner || null;
  const owned = fid => Object.keys(camp.regions).filter(id => owner(id) === fid);
  // Monster Rangers look after Monsters. The two never attack each other.
  const allies = (a, b) => [a, b].sort().join() === 'monster_rangers,monsters';
  const neighbours = id => region(id).neighbors;

  function keep() {
    try { camp ? localStorage.setItem(KEY, JSON.stringify(camp)) : localStorage.removeItem(KEY); } catch (_) {}
  }

  // ── RULES ─────────────────────────────────────────────────────────────
  // The homes in play, then the regions closest to them.
  function pickRegions(factionIds, size) {
    const homes = regions.filter(r => factionIds.includes(FACTIONS.find(f => f.name === r.home_faction)?.id)).map(r => r.id);
    const seen = new Set(homes), extra = [];
    let ring = homes.length ? homes : [regions[0].id];
    while (ring.length && extra.length < SIZES[size][1]) {
      const next = [];
      ring.forEach(id => (id === 'the-haunts' ? TUNNELS : neighbours(id)).forEach(n => {
        if (seen.has(n)) return;
        seen.add(n); next.push(n);
      }));
      next.forEach(n => { if (extra.length < SIZES[size][1]) extra.push(n); });
      ring = next;
    }
    return homes.concat(extra);
  }

  function newCampaign(name, factionIds, regionIds, size) {
    camp = { v: 2, name, size, session: 1, games: [],
      factions: factionIds.map(id => ({ id, money: 0, thyr: 0, jars: 0, mort: 0, loot: 0 })), regions: {}, last: {} };
    regionIds.forEach(id => { camp.regions[id] = { owner: homeOf(id), shaken: false }; });
    payday();
  }

  // What a faction is paid at the start of a session.
  function pay(fid, played = camp.session) {          // played = the session just finished
    const mine = owned(fid), away = mine.filter(id => homeOf(id) !== fid);
    const lines = [['Pay day', SESSION_PAY]];
    mine.forEach(id => lines.push([region(id).name, homeOf(id) === fid ? HOME_PAY : VALUE[region(id).type]]));
    const has = types => mine.some(id => types.includes(region(id).type));
    if (fid === 'monsters' && has(['Wilds', 'Thyr'])) lines.push(['Twist: holds Wilds or Thyr', 100]);
    if (fid === 'monster_rangers' && away.some(id => (camp.last[fid] || []).includes(id))) lines.push(['Twist: kept a region', 100]);
    if (fid === 'shine_riders' && camp.games.some(g => g.session === played && g.taken === fid)) lines.push(['Twist: took a region', 100]);
    if (fid === 'liberty_corps' && mine.some(id => region(id).rail)) lines.push(['Twist: holds a Rail Station', 100]);
    const towns = away.filter(id => region(id).type === 'Town').length;
    if (fid === 'crow_queen' && towns) lines.push(['Royal Tribute', 50 * towns]);
    if (fid === 'eaters_of_thyr') lines.push(['Secret Sect', SECT_PAY]);
    return { lines, total: lines.reduce((n, l) => n + l[1], 0),
      thyr: mine.filter(id => region(id).type === 'Thyr').length, jars: mine.filter(id => region(id).type === 'Wilds').length,
      ruins: mine.filter(id => region(id).type === 'Ruin').map(id => region(id).name) };
  }

  function payday() {
    camp.factions.forEach(f => {
      const p = pay(f.id, camp.session - 1);
      f.money = p.total; f.thyr += p.thyr; f.jars += p.jars;     // money does not carry over
    });
    camp.factions.forEach(f => { camp.last[f.id] = owned(f.id); });
    moveHrothville();
  }

  function moveHrothville() {                   // never a home, never the same region twice running
    const all = Object.keys(camp.regions).filter(id => !homeOf(id));
    const fresh = all.filter(id => id !== camp.hroth), list = fresh.length ? fresh : all;
    camp.hroth = list[Math.floor(Math.random() * list.length)];
    camp.shop = null;
  }

  // Regions a faction is allowed to attack.
  function reach(fid) {
    const mine = owned(fid), out = new Set();
    const open = id => inPlay(id) && owner(id) !== fid && !homeOf(id) && !(owner(id) && allies(fid, owner(id)));
    const add = id => { if (open(id)) out.add(id); };
    if (fid === 'eaters_of_thyr' && !mine.length) Object.keys(camp.regions).forEach(add);
    mine.forEach(id => {
      neighbours(id).forEach(add);
      if (fid === 'crow_queen' && id === 'the-haunts') TUNNELS.forEach(add);
      if (!region(id).rail || id === 'the-haunts') return;
      const east = EAST_LINE.includes(id), seen = new Set([id]), todo = [id];
      while (todo.length) {                      // ride the rail; an enemy region stops the train
        neighbours(todo.pop()).forEach(n => {
          if (seen.has(n) || !region(n).rail || EAST_LINE.includes(n) !== east) return;
          seen.add(n); add(n);
          if (!owner(n) || owner(n) === fid || allies(fid, owner(n))) todo.push(n);
        });
      }
    });
    return out;
  }

  // ── TURNS ── each faction gets one attack per session; one battle per region.
  const thisSession = () => camp.games.filter(g => g.session === camp.session);
  const hadTurn = fid => thisSession().some(g => g.attacker === fid) || (camp.skips || []).includes(camp.session + ':' + fid);
  const targets = fid => new Set([...reach(fid)].filter(id => !thisSession().some(g => g.region === id)));
  function turnOrder() {                        // who goes first changes each session
    const n = (camp.session - 1) % camp.factions.length;
    return camp.factions.slice(n).concat(camp.factions.slice(0, n));
  }
  const turn = () => turnOrder().find(f => !hadTurn(f.id) && targets(f.id).size)?.id || null;

  // result: 'attacker', 'defender' or 'tie'
  function playGame(regionId, place, atk, def, result) {
    const before = JSON.stringify({ regions: camp.regions, factions: camp.factions });
    const t = camp.regions[regionId], was = t.owner;
    let taken = null, note = 'No change';
    if (result === 'attacker') {
      if (!was || t.shaken) {
        t.owner = atk; t.shaken = false; taken = atk; note = faction(atk).name + ' took it';
        if (atk === 'shine_riders') camp.factions.find(f => f.id === atk).loot += VALUE[region(regionId).type];
      } else { t.shaken = true; note = 'Shaken'; }
    } else if (result === 'defender' && was && t.shaken) { t.shaken = false; note = faction(was).name + ' steadied it'; }
    camp.factions.forEach(f => { if (f.id === atk || f.id === def) f.hired = []; });    // hired help leaves after one fight
    const winner = result === 'attacker' ? atk : result === 'defender' && def !== RABBLE.id ? def : null;
    if (regionId === camp.hroth && winner) camp.shop = winner;
    camp.games.push({ session: camp.session, region: regionId, place, attacker: atk, defender: def, result, taken, note, before });
  }

  function undoGame() {
    const g = camp.games.pop();
    if (g) { Object.assign(camp, JSON.parse(g.before)); camp.shop = null; }
  }

  // Largest group of touching regions that passes the test.
  function bestGroup(ids, test) {
    const left = new Set(ids);
    let best = 0;
    while (left.size) {
      const todo = [left.values().next().value], group = [];
      left.delete(todo[0]);
      while (todo.length) {
        const id = todo.pop(); group.push(id);
        neighbours(id).forEach(n => { if (left.delete(n)) todo.push(n); });
      }
      if (test(group)) best = Math.max(best, group.length);
    }
    return best;
  }

  function goal(f) {
    const step = SIZES[camp.size][2], pick = list => list[step], mine = owned(f.id);
    const count = (name, have, want) => ({ name, text: have + ' of ' + want, done: have >= want });
    const types = (group, t) => group.some(id => region(id).type === t);
    switch (f.id) {
      case 'monsters': return count('Free Homeland: touching regions, with a Wilds and a Thyr',
        bestGroup(mine, g => types(g, 'Wilds') && types(g, 'Thyr')), pick([3, 4, 5]));
      case 'monster_rangers': {
        const together = playing('monsters');
        return count('Great Accord: regions' + (together ? ' (with Monsters)' : ''),
          mine.length + (together ? owned('monsters').length : 0), pick(together ? [4, 6, 8] : [3, 4, 5]));
      }
      case 'shine_riders': return count('Great Haul: ' + L + ' of Loot', f.loot, pick([600, 1200, 1800]));
      case 'liberty_corps': {
        const rail = mine.filter(id => region(id).rail && !EAST_LINE.includes(id) && id !== 'the-haunts');
        return count('Iron Road: Rail Station regions joined to Plunder Gate',
          bestGroup(rail, g => g.includes('plunder-gate')), pick([3, 4, 5]));
      }
      case 'crow_queen': return count('New Kingdom: touching regions with a Town. Also check her Crown needs',
        bestGroup(mine, g => g.some(id => region(id).type === 'Town' && id !== 'the-haunts')), pick([3, 4, 5]));
      case 'monsterology': return { name: 'Infernal Age', text: 'Build the Iron Diplomat, then win ' + pick([1, 2, 3]) + ' with it' };
      default: return { name: 'Ascension', text: 'Enshrine ' + pick([2, 2, 3]) + ' different gods' };
    }
  }

  // ── PICTURES ──────────────────────────────────────────────────────────
  function seal(fid, x, y, tilt) {
    const f = faction(fid), size = fid === 'eaters_of_thyr' ? 44 : 34;
    return '<g transform="translate(' + x + ' ' + y + ') rotate(' + (tilt ? 90 : 0) + ')">' +
      '<circle r="26" fill="' + f.color + '" stroke="#342014" stroke-width="2.5"/>' +
      '<circle r="21" fill="none" stroke="' + (LIGHT.includes(fid) ? '#342014' : '#ecd9b2') + '" stroke-width="1.5"/>' +
      '<image href="' + LOGO + fid + '_logo.svg" x="' + (-size / 2) + '" y="' + (-size / 2) + '" width="' + size + '" height="' + size + '"' +
      (LIGHT.includes(fid) ? ' style="filter:brightness(0) opacity(.85)"' : '') + '/></g>';
  }

  function mapSvg(clickable) {
    const who = clickable ? turn() : null, can = who ? targets(who) : new Set();
    let shapes = '', seals = '';
    regions.forEach(r => {
      const a = art.regions[r.id], t = camp.regions[r.id];
      const points = a.outline.map(p => p.join(',')).join(' ');
      // Owned regions take their faction's colour. The rest keep their own map colour.
      let fill = 'fill="' + (faction(t?.owner)?.color || a.color) + '" fill-opacity="' + (t?.owner ? '.5' : '.36') + '"';
      if (!t) fill = 'fill="#3c2c1c" fill-opacity=".55"';          // not in this campaign
      shapes += '<g' + (clickable && t ? ' data-pick="' + r.id + '" style="cursor:pointer"' : '') + '><polygon points="' + points + '" ' + fill +
        ' stroke="#342014" stroke-width="2" stroke-dasharray="12 4.5 2 4.5"/>' +
        (can.has(r.id) ? '<polygon points="' + points + '" fill="#fff1c4" fill-opacity=".22" stroke="#fff1c4" stroke-width="9" stroke-linejoin="round"/>' : '') +
        (clickable && picked === r.id ? '<polygon points="' + points + '" fill="none" stroke="#342014" stroke-width="7"/>' : '') + '</g>';
      if (r.id === camp.hroth) seals += '<image href="' + HROTH_ICON + '" x="' + (a.seal[0] - 45) + '" y="' + (a.seal[1] - 78) + '" width="90" height="48" style="pointer-events:none"/>';
      if (t?.owner) seals += '<g style="pointer-events:none">' + seal(t.owner, a.seal[0], a.seal[1], t.shaken) + '</g>';
    });
    return '<svg viewBox="0 0 ' + art.width + ' ' + art.height + '" style="width:100%;height:auto;display:block">' +
      '<image href="' + ART + 'map.jpg" width="' + art.width + '" height="' + art.height + '"/>' + shapes +
      '<image href="' + ART + 'labels.png" width="' + art.width + '" height="' + art.height + '" style="pointer-events:none"/>' + seals + '</svg>';
  }

  const dot = f => '<span style="display:inline-block;width:12px;height:12px;border-radius:50%;background:' + (f?.color || 'transparent') + ';border:1px solid #ecd9b2;margin-right:6px"></span>';

  // ── SCREENS ───────────────────────────────────────────────────────────
  const header = () => '<div class="cc-app-header"><div><h1 class="cc-app-title">Campaign</h1>' +
    '<p class="cc-app-subtitle">' + esc(camp ? camp.name + ' · Session ' + camp.session : 'Who owns the canyon?') + '</p></div></div>';
  const panel = (title, body) => '<div class="cc-panel" style="margin-bottom:1rem"><div class="cc-panel-body">' +
    (title ? '<h3 style="margin-top:0;color:#ff7518">' + title + '</h3>' : '') + body + '</div></div>';
  const button = (act, label, more) => '<button class="cc-btn ' + (more || '') + '" data-act="' + act + '">' + label + '</button> ';
  const check = (group, value, label, on) => '<label style="display:inline-block;min-width:190px;margin:2px 0;cursor:pointer">' +
    '<input type="checkbox" data-group="' + group + '" value="' + value + '"' + (on ? ' checked' : '') + '> ' + label + '</label>';
  const option = (value, label, on) => '<option value="' + esc(value) + '"' + (on ? ' selected' : '') + '>' + esc(label) + '</option>';
  const chosen = g => [...root.querySelectorAll('[data-group="' + g + '"]:checked')].map(i => i.value);

  function regionBoxes(factionIds, size) {
    const on = pickRegions(factionIds, size);
    return regions.map(r => check('region', r.id, esc(r.name) + ' <small>(' + r.type + ')</small>', on.includes(r.id))).join('');
  }

  function setupScreen() {
    const first = FACTIONS.map(f => f.id);     // everyone is in, untick to leave out
    return header() + '<div style="max-width:900px;margin:0 auto;padding:1rem">' +
      panel('1. Name it', '<input id="cmp-name" class="cc-input" style="width:100%" value="The Fight for Coffin Canyon">') +
      panel('2. Who is playing?', FACTIONS.map(f => check('faction', f.id, dot(f) + f.name, first.includes(f.id))).join('') +
        '<p style="margin-bottom:0"><small>Monster Rangers and Monsters are friends. They never attack each other.</small></p>') +
      panel('3. How long?', '<select id="cmp-size" class="cc-input">' + Object.entries(SIZES).map(([k, s]) =>
        option(k, s[0] + (k === 'epic' ? ' (all 16 regions)' : ' (homes plus ' + s[1] + ' regions)'), k === 'medium')).join('') + '</select>') +
      panel('4. Regions in this campaign', '<div id="cmp-regions">' + regionBoxes(first, 'medium') + '</div>') +
      button('start', 'Start campaign') + button('cloud-list', 'Load from cloud', 'cc-btn-secondary') +
      '<p style="color:#ff7518">' + esc(message) + '</p><div id="cmp-cloud"></div></div>';
  }

  function factionPanel(f) {
    const p = pay(f.id), g = goal(f), info = faction(f.id);
    const box = (key, label) => '<label style="margin-right:.6rem;white-space:nowrap">' + label +
      ' <input type="number" class="cc-input" data-fid="' + f.id + '" data-key="' + key + '" value="' + f[key] + '" style="width:' + (key === 'money' ? 80 : 56) + 'px"></label>';
    return '<div style="border-left:5px solid ' + info.color + ';padding-left:.6rem;margin-bottom:.9rem"><strong>' + info.name + '</strong> · ' +
      owned(f.id).length + (owned(f.id).length === 1 ? ' region<br>' : ' regions<br>') + box('money', L) + box('thyr', 'Thyr') + box('jars', 'Jars') +
      (f.id === 'eaters_of_thyr' ? box('mort', 'Mort') : '') +
      (f.hired?.length ? '<div style="font-size:.9em">Hired: ' + esc(f.hired.join(', ')) + '</div>' : '') +
      '<div style="font-size:.9em;opacity:.85">' + g.name + ': <strong>' + g.text + '</strong>' +
      (g.done ? ' — at goal! Hold it for two rounds.' : '') + '</div>' +
      '<details style="font-size:.9em"><summary style="cursor:pointer">Next pay: ' + L + p.total + '</summary>' +
      p.lines.map(l => esc(l[0]) + ' ' + L + l[1]).join('<br>') +
      (p.ruins.length ? '<br>Search for an artifact in ' + esc(p.ruins.join(', ')) : '') + '</details></div>';
  }

  function shopPanel() {
    const f = camp.factions.find(x => x.id === camp.shop);
    const buy = (act, label, price) => '<button class="cc-btn cc-btn-secondary" data-act="buy" data-item="' + act + '"' +
      (f.money < price ? ' disabled style="opacity:.4"' : '') + '>' + label + ' ' + L + price + '</button> ';
    return panel('Hrothville Monster Market', '<p>' + dot(faction(f.id)) + '<strong>' + faction(f.id).name + '</strong> won here and may buy one thing. You have ' + L + f.money + '.</p>' +
      '<p>' + buy('jar', 'Storm Jar', JAR_PRICE) + '</p><p style="margin-bottom:.2rem">Hire a monster for your next fight:</p>' +
      HIRES.map(h => buy(h[0], h[0], h[1])).join('') + '<p>' + button('no-buy', 'No thanks') + '</p>');
  }

  // The one thing to do right now.
  function turnPanel() {
    if (camp.shop) return shopPanel();
    const fid = turn();
    if (!fid) return panel('Session ' + camp.session + ' is done',
      '<p>Everyone has had a turn. Pay day is next.</p>' + button('next', 'Pay day: start session ' + (camp.session + 1)));
    const me = faction(fid), head = dot(me) + me.name + (me.name.endsWith('s') ? '’' : '’s') + ' turn';
    const skip = button('skip', 'Skip this turn', 'cc-btn-secondary');
    if (!picked) return panel(head, '<p><strong>Step 1.</strong> Click a glowing region on the map to attack it.</p>' + skip);

    const r = region(picked), t = camp.regions[picked], held = faction(t.owner);
    const def = held || RABBLE, names = r.places.filter(id => places[id]);
    if (!names.map(id => places[id]).includes(pickedPlace)) pickedPlace = places[names.find(ownMap) || names[0]];
    const help = [fid, def.id].map(id => camp.factions.find(f => f.id === id)).filter(f => f?.hired?.length)
      .map(f => faction(f.id).name + ' also bring: ' + f.hired.join(', ')).join('<br>');
    return panel(head, (picked === camp.hroth ? '<p style="color:#ffd27a">Hrothville is here! Win to shop at its Monster Market.</p>' : '') +
      (help ? '<p>' + help + '</p>' : '') + '<p style="margin-bottom:.3rem"><strong>Attacking ' + esc(r.name) + '</strong> (pays ' + GIVES[r.type] + ')</p>' +
      '<p>Defender: ' + dot(def) + def.name + (t.shaken ? ' (shaken: win and it’s yours)' : held ? ' (two wins to take it)' : ' (one win to take it)') + '</p>' +
      (held ? '' : '<p style="font-size:.85em">Poisonfolk have Ł400 and never take a region.<br>' + RABBLE_UNITS + '</p>') +
      '<p><strong>Step 2.</strong> Where is the fight?<br><select id="cmp-place" class="cc-input">' +
      names.map(id => option(places[id], places[id] + (ownMap(id) ? ' ★' : ''), places[id] === pickedPlace)).join('') + '</select><br><small>★ has its own battle map</small></p>' +
      '<p style="margin-bottom:.2rem"><strong>Step 3.</strong> Read the story.</p>' + storyPanel() +
      (story() ? '<p><strong>Step 4.</strong> Play it.<br>' + button('fight', 'Simulate it') + button('table', 'Play on my table') +
      '<br><small>After a table game, say who won.</small><br>' +
      button('win-atk', 'Attacker won', 'cc-btn-secondary') + button('win-def', 'Defender won', 'cc-btn-secondary') + button('tie', 'Nobody won', 'cc-btn-secondary') + '</p>' : '') + skip);
  }

  function mainScreen() {
    if (!camp.hroth) { moveHrothville(); keep(); }          // older saves
    const fid = turn();
    if (!fid || !targets(fid).has(picked)) picked = null;
    const log = camp.games.slice().reverse().map(g => '<li>Session ' + g.session + ', ' + esc(region(g.region).name) + ' (' + esc(g.place) + '): ' +
      faction(g.attacker).name + ' v ' + faction(g.defender).name + '. ' + esc(g.note) + '</li>').join('');
    const order = turnOrder().map(f => '<span style="margin-right:.9rem;white-space:nowrap;' + (f.id === fid ? 'font-weight:800;text-decoration:underline' : 'opacity:' + (hadTurn(f.id) ? '.45' : '.85')) + '">' +
      dot(faction(f.id)) + faction(f.id).name + (hadTurn(f.id) ? ' ✓' : '') + '</span>').join('');
    return header() + '<p style="padding:0 1rem;margin:.6rem 0 0">Turns: ' + order + '</p>' +
      '<div style="display:flex;flex-wrap:wrap;gap:1rem;padding:1rem;align-items:flex-start">' +
      '<div style="flex:1 1 380px;max-width:640px">' + mapSvg(true) +
      '<p style="font-size:.9em">Glowing regions can be attacked now. A sideways seal means shaken.<br>Hrothville is in ' + esc(region(camp.hroth).name) + ' this session.</p></div>' +
      '<div style="flex:1 1 340px">' + turnPanel() +
      (message ? '<p style="color:#ff7518">' + esc(message) + '</p>' : '') +
      panel('Factions', camp.factions.map(factionPanel).join('')) +
      (camp.games.length ? panel('Games played', '<ul>' + log + '</ul>' + button('undo', 'Undo last game', 'cc-btn-secondary')) : '') +
      button('print', 'Print campaign sheet') + button('cloud-save', 'Save to cloud', 'cc-btn-secondary') +
      button('leave', 'New campaign', 'cc-btn-secondary') + '</div></div>';
  }

  // Page 1: map to mark up. Page 2: money, regions and the rules.
  function printHtml() {
    const rows = Object.keys(camp.regions).map(id => '<tr><td>' + esc(region(id).name) + '</td><td>' +
      (homeOf(id) ? 'Home ' + L + HOME_PAY : esc(GIVES[region(id).type])) + '</td><td>' + (faction(owner(id))?.name || '') + '</td><td></td></tr>').join('');
    const money = camp.factions.map(f => '<tr><td>' + faction(f.id).name + '</td><td>' + L + f.money + '</td><td>' + f.thyr + '</td><td>' + f.jars +
      '</td><td>' + goal(f).name + ': ' + goal(f).text + '</td></tr>').join('');
    return '<!DOCTYPE html><html><head><title>' + esc(camp.name) + '</title>' +
      '<link href="https://fonts.googleapis.com/css2?family=IM+Fell+English&family=Rye&display=swap" rel="stylesheet"><style>' +
      "body{font-family:'IM Fell English',Georgia,serif;margin:0;padding:12px;color:#231409;font-size:11pt}h1,h2{font-family:Rye,Georgia,serif;font-weight:400;margin:0 0 6px}h2{font-size:13pt;margin-top:12px}" +
      '*{-webkit-print-color-adjust:exact;print-color-adjust:exact}table{border-collapse:collapse;width:100%}td,th{border:1px solid #5a3d25;padding:3px 6px;text-align:left;height:18px}' +
      '.map{max-width:690px;margin:0 auto;break-after:page}</style></head><body>' +
      '<div class="map"><h1>' + esc(camp.name) + ' — session ' + camp.session + '</h1>' + mapSvg(false) + '</div>' +
      '<h2>Factions</h2><table><tr><th>Faction</th><th>Money</th><th>Thyr</th><th>Jars</th><th>Goal</th></tr>' + money + '</table>' +
      '<h2>Regions</h2><table><tr><th>Region</th><th>Pays</th><th>Owner</th><th>New owner</th></tr>' + rows + '</table>' +
      '<h2>One session</h2><ol><li>Everyone gets ' + L + SESSION_PAY + ', plus their regions. Spare money does not carry over.</li>' +
      '<li>Build your army. Up to ' + L + '800.</li><li>Factions take turns. Each gets one attack per session, and a region is only fought over once per session.</li>' +
      '<li>On your turn, pick a region you can reach, and one of its places for the battle.</li>' +
      '<li>Nobody owns it: the attacker takes it by winning. Somebody owns it: one win turns their marker sideways. A second win takes it. If the owner wins first, stand the marker back up.</li>' +
      '<li>Tied after Round 6? Play one more round at a time until someone is ahead.</li>' +
      '<li>Hrothville visits one region each session. Win a fight there and buy one thing: a Storm Jar for ' + L + JAR_PRICE + ', or a monster for your next fight (' +
      HIRES.map(h => h[0] + ' ' + L + h[1]).join(', ') + ').</li>' +
      '<li>Roll one die for each soldier taken out. On a 1 or 2, they miss the next game.</li></ol>' +
      '<h2>Poisonfolk</h2><p>They defend any region nobody owns, with ' + L + '400. They never take a region.<br>' + RABBLE_UNITS + '</p></body></html>';
  }

  function print() {
    const w = window.open('', '_blank');
    if (!w) { message = 'Please allow pop-ups, then press Print again.'; return render(); }
    w.document.write(printHtml());
    w.document.close();
    setTimeout(() => w.print(), 1500);
  }

  // ── CLOUD ─────────────────────────────────────────────────────────────
  async function cloud() {
    if (!window.CC_STORAGE) {
      const code = await (await fetch(RAW + 'apps/storage_helpers.js?t=' + Date.now())).text();
      new Function(code)();
    }
    const auth = await window.CC_STORAGE.checkAuth();
    if (!auth.loggedIn) throw new Error('Please sign in first.');
    return window.CC_STORAGE;
  }

  async function cloudDo(job) {
    try { await job(await cloud()); }
    catch (e) { message = 'Cloud did not work. ' + e.message; render(); }
  }

  const defenderOf = id => owner(id) || RABBLE.id;

  function record(result) {
    const atk = turn(), def = defenderOf(picked);
    playGame(picked, pickedPlace, atk, def, result);
    message = camp.games[camp.games.length - 1].note + '.'; picked = null; keep(); render();
  }

  // ── STORY ── every battle gets a Scenario Builder story with goals for each side.
  const THIRD_CHANCE = 0.35;
  let maker = null, pickedPlace = '', making = '';
  const budget = id => id === RABBLE.id ? 400 : Math.min(800, camp.factions.find(f => f.id === id).money);   // army limit

  // Load another Coffin Canyon app without letting it replace this one.
  async function otherApp(path) {
    const code = await (await fetch(RAW + 'apps/' + path + '?t=' + Date.now())).text();
    const self = window.CC_APP;
    new Function(code)();
    const app = window.CC_APP;
    window.CC_APP = self;
    return app;
  }

  async function storyMaker() {
    if (!maker) {
      const app = await otherApp('app_scenario_builder/cc_app_scenario_builder.js');
      await app.init({ root: document.createElement('div'), ctx: { maker: make => { maker = make; } } });
    }
    return maker;
  }

  // Sometimes a third group turns up. It can spoil the fight but never takes the region.
  function thirdSide(atk, def) {
    if (Math.random() >= THIRD_CHANCE) return null;
    const friendly = [atk, def].some(id => id === 'monsters' || id === 'monster_rangers');
    const can = (friendly ? [RABBLE.id] : ['monsters', RABBLE.id]).filter(id => id !== atk && id !== def);
    return can[Math.floor(Math.random() * can.length)] || null;
  }

  const storyKey = place => [camp.session, picked, turn(), place].join('|');
  const story = () => camp.scn && camp.scn.key === storyKey(pickedPlace) ? camp.scn : null;

  async function writeStory() {
    const atk = turn(), def = defenderOf(picked), placeName = pickedPlace, key = storyKey(placeName);
    if (making === key) return;
    making = key;
    try {
      const make = await storyMaker();
      const third = thirdSide(atk, def), sides = [atk, def].concat(third || []);
      const scenario = make({
        factions: sides.map(id => ({ id, name: faction(id).name, player: '', isNPC: id === third })),
        dangerRating: 3, locationType: 'named', selectedLocation: Object.keys(places).find(id => places[id] === placeName),
        gameMode: 'multiplayer', pointValue: budget(atk),
      });
      if (sides.includes(RABBLE.id)) scenario.victory_conditions[RABBLE.id] = {
        objectives: scenario.objectives.slice(0, 2).map(o => ({ name: 'Riot at the ' + o.name, vp: '+2 VP per round controlled' })) };
      camp.scn = { key, third, data: { name: scenario.name, location: placeName, danger: 3, pts: budget(atk),
        factions: sides.map(id => ({ id, npc: id === third })), scenario } };
      keep();
    } catch (e) { message = 'No story this time. ' + e.message; }
    making = '';
    if (picked && storyKey(pickedPlace) === key) render();
  }

  function storyPanel() {
    const s = story();
    if (!s) return '<p><em>Writing the story of this fight…</em></p>';
    const sc = s.data.scenario;
    const goals = s.data.factions.map(f => {
      const card = sc.victory_conditions[f.id];
      const list = (card?.objectives || []).concat(card?.finale ? [card.finale] : []);
      return '<div style="border-left:5px solid ' + faction(f.id).color + ';padding-left:.6rem;margin:.4rem 0"><strong>' + faction(f.id).name + '</strong>' +
        (f.id === s.third ? ' <small>(third group: cannot take the region)</small>' : '') +
        '<br><small>' + list.map(g => esc(g.name) + ': <strong>' + esc(g.vp) + '</strong>').join('<br>') + '</small></div>';
    }).join('');
    return '<p style="margin-bottom:.2rem"><strong>' + esc(sc.name) + '</strong></p><p style="font-size:.9em">' + esc(sc.narrative_hook) + '</p>' +
      goals + '<p style="font-size:.85em">Most points after Round 6 wins.</p>' + button('new-story', 'Write a different story', 'cc-btn-secondary');
  }

  // ── SIMULATOR ─────────────────────────────────────────────────────────
  let battleApp = null, battleBox = null;

  function overlay(label) {
    battleBox = document.createElement('div');
    battleBox.className = 'cmp';
    battleBox.style.cssText = 'position:fixed;inset:0;z-index:9000;overflow:auto;background:#17110d';
    battleBox.innerHTML = '<div style="padding:.5rem 1rem"><button class="cc-btn cc-btn-secondary" data-close>' + label + '</button></div><div></div>';
    battleBox.querySelector('[data-close]').onclick = closeBattle;
    root.appendChild(battleBox);
    return battleBox.lastChild;
  }

  async function table() {
    const s = story();
    const app = await otherApp('app_turn_counter/cc_app_turn_counter.js');
    battleApp = app;
    app.init({ root: overlay('Back to the campaign'), ctx: { campaign: { story: s.data } } });
  }

  function closeBattle() {
    battleApp?.destroy();
    battleBox?.remove();
    battleApp = battleBox = null;
  }

  async function fight() {
    const atk = turn(), regionId = picked, def = defenderOf(regionId), placeName = pickedPlace, s = story();
    const placeId = Object.keys(places).find(id => places[id] === placeName);
    battleApp = await otherApp('app_game_simulator/cc_app_game_simulator.js');
    const points = { [atk]: budget(atk), [def]: budget(def) };
    if (s.third) points[s.third] = 300;
    battleApp.mount(overlay('Leave the battle'), { campaign: {
      place: placeId, map: mapFor(regionId, placeId), placeName, attacker: atk, defender: def, story: s.data,
      hired: Object.fromEntries(camp.factions.map(f => [f.id, f.hired || []])), kind: region(regionId).type, points,
      onResult(winner) {
        closeBattle();
        playGame(regionId, placeName, atk, def, winner === atk ? 'attacker' : winner === def ? 'defender' : 'tie');
        message = camp.games[camp.games.length - 1].note + '.'; picked = null; keep(); render();
      },
    } });
  }

  const actions = {
    table() { table().catch(e => { closeBattle(); message = 'The Turn Counter did not open. ' + e.message; render(); }); },
    'new-story'() { camp.scn = null; keep(); render(); },
    fight() { fight().catch(e => { closeBattle(); message = 'The simulator did not open. ' + e.message; render(); }); },
    start() {
      const who = chosen('faction'), where = chosen('region');
      if (who.length < 2 || where.length < 3) { message = 'Pick at least 2 factions and 3 regions.'; return render(); }
      newCampaign(root.querySelector('#cmp-name').value.trim() || 'Campaign', who, where, root.querySelector('#cmp-size').value);
      picked = null; message = ''; keep(); render();
    },
    'no-buy'() { camp.shop = null; keep(); render(); },
    buy(item) {
      const f = camp.factions.find(x => x.id === camp.shop), hire = HIRES.find(h => h[0] === item);
      const price = hire ? hire[1] : JAR_PRICE;
      if (f.money < price) return;
      f.money -= price;
      if (hire) f.hired = (f.hired || []).concat(item); else f.jars++;
      camp.shop = null; message = faction(f.id).name + ' bought: ' + (hire ? item : 'a Storm Jar') + '.'; keep(); render();
    },
    skip() {
      (camp.skips = camp.skips || []).push(camp.session + ':' + turn());
      picked = null; message = ''; keep(); render();
    },
    'win-atk'() { record('attacker'); },
    'win-def'() { record('defender'); },
    tie() { record('tie'); },
    next() {
      if (!window.confirm('Start the next session? Everyone is paid again, and spare money is lost.')) return;
      camp.session++; payday(); camp.games.forEach(g => delete g.before);   // last session is now locked in
      message = 'Pay day.'; keep(); render();
    },
    undo() {
      if (!camp.games[camp.games.length - 1].before) { message = 'That game is from an earlier session.'; return render(); }
      undoGame(); message = 'Last game removed.'; keep(); render();
    },
    print,
    leave() {
      if (!window.confirm('Start a new campaign? This one is cleared from this computer. Save to cloud first if you want to keep it.')) return;
      camp = null; message = ''; keep(); render();
    },
    'cloud-save'() {
      cloudDo(async store => {
        const result = await store.saveDocument(PREFIX + camp.name, JSON.stringify(camp));
        message = result.success ? 'Saved to cloud.' : 'Not saved. Please try again.';
        render();
      });
    },
    'cloud-list'() {
      cloudDo(async store => {
        const docs = ((await store.loadDocumentList()) || []).filter(d => d.name?.startsWith(PREFIX));
        root.querySelector('#cmp-cloud').innerHTML = docs.length ? docs.map(d =>
          '<button class="cc-btn cc-btn-secondary" data-load="' + d.id + '">' + esc(d.name.slice(PREFIX.length).replace(/\.json$/, '')) + '</button> ').join('')
          : '<p>No saved campaigns yet.</p>';
      });
    },
  };

  function load(id) {
    cloudDo(async store => {
      const doc = await store.loadDocument(id);
      let data = doc?.json ?? doc?.data ?? doc;
      if (typeof data === 'string') data = JSON.parse(data);
      if (data?.v !== 2) throw new Error('That save is not a campaign from this version.');
      camp = data; picked = null; message = 'Loaded.'; keep(); render();
    });
  }

  function onClick(e) {
    const mark = e.target.closest('[data-pick]'), act = e.target.closest('[data-act]'), saved = e.target.closest('[data-load]');
    if (mark) {
      const id = mark.getAttribute('data-pick'), fid = turn();
      if (fid && targets(fid).has(id)) { picked = id; message = ''; }
      else message = fid ? 'The ' + faction(fid).name + ' can’t attack ' + region(id).name + ' right now. Pick a glowing region.' : 'Start the next session first.';
      render();
    }
    else if (saved) load(Number(saved.dataset.load));
    else if (act) actions[act.dataset.act]?.(act.dataset.item);
  }

  function onChange(e) {
    const t = e.target;
    if (t.dataset.key) { camp.factions.find(f => f.id === t.dataset.fid)[t.dataset.key] = Number(t.value) || 0; keep(); }
    else if (t.id === 'cmp-place') { pickedPlace = t.value; render(); }
    else if (!camp && (t.id === 'cmp-size' || t.dataset.group === 'faction')) {
      root.querySelector('#cmp-regions').innerHTML = regionBoxes(chosen('faction'), root.querySelector('#cmp-size').value);
    }
  }

  const STYLE = '<style>.cmp .cc-btn{background:#ff7518;color:#1a120b;border:0;border-radius:4px;padding:.55rem .9rem;font-weight:800;text-transform:uppercase;cursor:pointer;margin:.2rem 0}' +
    '.cmp .cc-btn.cc-btn-secondary{background:transparent;color:#ff7518;border:1px solid #ff7518}.cmp .cc-panel{height:auto}.cmp .cc-panel-body{padding:.9rem 1.1rem}.cmp select{max-width:100%}</style>';

  function render() {
    root.innerHTML = STYLE + '<div class="cc-app-shell cmp" style="min-height:100vh">' + (camp ? mainScreen() : setupScreen()) + '</div>';
    if (camp && picked && !camp.shop && turn() && !story()) writeStory();
  }

  async function mount(el) {
    root = el;
    root.innerHTML = '<p style="padding:2rem">Loading the campaign…</p>';
    const get = url => fetch(url + '?t=' + Date.now()).then(r => r.json());
    const [named, outlines] = await Promise.all([get(RAW + 'data/src/170_named_locations.json'), get(ART + 'regions.json')]);
    regions = named.regions;
    places = Object.fromEntries(named.locations.map(p => [p.id, p.name]));
    art = outlines;
    try { camp = JSON.parse(localStorage.getItem(KEY)); } catch (_) { camp = null; }
    root.addEventListener('click', onClick);
    root.addEventListener('change', onChange);
    render();
  }

  window.CC_APP = {
    init: ({ root: el }) => mount(el),
    destroy() { closeBattle(); root?.removeEventListener('click', onClick); root?.removeEventListener('change', onChange); },
  };
})();
