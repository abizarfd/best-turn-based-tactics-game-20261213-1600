// Emberfall Lighthouse — battle rules: movement, ranges, forecasts, enemy plans.
// Pure logic over the state object; rendering and input live in their own files.

import { COLS, ROWS, TERRAIN, HEROES, FOES, MAPS } from './config.js';

let nextUnitId = 1;

export function makeHero(def, x, y, saved) {
  const level = saved?.level ?? 1;
  const maxHp = def.hp + (level - 1) * 3;
  return {
    uid: nextUnitId++, side: 'hero', id: def.id, name: def.name, title: def.title,
    kind: def.kind, x, y, drawX: x, drawY: y,
    maxHp, hp: saved ? Math.min(maxHp, Math.max(1, saved.hp)) : maxHp,
    move: def.move, minRange: def.minRange, maxRange: def.maxRange,
    damage: def.damage + (level - 1), heal: def.heal,
    color: def.color, dark: def.dark, skin: def.skin, hair: def.hair,
    ability: def.ability, abilityNote: def.abilityNote, blurb: def.blurb,
    level, xp: saved?.xp ?? 0, acted: false, moved: false, cooldown: 0, stunned: false,
  };
}

export function makeFoe(kind, x, y, mapIndex) {
  const def = FOES[kind];
  const bonus = mapIndex; // later maps field tougher crews
  return {
    uid: nextUnitId++, side: 'foe', id: kind, name: def.name, title: def.title,
    kind: def.kind, x, y, drawX: x, drawY: y,
    maxHp: def.hp + bonus * 2, hp: def.hp + bonus * 2,
    move: def.move, minRange: def.minRange, maxRange: def.maxRange,
    damage: def.damage + (mapIndex === 2 ? 1 : 0), heal: 0,
    color: def.color, dark: def.dark, skin: '#cfe8dd', hair: '#123',
    ability: '', abilityNote: '', blurb: def.blurb,
    level: mapIndex + 1, xp: 0, acted: false, moved: false, cooldown: 0, stunned: false,
    boss: kind === 'captain',
  };
}

export function newBattle(mapIndex, savedHeroes = {}) {
  const map = MAPS[mapIndex];
  const units = [];
  for (const [id, x, y] of map.heroes) {
    const def = HEROES.find((h) => h.id === id);
    units.push(makeHero(def, x, y, savedHeroes[id]));
  }
  for (const [kind, x, y] of map.foes) units.push(makeFoe(kind, x, y, mapIndex));
  return {
    mapIndex, map, units,
    turn: 1, phase: 'player', // player | enemy | over
    lighthouseHp: map.lighthouseHp ?? 0,
    lighthouseMax: map.lighthouseHp ?? 0,
    log: [map.intro],
    kills: 0, shotsFired: 0, shotsHit: 0,
  };
}

export const key = (x, y) => x + ',' + y;
export const inBounds = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS;
export const terrainAt = (battle, x, y) => TERRAIN[battle.map.rows[y][x]];
export const tileChar = (battle, x, y) => battle.map.rows[y][x];
export const unitAt = (battle, x, y) =>
  battle.units.find((u) => u.hp > 0 && u.x === x && u.y === y) || null;
export const living = (battle, side) =>
  battle.units.filter((u) => u.hp > 0 && (!side || u.side === side));
export const manhattan = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

// Dijkstra over terrain costs; occupied tiles block passage and landing,
// except the mover's own tile. Returns Map key -> {x, y, cost, prev}.
export function reachableTiles(battle, unit, budget = unit.move) {
  const seen = new Map();
  const start = { x: unit.x, y: unit.y, cost: 0, prev: null };
  seen.set(key(unit.x, unit.y), start);
  const queue = [start];
  while (queue.length) {
    queue.sort((a, b) => a.cost - b.cost);
    const cur = queue.shift();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = cur.x + dx, y = cur.y + dy;
      if (!inBounds(x, y)) continue;
      const step = terrainAt(battle, x, y).moveCost;
      if (step >= 99) continue;
      const occupant = unitAt(battle, x, y);
      if (occupant && occupant.uid !== unit.uid) continue;
      const cost = cur.cost + step;
      if (cost > budget) continue;
      const old = seen.get(key(x, y));
      if (!old || cost < old.cost) {
        const node = { x, y, cost, prev: cur };
        seen.set(key(x, y), node);
        queue.push(node);
      }
    }
  }
  return seen;
}

export function pathTo(reach, x, y) {
  let node = reach.get(key(x, y));
  if (!node) return null;
  const path = [];
  while (node) { path.unshift({ x: node.x, y: node.y }); node = node.prev; }
  return path;
}

// Hill extends a ranged unit's reach by one; melee stays melee.
export function effectiveMaxRange(battle, unit, from = unit) {
  const hillBonus = unit.maxRange > 1 && tileChar(battle, from.x, from.y) === 'H' ? 1 : 0;
  return unit.maxRange + hillBonus;
}

export function tilesInRange(battle, unit, from = unit) {
  const max = effectiveMaxRange(battle, unit, from);
  const tiles = [];
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    const d = Math.abs(x - from.x) + Math.abs(y - from.y);
    if (d >= unit.minRange && d <= max) tiles.push({ x, y });
  }
  return tiles;
}

export function targetsFrom(battle, unit, from = unit, side = null) {
  const want = side ?? (unit.side === 'hero' ? 'foe' : 'hero');
  return living(battle, want).filter((t) => {
    const d = Math.abs(t.x - from.x) + Math.abs(t.y - from.y);
    return d >= unit.minRange && d <= effectiveMaxRange(battle, unit, from);
  });
}

// The forecast panel and the real strike share this math, so the preview
// never lies: hit chance, damage band, and the counterattack if any.
export function forecast(battle, attacker, defender, opts = {}) {
  const atkTile = tileChar(battle, attacker.x, attacker.y);
  const defTile = tileChar(battle, defender.x, defender.y);
  const ranged = manhattan(attacker, defender) > 1;
  let hit = ranged ? 85 : 92;
  let coverNote = '';
  if (!opts.pierce && defTile === 'F') { hit -= 25; coverNote = 'forest cover -25'; }
  else if (!opts.pierce && defTile === 'M') { hit -= 10; coverNote = 'marsh cover -10'; }
  if (atkTile === 'H') hit += 10;
  hit = Math.max(35, Math.min(98, hit));
  let dmg = attacker.damage + (opts.bonusDamage ?? 0) + (atkTile === 'H' ? 1 : 0);
  if (!opts.pierce && defTile === 'F') dmg -= 2;
  dmg = Math.max(1, dmg);
  const counter = !opts.noCounter && defender.hp > dmg &&
    manhattan(attacker, defender) >= defender.minRange &&
    manhattan(attacker, defender) <= effectiveMaxRange(battle, defender);
  let counterHit = 0, counterDmg = 0;
  if (counter) {
    counterHit = Math.max(30, Math.min(95, hit - 12));
    counterDmg = Math.max(1, Math.ceil(defender.damage * 0.6) - (atkTile === 'F' ? 1 : 0));
  }
  return {
    hit, dmgLow: dmg, dmgHigh: dmg + 2, coverNote,
    kills: dmg >= defender.hp, counter, counterHit, counterDmg,
    splash: opts.splash ?? 0,
  };
}

export function rollStrike(battle, attacker, defender, opts = {}) {
  const f = forecast(battle, attacker, defender, opts);
  const hit = Math.random() * 100 < f.hit;
  const damage = hit ? f.dmgLow + Math.floor(Math.random() * 3) : 0;
  return { ...f, hit, damage };
}

export function gainXp(unit, amount) {
  if (unit.side !== 'hero') return false;
  unit.xp += amount;
  const needed = unit.level * 40;
  if (unit.xp >= needed) {
    unit.xp -= needed;
    unit.level += 1;
    unit.maxHp += 3;
    unit.hp = Math.min(unit.maxHp, unit.hp + 3);
    unit.damage += 1;
    return true;
  }
  return false;
}

export function battleOutcome(battle) {
  const heroes = living(battle, 'hero');
  const foes = living(battle, 'foe');
  if (heroes.length === 0) return 'defeat';
  if (battle.map.goal === 'defend' && battle.lighthouseHp <= 0) return 'defeat';
  if (battle.map.goal === 'boss' && !foes.some((f) => f.boss)) return 'victory';
  if (foes.length === 0) return 'victory';
  if (battle.map.goal === 'defend' && battle.turn > battle.map.defendTurns) return 'victory';
  return null;
}

// One foe's plan: the best tile to stand on plus who to hit from there.
// Scores expected damage, a kill, terrain safety, and not ending the move
// surrounded; ranged foes keep their distance. With no shot available the
// foe advances on the nearest hero (or the lighthouse, on the defend map).
export function planFoeTurn(battle, foe) {
  const reach = reachableTiles(battle, foe);
  const heroes = living(battle, 'hero');
  let best = null;
  for (const tile of reach.values()) {
    const from = { x: tile.x, y: tile.y };
    const targets = targetsFrom(battle, foe, from);
    for (const target of targets) {
      const ghost = { ...foe, x: tile.x, y: tile.y };
      const f = forecast(battle, ghost, target);
      let score = f.dmgLow * (f.hit / 100) * 10;
      if (f.dmgLow >= target.hp) score += 60;
      score += (1 - target.hp / target.maxHp) * 12; // finish the wounded
      if (tileChar(battle, tile.x, tile.y) === 'F') score += 6;
      if (tileChar(battle, tile.x, tile.y) === 'H') score += 6;
      const adjacentHeroes = heroes.filter((h) => manhattan(h, from) === 1).length;
      score -= adjacentHeroes * 5;
      if (foe.minRange > 1) score += manhattan(target, from) * 2;
      if (!best || score > best.score) best = { score, tile, target, path: pathTo(reach, tile.x, tile.y) };
    }
    // The defend map: foes in reach of the light will batter it instead.
    if (battle.map.goal === 'defend') {
      const light = findLighthouse(battle);
      if (light && manhattan(from, light) >= foe.minRange &&
          manhattan(from, light) <= effectiveMaxRange(battle, foe, from)) {
        const score = 34 + foe.damage * 2;
        if (!best || score > best.score) {
          best = { score, tile, target: null, hitLighthouse: true, path: pathTo(reach, tile.x, tile.y) };
        }
      }
    }
  }
  if (best) return best;
  // No attack: advance toward the nearest hero or the lighthouse.
  const goals = battle.map.goal === 'defend' && Math.random() < 0.55
    ? [findLighthouse(battle)] : heroes;
  let bestTile = { x: foe.x, y: foe.y }, bestScore = -Infinity;
  for (const tile of reach.values()) {
    const nearest = Math.min(...goals.map((g) => Math.abs(g.x - tile.x) + Math.abs(g.y - tile.y)));
    let score = -nearest * 10 - tile.cost;
    if (tileChar(battle, tile.x, tile.y) === 'F') score += 4;
    if (tileChar(battle, tile.x, tile.y) === 'H') score += 4;
    if (score > bestScore) { bestScore = score; bestTile = tile; }
  }
  return { score: bestScore, tile: bestTile, target: null, path: pathTo(reach, bestTile.x, bestTile.y) };
}

export function findLighthouse(battle) {
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    if (battle.map.rows[y][x] === 'L') return { x, y };
  }
  return null;
}

// Turn order strip data: heroes first in squad order, then the foe crew,
// each flagged acted / waiting / down so the queue reads at a glance.
export function turnOrder(battle) {
  const heroes = battle.units.filter((u) => u.side === 'hero');
  const foes = battle.units.filter((u) => u.side === 'foe');
  return [...heroes, ...foes];
}
