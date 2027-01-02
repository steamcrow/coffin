/* Random table maps for the Game Simulator.
   Order: river and rails first, then the big buildings, then small clutter.
   Table inches: u runs down-right, v runs down-left (0..48 each).
   So the river (along u) and the rails (along v) cross, and the rails match the train art. */
(function () {
  const INCH_X = 1966 / 48, INCH_Y = 983 / 48, MID_Y = 2027, ART = 6.4, SIZE = 4096;
  const toPx = (u, v) => ({ x: 2048 + (u - v) * INCH_X, y: MID_Y + (u + v - 48) * INCH_Y });
  const toTable = (x, y) => {
    const a = (x - 2048) / INCH_X, b = (y - MID_Y) / INCH_Y;
    return { u: (b + 48 + a) / 2, v: (b + 48 - a) / 2 };
  };

  // Where the scenario's objectives land. Buildings and clutter stay off them.
  const OBJECTIVE_SQUARES = [[-22, 0], [0, 0], [22, 0], [-11, -9], [11, 9], [11, -9], [-11, 9], [0, -16], [0, 16]];
  const objectiveSpots = OBJECTIVE_SQUARES.map(([dx, dy]) => toTable(2048 + dx * 48, 2048 + dy * 48 + 40));

  const HOUSES = ['westbuild_01', 'westbuild_05', 'westbuild_09', 'westbuild_14', 'westbuild_20', 'westbuild_22',
    'building_town_house_02', 'building_town_two_story_01', 'building_town_two_story_02', 'building_town_small_shop_02'];
  const CLUTTER = ['westcaravan_01', 'westcaravan_02', 'westcacti_01', 'westcacti_02', 'westcacti_03', 'westcacti_04',
    'scatter_horned_skull_large', 'westdeco_01', 'westdeco_02', 'westdeco_03'];

  // river: v = middle line, rail: u = line. crossings are [u, kind].
  // big: [type, u, v] in the order placed. rows: [v, from u, to u] rows of houses.
  const PLACES = {
    'diablo': {
      name: 'Diablo', river: { v: 37, wide: 6 }, crossings: [[13, 'plank'], [35, 'ford']],
      big: [['building_town_hotel_like', 24, 15], ['building_town_civic_01', 14, 28],
            ['westbuild_brothel', 34, 27], ['feature_water_tower_wooden', 8, 14]],
      rows: [[12, 8, 42], [29, 8, 42]], houses: 3, clutter: 10,
    },
    'yults-arch': {
      name: "Yult's Arch", river: { v: 24, wide: 8 }, rail: 24, crossings: [[24, 'rail'], [8, 'ford']],
      big: [['building_rail_station_large', 14, 11], ['building_town_signature_01', 36, 12],
            ['building_town_two_story_01', 36, 36], ['building_town_small_shop_01', 13, 37],
            ['feature_water_tower_wooden', 30, 6]],
      cars: [['feature_boxcar', 42]], rows: [[9, 6, 44], [39, 6, 44]], houses: 4, clutter: 10,
    },
    'river-city': {
      name: 'River City', river: { v: 37, wide: 7 }, rail: 21, crossings: [[21, 'rail'], [38, 'plank']],
      big: [['building_rail_station_large', 30, 14], ['building_town_hotel_like', 11, 22],
            ['building_town_church_like', 38, 26], ['feature_water_tower_wooden', 14, 8]],
      cars: [['feature_freight_cars_pair', 9], ['feature_boxcar', 28]],
      rows: [[11, 6, 44], [27, 6, 44]], houses: 6, clutter: 10,
    },
  };

  // Widowflow is wild country, not a town: a fast forked river, rapids, sunken ruins and swamp.
  Object.assign(PLACES, {
    'widowflow': {
      name: 'Widowflow', fast: true, river: { v: 27, wide: 7, fork: { u: 24, wide: 4.5, spread: 0.55 } },
      crossings: [[13, 'ford'], [35, 'ford']], ruins: [[23, 'rubble'], [29.5, 'rubble'], [43, 'foundation']], pools: 9,
      big: [['feature_mesa_segment_01', 10, 9], ['obstacle_rock_spire_01', 39, 10],
            ['obstacle_rock_outcrop_medium_01', 26, 6], ['obstacle_rock_outcrop_medium_01', 40, 41],
            ['westcaravan_03', 16, 39]],                        // one lost wagon
      rows: [], houses: 0, clutter: 16,
      clutterTypes: ['westskulls_03', 'westskulls_04', 'scatter_horned_skull_large', 'westdeco_01', 'westdeco_02',
        'westtotem_03', 'westcacti_01'],
    },
  });

  function seeded(seed) {                       // same seed = same map
    let s = seed >>> 0 || 1;
    return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
  }

  // Every picture a place might use (load these first, so we know their sizes).
  const typesFor = id => [...new Set([].concat(PLACES[id].big.map(b => b[0]), (PLACES[id].cars || []).map(c => c[0]), HOUSES, PLACES[id].clutterTypes || CLUTTER))];

  // How much of the open ground is one connected piece (1 = nobody can get cut off).
  function joined(blocked, waterAt) {
    const SIDE = 85, open = new Uint8Array(SIDE * SIDE);
    let total = 0, best = 0;
    for (let x = 0; x < SIDE; x++) for (let y = 0; y < SIDE; y++) {
      const X = x * 48 + 24, Y = y * 48 + 24;
      if (Math.abs(X - 2048) / 1966 + Math.abs(Y + 40 - MID_Y) / 983 <= 0.97 &&
          !blocked.has(x + ',' + y) && waterAt(X, Y + 40) !== 'water') { open[x * SIDE + y] = 1; total++; }
    }
    for (let start = 0; start < open.length; start++) {
      if (!open[start]) continue;
      const list = [start]; open[start] = 0;
      for (let k = 0; k < list.length; k++) {
        const x = Math.floor(list[k] / SIDE), y = list[k] % SIDE;
        for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
          const a = x + dx, b = y + dy;
          if (a >= 0 && b >= 0 && a < SIDE && b < SIDE && open[a * SIDE + b]) { open[a * SIDE + b] = 0; list.push(a * SIDE + b); }
        }
      }
      best = Math.max(best, list.length);
    }
    return best / total;
  }

  // The squares a building takes up (same oval as the simulator uses).
  function squaresUnder(at, size) {
    const w = SIZE * size.w / 48, h = w * size.aspect;
    const cx = at.x, cy = at.y - 40, rx = w * 0.45, ry = h * 0.35, out = [];
    for (let gx = Math.floor((cx - rx) / 48); gx <= Math.floor((cx + rx) / 48); gx++) {
      for (let gy = Math.floor((cy - ry) / 48); gy <= Math.floor((cy + ry) / 48); gy++) {
        const dx = (gx * 48 + 24 - cx) / rx, dy = (gy * 48 + 24 - cy) / ry;
        if (dx * dx + dy * dy <= 1) out.push(gx + ',' + gy);
      }
    }
    return out;
  }

  // sizeOf(type) = { w: width in inches, aspect: height / width, solid: blocks walking }
  function generate(placeId, sizeOf, seed) {
    const plan = PLACES[placeId];
    if (!plan) return null;
    const rand = seeded(seed);
    const bend = rand() * 6.28;
    const river = plan.river && {
      wide: plan.river.wide,
      middle: u => plan.river.v + Math.sin(u / 8 + bend) * (plan.fast ? 3 : 1.3) + Math.sin(u / 3.1 + bend * 2) * (plan.fast ? 0.9 : 0.35),
    };
    // The nearest channel at (u, v): how far outside its bank (below 0 = in the water).
    if (river) river.near = (u, v) => {
      const at = (middle, half, foul) => ({ off: v - middle, half, out: Math.abs(v - middle) - half, foul });
      let best = at(river.middle(u), river.wide / 2, false);
      const fork = plan.river.fork;
      if (fork && u < fork.u) {                               // a second, foul channel joins from upstream
        const other = at(river.middle(u) - (fork.u - u) * fork.spread, fork.wide / 2, true);
        if (other.out < best.out) best = other;
      }
      return best;
    };
    // murky swamp pools on the banks: slow going, like a ford
    const pools = [];
    for (let tries = 0; river && pools.length < (plan.pools || 0) && tries < 300; tries++) {
      const u = 3 + rand() * 42, side = rand() < 0.7 ? 1 : -1, r = 1.4 + rand() * 1.8;
      const v = river.middle(u) + side * (river.wide / 2 + r * 0.7 + rand() * 5);
      if (v > 2 && v < 46 && river.near(u, v).out > r * 0.4 && !objectiveSpots.some(o => Math.hypot(o.u - u, o.v - v) < r + 1)) pools.push({ u, v, r });
    }
    const inPool = (u, v) => pools.find(o => Math.hypot((u - o.u) * 0.8, v - o.v) < o.r + Math.sin(u * 3 + v * 2) * 0.25);
    const rail = plan.rail ?? null;
    const crossings = (plan.crossings || []).map(([u, kind]) => ({ u, kind, half: kind === 'rail' ? 2.2 : kind === 'plank' ? 2 : 2.5 }));
    const instances = [], taken = [];
    let blocked = new Set();
    const ruinSpots = (plan.ruins || []).map(([u]) => toPx(u, river.middle(u) - 0.4));

    // What the ground is at a point: 'water', 'ford' (slow), or null (normal).
    function waterAt(x, y) {
      if (!river) return null;
      const { u, v } = toTable(x, y);
      if (river.near(u, v).out >= 0) return inPool(u, v) ? 'ford' : null;
      const over = crossings.find(c => Math.abs(u - c.u) < c.half);
      return !over ? 'water' : over.kind === 'ford' ? 'ford' : null;
    }

    const fits = (u, v, r, onRail) => {
      if (u < r * 0.6 || v < r * 0.6 || u > 48 - r * 0.6 || v > 48 - r * 0.6) return false;
      if (river && river.near(u, v).out < r * 0.75) return false;
      if (pools.some(o => Math.hypot(o.u - u, o.v - v) < o.r + r * 0.7)) return false;
      if (rail !== null && !onRail && Math.abs(u - rail) < 1.5 + r * 0.7) return false;
      if (crossings.some(c => Math.abs(u - c.u) < c.half + r && river.near(u, v).out < r + 3)) return false;
      if (objectiveSpots.some(o => Math.hypot(o.u - u, o.v - v) < r + 0.6)) return false;
      return !taken.some(t => Math.hypot(t.u - u, t.v - v) < t.r + r + (onRail && t.onRail ? 0 : 0.8));
    };
    // try the wished-for spot first, then look further and further around it
    const place = (type, u, v, onRail) => {
      const size = sizeOf(type);
      if (!size) return false;
      const r = size.w * (onRail ? 0.42 : 0.55);
      for (let i = 0; i < 120; i++) {
        const reach = i < 4 ? i * 0.5 : Math.min(9, i / 10);
        const a = u + (onRail ? 0 : (rand() - 0.5) * 2 * reach);
        const b = v + (rand() - 0.5) * 2 * reach;
        if (!fits(a, b, r, onRail)) continue;
        const at = toPx(a, b);
        if (size.solid && ruinSpots.some(spot => {           // nothing tall in front of the sunken ruins
          const w = SIZE * size.w / 48, h = w * size.aspect;
          return Math.abs(spot.x - at.x) < w * 0.5 + 110 && at.y > spot.y - 90 && at.y - h * 0.8 < spot.y + 90;
        })) continue;
        if (size.solid) {                                    // it must not cut anyone off
          const more = new Set(blocked);
          squaresUnder(at, size).forEach(q => more.add(q));
          if (joined(more, waterAt) < 0.985) continue;
          blocked = more;
        }
        taken.push({ u: a, v: b, r, onRail });
        instances.push({ instance_id: placeId + '_' + instances.length, terrain_type_id: type,
          ground: { x: at.x, y: at.y }, x: at.x, y: SIZE - at.y, scale: 1, rotation_deg: 0 });
        return true;
      }
      return false;
    };

    plan.big.forEach(([type, u, v]) => place(type, u, v));
    (plan.cars || []).forEach(([type, v]) => place(type, rail, v, true));
    const houses = [...HOUSES].sort(() => rand() - 0.5);
    for (let n = 0, tries = 0; n < plan.houses && tries < 60; tries++) {
      const [v, from, to] = plan.rows[tries % plan.rows.length];
      if (place(houses[n % houses.length], from + rand() * (to - from), v)) n++;
    }
    for (let n = 0, tries = 0; n < plan.clutter && tries < 200; tries++) {
      if (place((plan.clutterTypes || CLUTTER)[Math.floor(rand() * (plan.clutterTypes || CLUTTER).length)], 2 + rand() * 44, 2 + rand() * 44)) n++;
    }
    instances.sort((a, b) => a.ground.y - b.ground.y);   // nearer things draw in front

    return { map_id: 'random-' + placeId, map_title: plan.name + ' (random)', seed, instances,
      river, rail, crossings, waterAt, pools, ruins: plan.ruins || [], fast: !!plan.fast, onRail: (x, y) => rail !== null && Math.abs(toTable(x, y).u - rail) < 1.6,
      // is this spot on the river, its banks or the rails? (keeps scenery off them)
      busy: (x, y) => {
        const { u, v } = toTable(x, y);
        return (!!river && river.near(u, v).out < 2) || !!inPool(u, v) || (rail !== null && Math.abs(u - rail) < 3);
      } };
  }

  // The painted layers reach past the table, so the river and rails run off into the land around it.
  const WIDE = { x: -1600, y: 0, w: 7296, h: 4096 };
  const FRAME_MS = 150, FAST = 8, SLOW = 16;               // moving water: more frames = slower river

  // Stone blocks of one sunken ruin, as [along, across, half length, half width] in inches from its middle.
  // 'foundation' still reads as a square with a few breaks. 'rubble' has fallen into small pieces.
  function ruinBlocks(kind, seed) {
    const rand = seeded(seed), out = [], loose = kind === 'rubble';
    const sides = [[-1.7, -1.4, 1, 0, 3.4], [-1.7, 1.4, 1, 0, 3.4], [-1.7, -1.4, 0, 1, 2.8], [1.7, -1.4, 0, 1, 2.8]];
    sides.forEach(([u0, v0, du, dv, length], side) => {
      const add = (from, to) => {                                      // one stretch of wall
        const mid = (from + to) / 2, half = (to - from) / 2;
        const off = () => (loose ? (rand() - 0.5) * 0.7 : 0);          // fallen blocks slide out of line
        out.push([u0 + du * mid + off(), v0 + dv * mid + off(), du ? half : 0.34, dv ? half : 0.34]);
      };
      if (!loose) {                                                    // one gap in each side
        const gap = length * (0.3 + rand() * 0.3);
        add(0, gap);
        add(gap + 0.6, side === 1 ? length - 0.7 : length);            // and one corner gone
        return;
      }
      for (let at = 0; at < length;) {
        const long = Math.min(0.35 + rand() * 0.45, length - at);
        if (rand() > 0.25) add(at, at + long);
        at += long + 0.35 + rand() * 0.4;
      }
    });
    for (let i = 0; i < (loose ? 7 : 2); i++) {                        // small stones lying nearby
      const size = 0.16 + rand() * 0.14;
      out.push([(rand() - 0.5) * 4.6, (rand() - 0.5) * 3.8, size, size]);
    }
    return out;
  }

  // Paint river, rails and bridges, one art pixel = one table pixel.
  //   base = flat ground   flow = moving water   top = bridge parts   front = near side of the arch
  function paint(map) {
    const FRAMES = map.fast ? FAST : SLOW;
    const n = WIDE.w / ART, rows = WIDE.h / ART;
    const canvas = () => Object.assign(document.createElement('canvas'), { width: n, height: rows });
    const c = canvas();
    const g = c.getContext('2d'), px = g.createImageData(n, rows), d = px.data;
    const flow = Array.from({ length: FRAMES }, canvas);
    const flowData = flow.map(f => f.getContext('2d').createImageData(n, rows));
    // streaks of light and dark water that slide down the river, left to right
    const ripple = (i, j, u, v, depth) => {
      const lane = Math.floor(v * 2.4), long = 5;                              // inches between streaks
      const away = Math.abs((i + 0.5) * ART + WIDE.x - 2048) / 1966 + Math.abs((j + 0.5) * ART - 2028) / 983;
      const fade = Math.max(0, Math.min(1, 1 - (away - 1) / 0.45));            // fades out beyond the table
      if (!fade) return;
      const start = hash(lane, 7) * long;
      for (let f = 0; f < FRAMES; f++) {
        const t = (((u - start - f * long / FRAMES) % long) + long) % long;
        const col = t < 1.1 && hash(lane, 3) > 0.25 ? (t > 0.7 ? [214, 214, 178] : [142, 166, 136])
          : t > 2.6 && t < 3.6 && depth > 1 ? [50, 78, 78] : null;
        if (!col) continue;
        const k = (j * n + i) * 4;
        flowData[f].data.set([col[0], col[1], col[2], 255 * fade], k);
      }
    };
    const hash = (i, j) => { const h = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return h - Math.floor(h); };
    const set = (i, j, col, a = 255) => { const k = (j * n + i) * 4; d[k] = col[0]; d[k + 1] = col[1]; d[k + 2] = col[2]; d[k + 3] = a; };
    const DEEP = [62, 92, 88], MID = [80, 112, 102], SHALLOW = [112, 138, 114], FOAM = [196, 196, 160],
      FOUL = [92, 102, 58], FOUL_DEEP = [70, 80, 46], FOUL_EDGE = [122, 128, 74], MURK = [96, 100, 62], MURK2 = [116, 112, 70], REED = [128, 134, 66], STONE = [150, 134, 116], STONE_LIT = [198, 180, 150],
      MUD = [96, 62, 44], SAND = [190, 146, 102], PEBBLE = [150, 118, 92],
      GRAVEL = [138, 110, 88], GRAVEL2 = [116, 90, 72], TIE = [78, 46, 34], STEEL = [208, 186, 158], DARK = [64, 34, 26],
      PLANK = [168, 122, 82], PLANK2 = [142, 100, 68], SHADE = [44, 20, 14];
    const r = map.river, def = map.def || null;
    const rails = map.rails || (map.rail === null ? [] : [map.rail]);
    const ruins = map.ruins.map(([at, kind]) => ({ at, blocks: ruinBlocks(kind, map.seed + Math.round(at * 97)) }));

    for (let j = 0; j < rows; j++) for (let i = 0; i < n; i++) {
      const x = WIDE.x + (i + 0.5) * ART, y = WIDE.y + (j + 0.5) * ART;
      const { u, v } = toTable(x, y);
      const noise = hash(i, j), checker = (i + j) & 1;
      let half = 0, off = 99;
      if (r) {
        const ch = r.near(u, v), wobble = Math.sin(u * 1.7) * 0.18 + Math.sin(u * 4.3 + v) * 0.1;
        half = ch.half + wobble;
        off = ch.off;
        const d0 = Math.abs(off) - half;
        // the foul channel stays foul, then drifts in patches through the clean water
        const foul = map.fast && (ch.foul || Math.sin(u * 0.55 + v * 0.8) + Math.sin(u * 0.23 - v * 1.3) > 0.9);
        if (d0 < 0) {
          let col = d0 < -1.9 ? DEEP : d0 < -0.9 ? (d0 < -1.4 && checker ? DEEP : MID) : SHALLOW;
          if (off < 0 && d0 > -0.7) col = DEEP;                                // shade under the upper bank
          if (foul) col = col === SHALLOW ? FOUL_EDGE : col === DEEP ? FOUL_DEEP : FOUL;
          if (map.fast && noise > 0.986) col = FOAM;                           // white water
          if (off > 0 && d0 > -0.22 && noise > 0.45) col = FOAM;               // bright lap on the lit edge
          set(i, j, col);
          const onDeck = map.crossings.some(cr => cr.kind !== 'ford' && Math.abs(u - cr.u) < cr.half) ||
            rails.some(rail => Math.abs(u - rail) < 2.2);
          if (d0 < -0.45 && !onDeck) ripple(i, j, u, v, -d0);
        } else if (d0 < 0.55) set(i, j, noise > 0.92 ? PEBBLE : MUD);
        else if (d0 < 1.3 && (d0 < 0.95 || checker)) set(i, j, noise > 0.94 ? PEBBLE : SAND);
      }
      const inWater = r && Math.abs(off) < half;

      // swamp pools with reeds, and a line of flood wrack well back from the banks
      if (r && !inWater) {
        const pool = map.pools.find(o => Math.hypot((u - o.u) * 0.8, v - o.v) < o.r + 0.5 + Math.sin(u * 3 + v * 2) * 0.25);
        if (pool) {
          const rim = Math.hypot((u - pool.u) * 0.8, v - pool.v) - pool.r - Math.sin(u * 3 + v * 2) * 0.25;
          if (rim < 0) set(i, j, noise > 0.9 ? MURK2 : rim < -0.7 ? FOUL_DEEP : MURK);
          else if (checker) set(i, j, MUD);
          if (rim > -0.5 && hash(Math.floor(i / 2), Math.floor(j / 3)) > 0.82 && !(i & 1)) set(i, j, noise > 0.5 ? REED : FOUL_DEEP);
        }
        const flood = Math.abs(off) - half - 3 - Math.sin(u * 0.9) * 0.8;
        if (map.fast && !pool && Math.abs(flood) < 0.22 && noise > 0.55) set(i, j, noise > 0.8 ? MUD : PEBBLE);
      }
      // sunken ruins: broken walls just breaking the surface
      if (inWater && d[(j * n + i) * 4 + 3]) ruins.forEach(ruin => {
        if (Math.abs(u - ruin.at) > 3.5) return;
        // broken stone: a lit top, with its darker face and a little foam below it
        const stone = (back) => ruin.blocks.some(([bu, bv, hu, hv]) =>
          Math.abs(u - back - ruin.at - bu) < hu && Math.abs(off + 0.4 - back - bv) < hv);
        const col = stone(0) ? (noise > 0.8 ? STONE : STONE_LIT) : stone(0.35) ? DARK : stone(0.65) && noise > 0.3 ? FOAM : null;
        if (!col) return;
        set(i, j, col);
        flowData.forEach(frame => { frame.data[(j * n + i) * 4 + 3] = 0; });   // water flows round, not over
      });

      // fords and plank bridges
      map.crossings.forEach(cr => {
        const du = u - cr.u;
        if (cr.kind === 'ford' && inWater && Math.abs(du) < cr.half) {
          if (noise > 0.72) set(i, j, noise > 0.9 ? SAND : PEBBLE); else if (checker) set(i, j, SHALLOW);
        }
        if (cr.kind === 'plank' && r && Math.abs(off) < half + 0.9 && Math.abs(du) < cr.half) {
          const edge = Math.abs(du) > cr.half - 0.35;
          set(i, j, edge ? DARK : (Math.floor(v * 1.6) % 2 ? PLANK : PLANK2));
          if (!edge && (v * 1.6) % 1 < 0.16) set(i, j, TIE);
        }
      });

      if (def) groundDetail(def, u, v, i, j, noise, set, !!r && Math.abs(off) < half + 0.6);

      // rails: gravel bed on land, wooden deck over water
      for (const rail of rails) {
        const du = u - rail, over = r && Math.abs(off) < half + 1.4;
        if (over && Math.abs(du) < 2.2) {
          set(i, j, Math.abs(du) > 1.8 ? DARK : (Math.floor(v * 1.5) % 2 ? PLANK : PLANK2));
        } else if (!over && Math.abs(du) < 1.2 && (Math.abs(du) < 0.9 || noise > 0.45)) {
          set(i, j, noise > 0.7 ? GRAVEL2 : GRAVEL);
        }
        if (Math.abs(du) < 0.9 && (v * 1.1) % 1 < 0.34) set(i, j, TIE);
        for (const at of [-0.46, 0.46]) {             // narrower track to suit the smaller cars
          if (Math.abs(du - at) < 0.13) set(i, j, STEEL);
          else if (du - at >= 0.13 && du - at < 0.3) set(i, j, DARK);
        }
      }
    }
    g.putImageData(px, 0, 0);
    flow.forEach((f, i) => f.getContext('2d').putImageData(flowData[i], 0, 0));
    const top = canvas(), front = canvas();
    let pen = top.getContext('2d');

    // bridge legs, side beams and the arch: these stand up, so they are drawn in screen space
    const art = (u, v, lift = 0) => { const p = toPx(u, v); return [Math.round((p.x - WIDE.x) / ART), Math.round((p.y - WIDE.y) / ART) - lift]; };
    const line = (a, b, col, wide = 1) => {
      let [x0, y0] = a; const [x1, y1] = b;
      const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
      let err = dx + dy;
      pen.fillStyle = 'rgb(' + col + ')';
      for (;;) {
        pen.fillRect(x0, y0, wide, wide);
        if (x0 === x1 && y0 === y1) break;
        const e2 = 2 * err;
        if (e2 >= dy) { err += dy; x0 += sx; }
        if (e2 <= dx) { err += dx; y0 += sy; }
      }
    };
    map.crossings.forEach(cr => {
      if (!r || cr.kind === 'ford') return;
      const mid = r.middle(cr.u), from = mid - r.wide / 2 - 0.8, to = mid + r.wide / 2 + 0.8;
      const sides = [cr.u - cr.half, cr.u + cr.half];
      sides.forEach(u => {                                       // legs and water shadow
        for (let v = from + 1.6; v < to - 1; v += 2.2) {
          pen.fillStyle = 'rgba(' + SHADE + ',0.45)';
          const [sx, sy] = art(u, v, -7); pen.fillRect(sx, sy - 1, 7, 3);
          line(art(u, v), art(u, v, -7), DARK, 2);
        }
      });
      sides.forEach(u => line(art(u, from), art(u, to), DARK, 2));
      if (cr.kind === 'rail') {                                   // an arch down each side
        const steps = 10;
        const arch = u => {
          const foot = k => art(u, from + (to - from) * k / steps);
          const head = k => art(u, from + (to - from) * k / steps, Math.round(4 + Math.sin(Math.PI * k / steps) * 26));
          for (let k = 0; k <= steps; k++) {
            line(foot(k), head(k), DARK);
            if (k < steps) { line(head(k), head(k + 1), DARK, 2); line(foot(k), head(k + 1), PLANK2); }
          }
        };
        arch(sides[0]);
        pen = front.getContext('2d');                             // the near arch goes over the fighters
        arch(sides[1]);
        pen = top.getContext('2d');
      }
    });
    if (def) standing(def, top.getContext('2d'));
    return { base: c, flow, top, front, area: WIDE, frame: time => Math.floor(time / FRAME_MS) % FRAMES };
  }

  // ── FIXED PLACE MAPS (data/src/181_place_maps.json) ─────────────────
  // Every named place has one hand-laid map: same pieces every time.
  function fixed(placeId, def) {
    const rail = def.rail ?? null, rails = [def.rail, def.rail2].filter(a => a !== undefined);
    const river = def.river ? (() => {
      const [v, wide] = def.river, k = def.fast ? [3, 0.9] : [1.3, 0.35];
      const r = { wide, middle: u => v + Math.sin(u / 8 + 1) * k[0] + Math.sin(u / 3.1 + 2) * k[1] };
      r.near = (u, at) => ({ off: at - r.middle(u), half: wide / 2, out: Math.abs(at - r.middle(u)) - wide / 2, foul: false });
      return r;
    })() : null;
    const crossings = (def.cross || []).map(([u, kind]) => ({ u, kind, half: kind === 'rail' ? 2.2 : kind === 'plank' ? 2 : 2.5 }));
    const decks = def.decks || [], lakes = def.lakes || [], pools = def.pools || [], cracks = def.cracks || [], hulls = def.hulls || [];
    function waterAt(x, y) {
      const { u, v } = toTable(x, y);
      if (decks.some(d => u >= d[0] && u <= d[2] && v >= d[1] && v <= d[3])) return null;
      if (river && river.near(u, v).out < 0) {
        const over = crossings.find(c => Math.abs(u - c.u) < c.half);
        return !over ? 'water' : over.kind === 'ford' ? 'ford' : null;
      }
      if (lakes.some(([lu, lv, r]) => Math.hypot(u - lu, v - lv) < r)) return 'water';
      const pool = pools.find(([, pu, pv, r]) => Math.hypot(u - pu, v - pv) < r);
      if (pool) return pool[0] === 'hole' ? 'water' : 'ford';          // a hole can't be entered; wet ground is slow
      if (cracks.some(line => toLine(u, v, line) < 0.5) || hulls.some(h => inHull(u, v, h))) return 'ford';
      return null;
    }
    const instances = def.instances.map((i, n) => ({ instance_id: placeId + '_' + n, rotation_deg: 0, ...i }));
    return { map_id: 'place-' + placeId, map_title: def.name, seed: 7, instances, def, river, rail, rails, crossings,
      waterAt, pools: [], ruins: def.ruins || [], fast: !!def.fast,
      onRail: (x, y) => rails.some(a => Math.abs(toTable(x, y).u - a) < 1.6),
      busy: (x, y) => { const { u, v } = toTable(x, y);
        return !!waterAt(x, y) || (!!river && river.near(u, v).out < 2) || rails.some(a => Math.abs(u - a) < 3); } };
  }
  const toSegment = (u, v, [au, av], [bu, bv]) => {
    const du = bu - au, dv = bv - av, t = Math.max(0, Math.min(1, ((u - au) * du + (v - av) * dv) / (du * du + dv * dv || 1)));
    return Math.hypot(u - au - du * t, v - av - dv * t);
  };
  const toLine = (u, v, line) => Math.min(...line.slice(1).map((b, i) => toSegment(u, v, line[i], b)));
  const inHull = (u, v, [hu, hv, long]) => ((u - hu) / (long / 2)) ** 2 + ((v - hv) / (long / 7)) ** 2 < 1;

  // Flat ground painting for a place map: one spot at a time.
  function groundDetail(def, u, v, i, j, noise, set, wet) {
    const checker = (i + j) & 1;
    const TONE = { dark: [120, 76, 52], sand: [222, 184, 132], white: [232, 224, 206], scrub: [128, 124, 70],
      tin: [124, 104, 94], bone: [218, 202, 170], nest: [96, 70, 48] };
    const WET = { murk: [[96, 100, 62], [70, 80, 46]], foul: [[112, 116, 62], [82, 90, 46]], thyr: [[112, 196, 168], [58, 134, 126]],
      blood: [[134, 40, 32], [90, 20, 20]], hole: [[78, 46, 32], [36, 20, 16]], quick: [[176, 134, 86], [146, 106, 68]], shallow: [[112, 138, 114], [86, 118, 108]] };
    const wob = Math.sin(u * 1.9 + v) * 0.35 + Math.sin(v * 3.1 - u * 0.7) * 0.2;
    for (const [kind, pu, pv, r] of def.patches || []) {                     // stains, speckled toward the edge
      const d = Math.hypot(u - pu, v - pv) - r - wob * 2;
      if (d < 0 && noise < Math.min(0.75, -d / r + 0.12)) set(i, j, TONE[kind], kind === 'white' ? 235 : 190);
      if (d < -0.5 && kind === 'scrub' && noise > 0.93) set(i, j, [82, 92, 48]);
    }
    for (const [u0, v0, u1, v1] of def.paving || []) {                       // town square paving stones
      if (u < u0 || u > u1 || v < v0 || v > v1) continue;
      const cu = (u0 + u1) / 2, cv = (v0 + v1) / 2, d = Math.hypot(u - cu, v - cv);
      let a, b;
      if (d < 6.2) {                                                          // rings round the middle
        a = Math.floor(d / 1.25);
        const n = Math.max(6, Math.round(a * 5.2 + 6)), t = (Math.atan2(v - cv, u - cu) / (2 * Math.PI) + 0.5) * n + a * 0.5;
        b = Math.floor(t);
        if (d % 1.25 < 0.16 || (t - b) * (2 * Math.PI * d / n) < 0.15) { set(i, j, [128, 86, 62]); continue; }
      } else {                                                                // square flags outside
        a = Math.floor(v / 1.5);
        const t = u / 2 + (a & 1) * 0.5;
        b = Math.floor(t);
        if (v % 1.5 < 0.16 || (t - b) * 2 < 0.16) { set(i, j, [128, 86, 62]); continue; }
      }
      const edge = u - u0 < 0.6 || u1 - u < 0.6 || v - v0 < 0.6 || v1 - v < 0.6;
      const tone = Math.abs((a * 31 + b * 17) % 4);
      const STONE = [[208, 166, 124], [196, 150, 110], [218, 180, 138], [184, 134, 100]];
      set(i, j, edge ? [158, 92, 66] : noise > 0.94 ? [168, 124, 92] : STONE[tone]);
    }
    for (const [u0, v0, u1, v1] of def.fields || []) {                       // ploughed rows
      if (u > u0 && u < u1 && v > v0 && v < v1) set(i, j, (v * 1.3) % 1 < 0.45 ? [112, 74, 48] : noise > 0.8 ? [150, 130, 66] : [168, 122, 80], 225);
    }
    for (const line of wet ? [] : def.roads || []) {                     // bridges carry the road over water
      const d = toLine(u, v, line) - wob * 0.5;
      if (d < 1.5) {
        if (d < 1.1 || checker) set(i, j, noise > 0.92 ? [160, 118, 82] : [220, 184, 134], 220);
        if (Math.abs(d - 0.55) < 0.13) set(i, j, [170, 128, 90], 220);
      }
    }
    for (const line of def.cracks || []) {
      const d = toLine(u, v, line) - wob * 0.6;
      const glow = def.red ? [150, 44, 34] : [88, 178, 150];
      if (d < 0.22) set(i, j, noise > 0.8 ? glow : [46, 22, 18]);
      else if (d < 0.6) set(i, j, noise > 0.93 ? glow : [86, 50, 36]);
      else if (d < 1 && checker && noise > 0.5) set(i, j, [128, 82, 56]);
    }
    for (const [kind, pu, pv, r] of def.pools || []) {
      const d = Math.hypot(u - pu, v - pv) - r - wob;
      if (d < 0) set(i, j, noise > 0.985 && kind !== 'hole' ? [220, 214, 184] : WET[kind][d < -1 ? 1 : 0], kind === 'shallow' ? 210 : 255);
      else if (d < 0.55) set(i, j, [120, 82, 56], 220);
    }
    for (const [lu, lv, r] of def.lakes || []) {                             // the sea
      const d = Math.hypot(u - lu, v - lv) - r - wob * 0.5;
      if (d < 0) set(i, j, d > -0.5 && noise > 0.4 ? [196, 196, 160] : d < -2 ? [62, 92, 88] : [96, 126, 112]);
      else if (d < 1.2 && (d < 0.7 || checker)) set(i, j, [190, 146, 102]);
    }
    for (const h of def.hulls || []) if (inHull(u, v, h)) set(i, j, (u * 2.2) % 1 < 0.14 ? [78, 46, 34] : noise > 0.85 ? [142, 100, 68] : [118, 80, 54]);
    for (const [u0, v0, u1, v1] of def.decks || []) {                        // plank walkways
      if (u >= u0 && u <= u1 && v >= v0 && v <= v1) {
        const across = u1 - u0 > v1 - v0 ? u : v;
        const edge = u - u0 < 0.25 || u1 - u < 0.25 || v - v0 < 0.25 || v1 - v < 0.25;
        set(i, j, edge ? [64, 34, 26] : (across * 1.6) % 1 < 0.16 ? [78, 46, 34] : Math.floor(across * 1.6) % 2 ? [168, 122, 82] : [142, 100, 68]);
      }
    }
  }

  // Low things that stand up: pen fences, ship ribs, giant rib cages, glass shards.
  function standing(def, pen) {
    const at = (u, v, lift = 0) => { const p = toPx(u, v); return [(p.x - WIDE.x) / ART, (p.y - WIDE.y) / ART - lift]; };
    const stroke = (pts, col, wide) => {
      pen.strokeStyle = col; pen.lineWidth = wide; pen.beginPath();
      pts.forEach((p, i) => pen[i ? 'lineTo' : 'moveTo'](Math.round(p[0]), Math.round(p[1]))); pen.stroke();
    };
    const WOOD = '#4e2e22', LIT = '#8e6444', BONE = '#e6d8b8', BONE_SHADE = '#9a7e60';
    for (const [u0, v0, u1, v1] of def.pens || []) {
      const corners = [[u0, v0], [u1, v0], [u1, v1], [u0, v1], [u0, v0]];
      corners.slice(1).forEach(([bu, bv], k) => {
        const [au, av] = corners[k], posts = Math.max(2, Math.round(Math.hypot(bu - au, bv - av) / 1.6));
        for (let p = 0; p <= posts; p++) {
          if (k === 2 && p === Math.floor(posts / 2)) continue;            // one gate
          const u = au + (bu - au) * p / posts, v = av + (bv - av) * p / posts;
          stroke([at(u, v), at(u, v, 7)], WOOD, 2);
        }
        if (k !== 2) stroke([at(au, av, 5), at(bu, bv, 5)], LIT, 1);
      });
    }
    const ribs = (u, v, long, count, tall, main, shade) => {
      for (let k = 0; k < count; k++) {
        const t = k / (count - 1) - 0.5, a = u + t * long * 0.85, half = long / 7 * Math.sqrt(1 - t * t * 2.6);
        const h = tall * (1 - Math.abs(t) * 0.7);
        for (const side of [-1, 1]) stroke([at(a, v + side * half), at(a, v + side * half * 1.1, h * 0.6), at(a, v + side * half * 0.45, h)], side < 0 ? shade : main, 2);
      }
      stroke([at(u - long / 2, v, 4), at(u + long / 2, v, 4)], shade, 3);
    };
    for (const [u, v, long] of def.hulls || []) {
      ribs(u, v, long, 6, 18, LIT, WOOD);
      stroke([at(u - long * 0.12, v, 4), at(u - long * 0.12, v, 40)], WOOD, 2);          // broken mast
      stroke([at(u - long * 0.12 - 1.5, v, 32), at(u - long * 0.12 + 1.5, v, 34)], WOOD, 1);
    }
    for (const [u, v, long] of def.bones || []) {
      ribs(u, v, long, 7, 24, BONE, BONE_SHADE);
      const [x, y] = at(u + long / 2 + 0.8, v, 5);                                        // the skull
      pen.fillStyle = BONE; pen.fillRect(x - 7, y - 6, 15, 10); pen.fillRect(x + 6, y - 2, 6, 7);
      pen.fillStyle = WOOD; pen.fillRect(x - 2, y - 3, 4, 4);
    }
    for (const [u, v] of def.glass || []) [[0, 0, 16], [0.7, 0.3, 10], [-0.6, 0.5, 8]].forEach(([du, dv, h]) => {
      const [x, y] = at(u + du, v + dv);
      pen.fillStyle = '#5f8f8a'; pen.beginPath(); pen.moveTo(x - 4, y); pen.lineTo(x + 1, y - h); pen.lineTo(x + 4, y); pen.fill();
      stroke([[x + 1, y - h], [x + 1, y - 2]], '#d8f0e4', 1);
    });
  }

  // ── SHADOWS: every piece casts the same flat shadow, falling down and right ──
  // Mesas and rocks with shade already painted into them are left alone.
  const NO_SHADOW = /^(wildmountain|obstacle_mesa|cc_cave|cc_nest_mesa|cc_hoodoo|cc_fountain|cc_occult|feature_boxcar|cc_mt_goblin_town_square)/;
  const shadows = new Map();
  function shadow(img, id) {
    if (NO_SHADOW.test(id) || typeof document === 'undefined') return null;
    if (shadows.has(id)) return shadows.get(id);
    const W = img.naturalWidth, H = img.naturalHeight, make = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
    const read = make(W, H).getContext('2d');
    read.drawImage(img, 0, 0);
    const p = read.getImageData(0, 0, W, H).data, solid = (x, y) => p[(y * W + x) * 4 + 3] > 128;
    const base = make(W, H), b = base.getContext('2d');           // the strip of each piece that touches the ground
    const band = Math.max(3, Math.round(Math.min(W, H) * 0.16));
    const arch = id === 'cc_rock_natural_arch';                   // only its two feet touch the ground
    b.fillStyle = '#3a1f14';
    for (let x = 0; x < W; x++) {
      let low = H - 1;
      while (low >= 0 && !solid(x, low)) low--;
      if (low < H * 0.4 || (arch && low < 97 + (x - 18) * 0.5 - band)) continue;
      b.fillRect(x, low - band, 1, band + 1);
    }
    const reach = Math.max(2, Math.min(10, Math.round(W * 0.12)));
    const cast = make(W + reach, H + reach), c = cast.getContext('2d');
    for (let n = 1; n <= reach; n++) c.drawImage(base, n, Math.round(n * 0.4));
    const out = make(cast.width, cast.height), o = out.getContext('2d');
    o.globalAlpha = 0.34;
    o.drawImage(cast, 0, 0);
    const made = { img: out };
    shadows.set(id, made);
    return made;
  }

  const api = { shadow, fixed, places: Object.entries(PLACES).map(([id, p]) => ({ id, name: p.name })), generate, paint, toTable, typesFor };
  if (typeof window !== 'undefined') window.CC_RANDOM_MAP = api;
})();
