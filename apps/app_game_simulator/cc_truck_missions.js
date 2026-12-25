/* Cargo Tiger Truck missions for the Game Simulator.
   Story, rules text and points live in data/src/185_truck_missions.json.
   This file only makes those rules happen. `g` is what the simulator lends us. */
(function () {
  const INCH_X = 1966 / 48, INCH_Y = 983 / 48, MID_Y = 2027;
  const toPx = (u, v) => ({ x: 2048 + (u - v) * INCH_X, y: MID_Y + (u + v - 48) * INCH_Y });
  const RANGERS = 'monster_rangers';
  const MELEE = 1.5;                       // "right next to it", in inches

  function create(data, id, g) {
    const def = data.missions.find(m => m.id === id);
    if (!def) throw new Error('Unknown truck mission: ' + id);
    const { state, sim } = g;
    const rule = data.truck;
    const M = { id, def, done: false };
    let truck, crates = [], parts = [], stops = [], digs = 0, fitted = 0, rattles = 0, beast = null, caged = false;
    const riders = new Set(), lost = new Set();
    let arrived = false, goal, home = {}, armor = def.cab_armor ?? rule.cab_armor, recovered = false;

    const pts = fid => (def.override?.[fid] || data.faction_scoring[fid])?.scores || {};
    const score = (fid, what, why, times) => {
      if (!g.getFactionById(fid)) return;             // not playing
      const vp = (pts(fid)[what] || 0) * (times ?? 1);
      if (vp) g.award(fid, vp, why);
    };
    M.goalText = fid => (def.override?.[fid] || data.faction_scoring[fid])?.goal || '';

    // A free square near road spot (side, far): the truck starts at far = 42 and ends at far = 8.
    // The random maps' rivers run one way across the table. The road runs alongside the river,
    // except in a river mission, where it goes straight across it. Sprite centres sit above their feet.
    const spot = (side, far) => {
      const p = def.needs_river ? toPx(side, far) : toPx(48 - far, side * 0.7 + 1);
      return g.freeSpot(p.x, p.y - g.FEET_PX);
    };
    const at = o => ({ x: o.x, y: g.MAP_SIZE - o.y });            // canvas spot of a token
    const inchesTo = (f, p) => { const q = g.P(f.pos); return g.gridDist(q.x, q.y, p.x, p.y); };
    const token = (p, more) => {
      const o = Object.assign({ id: 'm' + state.objectives.length, group: state.objectives.length,
        x: p.x, y: g.MAP_SIZE - p.y, controlled_by: null, carriable: false, mission: true }, more);
      state.objectives.push(o);
      return o;
    };
    const rangers = () => g.onBoard().filter(o => o.fid === RANGERS && !o.st.friend);
    const driver = () => truck.carrier ? g.fighter(truck.carrier) : null;
    const isTiger = f => /cargo tiger/i.test(f.unit.name);
    const enemiesAt = (p, inches) => g.onBoard().filter(o => o.fid !== RANGERS && !o.st.friend && inchesTo(o, p) <= inches);
    const carrying = key => state.objectives.find(o => o.carrier === key && !o.gone && !o.truck);

    // Which table edge each side starts on: v runs from the truck's start (44) to its goal (4)
    function lineUp(fid, v, fromU, toU) {
      const list = (g.getFactionById(fid)?.allUnits || []).map(u => g.unitKey(fid, u.id))
        .filter(k => sim.unitPositions[k] && !riders.has(k));
      list.forEach((k, i) => {
        const u = fromU + (toU - fromU) * (list.length === 1 ? 0.5 : i / (list.length - 1));
        const pos = sim.unitPositions[k];
        pos.staged = true;
        Object.assign(pos, spot(u, v + (i % 2) * 2));
        pos.staged = false;
      });
      list.forEach(k => { sim.unitPositions[k].staged = true; });
    }

    // ── SET UP THE TABLE ──────────────────────────────────────────────────
    M.setup = function () {
      state.objectives = [];
      const START = { u: 24, v: 42 }, END = { u: 24, v: 8 }, MIDDLE = { u: 24, v: 25 };
      const where = { sand_trap: MIDDLE, dead_battery: MIDDLE, repo_job: { u: 24, v: 44 } }[id] || START;
      goal = spot(END.u, END.v);
      if (id === 'repo_job') goal = spot(START.u, START.v);        // the Rangers bring it home
      home.shine_riders = spot(END.u, id === 'repo_job' ? 3 : END.v);   // the hideout is a long way off

      // the other factions wait along the sides and the far end of the road
      const others = state.factions.filter(f => f.id !== RANGERS && !f.isMonster).map(f => f.id);
      const posts = [[13, 5, 20], [17, 30, 45], [27, 5, 18], [30, 36, 46], [5, 14, 34]];
      others.forEach((fid, i) => lineUp(fid, ...posts[i % posts.length]));

      const start = spot(where.u, where.v);
      truck = token(start, { type: 'cargo_vehicle', truck: true, label: 'Cargo Tiger Truck', facing: 5, driven: 0, speed: rule.speed });
      const cargo = data.cargo_d6[g.d6() - 1];
      M.cargo = id === 'the_chase' ? 'Vitabrew' : id === 'live_cargo' ? 'a caged monster' : cargo;
      crates = id === 'live_cargo' ? [] : Array.from({ length: rule.crates }, (_, i) =>
        ({ n: i + 1, onTruck: true }));
      if (id === 'live_cargo') caged = true;

      // Rangers
      if (id === 'repo_job') lineUp(RANGERS, 18, 18, 30);    // a roadblock between the thief and the hideout
      else if (where === START) lineUp(RANGERS, 45, 16, 32);
      else lineUp(RANGERS, 34, 16, 32);          // they were riding with it when it stopped

      if (id === 'repo_job') {                     // a Shine Rider already has the wheel
        const thief = g.getFactionById('shine_riders')?.allUnits[0];
        if (thief) {
          const key = g.unitKey('shine_riders', thief.id), pos = sim.unitPositions[key];
          Object.assign(pos, { x: start.x, y: start.y, staged: false });
          truck.carrier = key;
        }
      }
      if (id === 'dead_battery') {
        truck.speed = 0;
        parts = [[12, 30], [36, 30], [14, 18], [34, 16], [27, 33]].map(([u, v], i) =>
          token(spot(u, v), { type: 'spare_parts', part: true, label: 'Fuel Can ' + (i + 1) }));
      }
      if (id === 'sand_trap') truck.speed = 0;
      if (def.thief_speed) truck.speed = def.thief_speed;
      if (id === 'milk_run') {
        stops = [[27, 32], [21, 22], [26, 12]].map(([u, v], i) =>
          token(spot(u, v), Object.assign({ type: 'stop', label: def.stops[i].name, stop: true }, { info: def.stops[i] })));
      }
      if (def.chase || where === START) {
        const tigers = rangers().concat(staged(RANGERS)).filter(isTiger);
        const crew = def.chase ? tigers.concat(staged(RANGERS).filter(f => !isTiger(f))).slice(0, def.chase.riders)
          : tigers.slice(0, rule.riders);
        crew.forEach((f, i) => {
          if (i === 0) truck.carrier = f.key; else riders.add(f.key);
          Object.assign(f.pos, { x: start.x, y: start.y, staged: false });
        });
        seatRiders();
        const bikes = def.chase ? g.getFactionById('monsterology')?.allUnits || [] : [];
        bikes.forEach((u, i) => {
          const key = g.unitKey('monsterology', u.id), pos = sim.unitPositions[key];
          if (!/velocipede/i.test(u.name)) return;
          pos.staged = true;
          Object.assign(pos, spot(14 + i * 10, 47));
          pos.staged = false;
        });
      }
      g.simLog('🚚 ' + def.name + ': ' + def.story, 'event');
      g.simLog('Cargo: ' + M.cargo + '.', 'event');
    };

    const staged = fid => Object.keys(sim.unitPositions).filter(k => k.startsWith(fid + '::'))
      .map(g.fighter).filter(f => f && f.pos && !f.st.out);

    function seatRiders() {
      const d = driver();
      if (!d) return;
      const base = g.P(d.pos);
      [...riders].forEach((key, i) => {
        const pos = sim.unitPositions[key];
        if (pos) Object.assign(pos, { x: base.x + (i % 2 ? 1 : -1) * 96, y: base.y + 8 - 56 * Math.floor(i / 2), targetX: undefined, targetY: undefined });
      });
    }

    // ── WHO CAN DRIVE, AND HOW FAR ────────────────────────────────────────
    M.canDrive = f => truck.speed > 0 && (f.fid === RANGERS ? isTiger(f)
      : rule.can_hijack.includes(f.fid) && !f.st.friend && !def.chase);
    M.isRider = key => riders.has(key);
    // In the Repo Job the Rangers aim for the thief at the wheel
    M.prefers = (f, key) => id === 'repo_job' && f.fid === RANGERS && truck.carrier === key;

    // The truck cannot swim: fords count as walls too when there is a bridge to use
    M.truckWalls = () => sim.mapData?.crossings?.some(c => c.kind !== 'ford');

    function destination(f) {
      if (f.fid === RANGERS) {
        if (id === 'milk_run') {
          const open = stops.filter(s => !s.done).sort((a, b) => inchesTo(f, at(a)) - inchesTo(f, at(b)))[0];
          if (open) return at(open);
        }
        return goal;
      }
      return f.fid === 'liberty_corps' && id !== 'repo_job' ? null : home[f.fid] || g.nearestExit(f.pos);
    }

    M.drove = function (f) {
      // move the truck right away, not at the next screen redraw
      const q = g.P(f.pos);
      truck.x = q.x; truck.y = g.MAP_SIZE - q.y;
      seatRiders();
    };

    // Did this move finish a delivery or take the truck away?
    M.tryExit = function (f) {
      const load = state.objectives.find(o => o.carrier === f.key && !o.gone);
      if (!load) return false;
      if (load.truck) {
        const here = g.P(f.pos);
        if (f.fid === RANGERS) {
          if (id === 'milk_run' || g.gridDist(here.x, here.y, goal.x, goal.y) > 4) return false;
          arrive(f);
        } else {
          const away = home[f.fid] ? g.gridDist(here.x, here.y, home[f.fid].x, home[f.fid].y) <= 4 : g.edgeness(here) >= 0.9;
          if (!away) return false;
          g.simLog(g.getFactionById(f.fid).name + ' drive off with the truck!', 'event');
          score(f.fid, 'hijack', 'stole the truck');
          finish(f);
        }
        return true;
      }
      if (g.edgeness(g.P(f.pos)) < 0.9) return false;
      load.gone = true;
      g.simLog(f.unit.name + ' carries ' + load.label + ' off the table!', 'event');
      score(f.fid, load.part ? 'part_out' : 'box_out', load.label);
      g.leaveTable(f.fid, f.uid);
      return true;
    };

    function finish(f) {
      truck.gone = true;
      truck.carrier = null;
      g.leaveTable(f.fid, f.uid);
      riders.forEach(k => { const r = g.fighter(k); if (r && !r.st.out) g.leaveTable(r.fid, r.uid); });
      riders.clear();
      M.done = true;
      g.refreshScore();
    }

    function arrive(f) {
      arrived = true;
      g.simLog(f.unit.name + ' drives the Cargo Tiger Truck home safe!', 'event');
      score(RANGERS, 'arrive', 'the truck arrives');
      score(RANGERS, 'box_delivered', 'crates delivered', crates.filter(c => c.onTruck).length);
      if (id === 'live_cargo' && caged) score(RANGERS, 'live_delivered', 'the monster arrives alive');
      finish(f);
    }

    // ── ONE ACTION ON THE JOB. True if it used the action. ────────────────
    M.action = function (f, used) {
      if (truck.gone || f.st.friend || used.has('mission')) return false;
      const load = carrying(f.key), here = at(truck), near = inchesTo(f, here) <= MELEE;
      const use = () => { used.add('mission'); return true; };

      // climb in
      if (!truck.carrier && !load && near && M.canDrive(f) && !used.has('pickup') && !riders.has(f.key)) {
        used.add('pickup');
        truck.carrier = f.key;
        truck.controlled_by = null;
        g.simLog(f.unit.name + ' climbs into the truck.', 'event');
        if (f.fid === RANGERS) truck.speed = Math.max(truck.speed, def.home_speed || rule.speed);
        if (f.fid === RANGERS && !recovered) { recovered = true; score(RANGERS, 'recover', 'the truck is back'); }
        return true;
      }
      if (f.fid === RANGERS) {
        if (load && near) {                               // put it on the truck
          load.gone = true; load.carrier = null;
          if (load.part) {
            fitted++;
            score(RANGERS, 'part_fitted', 'a part is fitted');
            if (fitted >= 2 && !truck.speed) { truck.speed = rule.speed; g.simLog('The truck coughs, roars and runs!', 'event'); }
          } else {
            crates.find(c => !c.onTruck && c.token === load).onTruck = true;
            g.simLog(f.unit.name + ' puts the crate back on the truck.', 'event');
          }
          return use();
        }
        if (id === 'sand_trap' && digs < 3 && near && !enemiesAt(here, MELEE).length) {
          const ok = g.rollQualityDice(g.dicePool(f.st) + (isTiger(f) ? 1 : 0)).successes > 0;
          if (ok) digs++;
          g.simLog(f.unit.name + (ok ? ' digs. (' + digs + ' of 3)' : ' digs, but the sand slides back.'), 'event');
          if (digs === 3) { truck.speed = rule.speed; score(RANGERS, 'dug_out', 'the truck is free'); }
          return use();
        }
        const stop = load ? null : stops.find(s => !s.done && inchesTo(f, at(s)) <= 3);
        if (stop && truck.carrier === f.key && g.gridDist(here.x, here.y, at(stop).x, at(stop).y) <= 2.5) {
          unload(f, stop);
          return use();
        }
        if (beast && !caged) {
          const m = g.fighter(beast);
          if (m && !m.st.out && g.inchesBetween(f.pos, m.pos) <= MELEE) {
            if (g.rollQualityDice(f.st.quality).successes >= g.rollQualityDice(m.st.quality).successes) {
              g.removeMonster(m);
              caged = true; beast = null; rattles = 0;
              g.simLog(f.unit.name + ' coaxes it back into the cage with a Pocket Snack.', 'event');
            } else g.simLog(f.unit.name + ' waves a snack. It is not interested.', 'event');
            return use();
          }
        }
      } else if (f.fid === 'monsters' || g.getFactionById(f.fid)?.isMonster) {
        if (near && id === 'live_cargo' && caged && f.fid === 'monsters') {
          g.simLog(f.unit.name + ' tears open the cage!', 'event');
          release();
          score(f.fid, 'freed', 'the cage is open');
          return use();
        }
        const box = near && crates.find(c => c.onTruck);
        if (box && f.fid === 'monsters') {
          box.onTruck = false; box.broken = true;
          g.simLog(f.unit.name + ' smashes a crate of ' + M.cargo + '!', 'event');
          score(f.fid, 'box_smashed', 'cargo smashed');
          return use();
        }
      } else if (!load && truck.carrier !== f.key && !used.has('pickup')) {
        const box = near && crates.find(c => c.onTruck);
        if (box) {
          box.onTruck = false;
          box.token = token(g.P(f.pos), { type: 'cargo_box', label: 'Crate of ' + M.cargo, carrier: f.key });
          g.simLog(f.unit.name + ' drags a crate off the truck!', 'event');
          used.add('pickup');
          return use();
        }
      }
      // pick up anything lying about
      const lying = !load && !g.getFactionById(f.fid)?.isMonster && truck.carrier !== f.key &&
        state.objectives.find(o => o.mission && !o.gone && !o.carrier && (o.part || o.type === 'cargo_box') && inchesTo(f, at(o)) <= 1);
      if (lying && !used.has('pickup')) {
        lying.carrier = f.key;
        lying.controlled_by = null;
        g.simLog(f.unit.name + ' picks up ' + lying.label + '.', 'event');
        used.add('pickup');
        return use();
      }
      return false;
    };

    function unload(f, stop) {
      stop.done = true; stop.gone = true;
      const d = stop.info;
      g.simLog('📦 ' + d.drop + ' for ' + d.name + ': ' + d.story + ' ' + d.gift_text, 'event');
      score(RANGERS, 'drop', d.name);
      if (d.gift === 'heal') rangers().forEach(o => {
        if (o.st.quality < o.unit.quality) g.setUnitState(o.fid, o.uid, { quality: o.st.quality + 1 });
      });
      if (d.gift === 'quiet') {
        state.noiseLevel = 0;
        rangers().forEach(o => g.setUnitState(o.fid, o.uid, { shaken: false, panicked: false }));
      }
      if (d.gift === 'tune') truck.speed += 3;
      if (stops.every(s => s.done)) {
        arrived = true;
        score(RANGERS, 'all_drops', 'every stop delivered');
        M.done = true;
      }
    }

    // ── LIVE CARGO ────────────────────────────────────────────────────────
    function release() {
      caged = false;
      const p = g.P({ x: truck.x, y: g.MAP_SIZE - truck.y });
      beast = g.spawnMonster(g.freeSpot(p.x + 96, p.y));
      if (beast) g.simLog('The monster is loose!', 'monster');
    }
    M.attacked = function (defenderKey) {
      if (!caged || truck.gone || truck.carrier !== defenderKey || g.d6() > 3) return;
      rattles++;
      g.simLog('The cage rattles. (' + rattles + ' of 3)', 'event');
      if (rattles >= 3) release();
    };

    // ── WHERE TO WALK ─────────────────────────────────────────────────────
    // `once` = use one action on the errand, keeping the other for fighting.
    M.errand = function (f) {
      if (f.st.friend || truck.gone) return null;
      const here = at(truck), load = carrying(f.key);
      const go = (p, more) => Object.assign({ x: p.x, y: p.y, errand: true }, more);
      if (truck.carrier === f.key) {
        const to = destination(f);
        return to ? go(to, { exit: true }) : null;
      }
      if (riders.has(f.key)) return null;
      if (load) return f.fid === RANGERS ? go(here) : go(g.nearestExit(f.pos), { exit: true });
      const d = driver();
      const lying = state.objectives.filter(o => o.mission && !o.gone && !o.carrier && (o.part || o.type === 'cargo_box'))
        .sort((a, b) => inchesTo(f, at(a)) - inchesTo(f, at(b)))[0];
      if (f.fid === RANGERS) {
        if (id === 'dead_battery' && !truck.speed) return lying ? go(at(lying)) : go(here, { once: true });
        if (beast && isTiger(f) && g.fighter(beast) && d) return go(g.P(g.fighter(beast).pos));
        if (!d || (id === 'repo_job' && d.fid !== RANGERS)) {
          if (d) return go(here, { once: true });                 // knock out the thief
          return isTiger(f) || (id === 'sand_trap' && digs < 3) ? go(here) : go(here, { once: true });
        }
        if (lying && inchesTo(f, at(lying)) <= 10) return go(at(lying));
        return go(here, { once: true });                          // guard the truck
      }
      if (g.getFactionById(f.fid)?.isMonster) return go(here, { once: true });
      if (def.chase && f.fid === 'monsterology') return go(here, { once: !crates.some(c => c.onTruck) });
      const stop = id === 'milk_run' && pts(f.fid).stop_held &&
        stops.filter(s => !s.done).sort((a, b) => inchesTo(f, at(a)) - inchesTo(f, at(b)))[0];
      if (stop && inchesTo(f, at(stop)) < inchesTo(f, here)) return go(at(stop), { once: true });
      if (lying) return go(at(lying));
      return go(here, { once: true });
    };

    // ── END OF EACH ROUND ─────────────────────────────────────────────────
    M.endRound = function (last) {
      const d = driver();
      if (d && d.fid !== RANGERS && !truck.gone) score(d.fid, 'impound_round', 'holding the truck');
      if (!d && !truck.gone) {
        const here = at(truck), n = {};
        enemiesAt(here, 3).forEach(o => { n[o.fid] = (n[o.fid] || 0) + 1; });
        Object.keys(n).forEach(fid => score(fid, 'hold_round', 'holding the ground by the truck'));
      }
      const lurking = {};                             // once a round, however many stops
      stops.filter(s => !s.done).forEach(s => enemiesAt(at(s), 3).forEach(o => { lurking[o.fid] = s.label; }));
      Object.keys(lurking).forEach(fid => score(fid, 'stop_held', 'staking out ' + lurking[fid]));
      // Cargo Tigers knocked out (Eaters of Thyr collect them)
      Object.keys(sim.unitPositions).filter(k => k.startsWith(RANGERS + '::') && !lost.has(k)).forEach(k => {
        const f = g.fighter(k);
        if (f && f.st.out && !f.st.exited && isTiger(f)) { lost.add(k); score('eaters_of_thyr', 'tiger_out', f.unit.name + ' is down'); }
      });
      if ((last || M.done) && !arrived) {
        ['monsters', 'monsterology'].forEach(fid => {
          if (g.getFactionById(fid)) score(fid, 'never_arrives', 'the truck never arrives');
        });
      }
      g.refreshScore();
    };

    // The cab takes the first hits meant for the driver. Returns what gets through.
    M.absorb = function (key, amount) {
      if (truck.gone || truck.carrier !== key || armor <= 0) return amount;
      const soaked = Math.min(armor, amount);
      armor -= soaked;
      g.simLog('The truck cab soaks ' + soaked + ' damage.' + (armor ? '' : ' It is wrecked now.'), 'combat');
      return amount - soaked;
    };
    M.inCab = key => riders.has(key) || truck.carrier === key;

    // A driver was knocked out: anyone riding along stays on the truck
    M.fell = function (key) {
      riders.delete(key);
      if (truck.carrier !== key || !riders.size) return;
      const next = [...riders].map(g.fighter).find(f => f && !f.st.out && isTiger(f));
      if (next) {
        riders.delete(next.key);
        truck.carrier = next.key;
        g.simLog(next.unit.name + ' grabs the wheel!', 'event');
      } else {                                        // nobody can drive: everyone jumps down
        riders.forEach(k => {
          const pos = sim.unitPositions[k];
          if (pos) Object.assign(pos, g.freeSpot(pos.x, pos.y));
        });
        riders.clear();
      }
    };

    // The armies this mission needs
    M.status = () => ({ arrived, crates: crates.filter(c => c.onTruck).length, digs, fitted, stops: stops.filter(s => s.done).length, caged, riders: riders.size });
    return M;
  }

  window.CC_TRUCK = { create };
})();
