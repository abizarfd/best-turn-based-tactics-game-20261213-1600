// Emberfall Lighthouse — campaign flow and battle orchestration.
// Sari, Bimo, Laras, Tejo and Nara hold three maps against the tide-crew:
// select a hero, move on blue tiles, strike inside red range, read the
// forecast, then watch the enemy phase answer. Rules live in world.js,
// drawing in render.js, devices in input.js, sound in audio.js.

import { COLS, ROWS, TILE, BOARD_X, BOARD_Y, HEROES, MAPS } from './config.js';
import {
  newBattle, makeHero, reachableTiles, pathTo, tilesInRange, targetsFrom,
  forecast, rollStrike, gainXp, battleOutcome, planFoeTurn, findLighthouse,
  living, unitAt, key, manhattan,
} from './world.js';
import { draw } from './render.js';
import { attachInput } from './input.js';
import { sfx, toggleMute, isMuted } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const ui = {
  screen: 'title', // title | battle | help | pause | mapclear | victory | defeat
  battle: null,
  selectedUnit: null, activeFoe: null, hoverUnit: null,
  mode: 'idle', // idle | move | action | target | heal | ability | bonusmove
  reach: null, rangeTiles: null, path: null,
  hover: null, cursor: { x: 1, y: 4 }, mouse: null,
  forecastTarget: null, forecast: null, confirmedTargetUid: null,
  actions: [], buttons: [], floaters: [], banner: null,
  hint: '', time: 0, shake: 0, overlay: null,
  titleHeroes: HEROES.map((def, i) => makeHero(def, i, 0)),
};

let savedHeroes = {};       // level / xp / hp carried between maps
let mapStartSaved = {};     // snapshot for Retry Map
let campaignKills = 0;
let campaignTurns = 0;
let busy = false;           // animations and the enemy phase lock input
let helpReturn = 'title';
let outcomeCounted = false;

// ---------- small helpers ----------

function log(line) {
  ui.battle.log.push(line);
  if (ui.battle.log.length > 30) ui.battle.log.shift();
}

function floaterAt(tileX, tileY, text, color, size = 24) {
  ui.floaters.push({
    x: BOARD_X + tileX * TILE + TILE / 2,
    y: BOARD_Y + tileY * TILE + 6,
    text, color, size, t: 0,
  });
}

function showBanner(main, sub = '') {
  ui.banner = { text: main, sub, t: 0 };
}

function selected() { return ui.selectedUnit; }

function abilityOpts(unit) {
  switch (unit.kind) {
    case 'lantern': return { bonusDamage: 3, noCounter: true };
    case 'knight': return { bonusDamage: 2, stun: true };
    case 'archer': return { bonusDamage: 3, pierce: true };
    case 'storm': return { splash: 3 };
    default: return {}; // scout: the bonus move is handled after the strike
  }
}

function healTargets(unit) {
  return living(ui.battle, 'hero').filter((ally) =>
    ally.hp < ally.maxHp &&
    (ally.uid === unit.uid || (manhattan(unit, ally) >= 1 && manhattan(unit, ally) <= 2)));
}

// ---------- campaign flow ----------

function startCampaign() {
  savedHeroes = {};
  campaignKills = 0;
  campaignTurns = 0;
  startMap(0);
}

function startMap(mapIndex) {
  mapStartSaved = JSON.parse(JSON.stringify(savedHeroes));
  ui.battle = newBattle(mapIndex, savedHeroes);
  ui.screen = 'battle';
  outcomeCounted = false;
  clearSelection();
  ui.hint = MAPS[mapIndex].intro;
  showBanner(MAPS[mapIndex].name.split('· ')[1] ?? MAPS[mapIndex].name, MAPS[mapIndex].objective);
  sfx.phasePlayer();
  refreshActions();
}

function snapshotHeroesForNextMap() {
  const next = {};
  for (const hero of ui.battle.units.filter((u) => u.side === 'hero')) {
    const healed = hero.hp > 0
      ? hero.hp + Math.ceil((hero.maxHp - hero.hp) / 2)
      : Math.ceil(hero.maxHp / 2);
    next[hero.id] = { level: hero.level, xp: hero.xp, hp: healed };
  }
  // Nara has not joined yet on map 1; keep any earlier record untouched.
  return { ...savedHeroes, ...next };
}

function finishBattle(outcome) {
  const b = ui.battle;
  b.phase = 'over';
  clearSelection();
  if (!outcomeCounted) {
    outcomeCounted = true;
    campaignKills += b.kills;
    campaignTurns += b.turn;
  }
  const heroesStanding = living(b, 'hero').map((h) => `${h.name} Lv${h.level}`).join(', ');
  const accuracy = b.shotsFired ? Math.round((b.shotsHit / b.shotsFired) * 100) : 100;
  if (outcome === 'victory' && b.mapIndex < MAPS.length - 1) {
    savedHeroes = snapshotHeroesForNextMap();
    ui.screen = 'mapclear';
    ui.overlay = {
      icon: '★', title: 'Map cleared!',
      lines: [
        `${b.map.name} is safe. The crew rests: everyone recovers half their missing HP, ` +
        'and fallen heroes are pulled from the surf at half health.',
        b.mapIndex === 0 ? 'Next: the wraiths come for the lighthouse itself — and Nara the Storm Caller joins the crew.'
          : 'Next: below the reef, the Drowned Captain rings his sunken bell.',
      ],
      stats: `Turns ${b.turn} · Foes felled ${b.kills} · Accuracy ${accuracy}% · Standing: ${heroesStanding}`,
    };
    sfx.victory();
  } else if (outcome === 'victory') {
    ui.screen = 'victory';
    ui.overlay = {
      icon: '★', title: 'The light still burns!',
      lines: [
        'The Drowned Captain sinks with his bell, and every lantern on the reef answers ' +
        'the Emberfall flame. Sari hangs the last stolen lantern back on the breakwater.',
        'Campaign complete — all 3 maps cleared.',
      ],
      stats: `Campaign: ${campaignTurns} turns · ${campaignKills} foes felled · Accuracy ${accuracy}% · ${heroesStanding}`,
    };
    sfx.victory();
  } else {
    ui.screen = 'defeat';
    ui.overlay = {
      icon: '✕', title: b.map.goal === 'defend' && b.lighthouseHp <= 0
        ? 'The lighthouse has fallen' : 'The crew is overwhelmed',
      lines: [
        b.map.goal === 'defend' && b.lighthouseHp <= 0
          ? 'The Emberfall flame gutters out and the reef goes dark. Hold the stairs longer, and body-block the light.'
          : 'The tide takes the shoal — this time. Use forest cover, hill range, and Bimo as a wall.',
        'Retry the map with the crew exactly as they entered it.',
      ],
      stats: `Reached turn ${b.turn} · Foes felled ${b.kills} · Accuracy ${accuracy}%`,
    };
    sfx.defeat();
  }
  refreshActions();
}

function checkOutcome() {
  const outcome = battleOutcome(ui.battle);
  if (outcome) { finishBattle(outcome); return true; }
  return false;
}

// ---------- selection and actions ----------

function clearSelection() {
  ui.selectedUnit = null;
  ui.mode = 'idle';
  ui.reach = null;
  ui.rangeTiles = null;
  ui.path = null;
  ui.forecastTarget = null;
  ui.forecast = null;
  ui.confirmedTargetUid = null;
}

function selectHero(unit) {
  ui.selectedUnit = unit;
  ui.forecastTarget = null;
  ui.forecast = null;
  ui.confirmedTargetUid = null;
  ui.cursor = { x: unit.x, y: unit.y };
  if (unit.acted || ui.battle.phase !== 'player') {
    ui.mode = 'idle';
    ui.reach = null;
    ui.rangeTiles = tilesInRange(ui.battle, unit);
    ui.hint = `${unit.name} has acted — red tiles show their weapon range.`;
  } else if (!unit.moved) {
    ui.mode = 'move';
    ui.reach = reachableTiles(ui.battle, unit);
    ui.rangeTiles = tilesInRange(ui.battle, unit);
    ui.hint = `${unit.name}: click a blue tile to move (move ${unit.move}), or attack from here.`;
  } else {
    ui.mode = 'action';
    ui.reach = null;
    ui.rangeTiles = tilesInRange(ui.battle, unit);
    ui.hint = `${unit.name}: choose Attack, Heal, ★ Ability or Wait.`;
  }
  sfx.select();
  refreshActions();
}

function refreshActions() {
  const b = ui.battle;
  if (ui.screen === 'title') {
    ui.actions = [
      { id: 'start', label: '▶  Start Campaign — 3 Maps', primary: true, enabled: true },
      { id: 'help', label: '?  How to Play', enabled: true },
    ];
    return;
  }
  if (ui.screen === 'help') {
    ui.actions = [{ id: 'back', label: '←  Back', primary: true, enabled: true }];
    return;
  }
  if (ui.screen === 'pause') {
    ui.actions = [
      { id: 'resume', label: '▶  Resume Battle', primary: true, enabled: true },
      { id: 'help', label: '?  How to Play', enabled: true },
      { id: 'restart', label: '↺  Restart This Map', enabled: true },
      { id: 'title', label: '⌂  Back to Title', enabled: true },
    ];
    return;
  }
  if (ui.screen === 'mapclear') {
    ui.actions = [
      { id: 'next-map', label: `▶  Sail to ${MAPS[b.mapIndex + 1].name.split('· ')[1]}`, primary: true, enabled: true },
      { id: 'title', label: '⌂  Back to Title', enabled: true },
    ];
    return;
  }
  if (ui.screen === 'victory') {
    ui.actions = [
      { id: 'again', label: '▶  Play the Campaign Again', primary: true, enabled: true },
      { id: 'title', label: '⌂  Back to Title', enabled: true },
    ];
    return;
  }
  if (ui.screen === 'defeat') {
    ui.actions = [
      { id: 'retry', label: '↺  Retry This Map', primary: true, enabled: true },
      { id: 'title', label: '⌂  Back to Title', enabled: true },
    ];
    return;
  }
  // battle screen
  if (!b || b.phase !== 'player' || busy) {
    ui.actions = [
      { id: 'wait', label: b?.phase === 'enemy' ? 'Enemy phase…' : '…', enabled: false },
      { id: 'help', label: '?  Help (H)', enabled: true },
    ];
    return;
  }
  const unit = selected();
  const heroesLeft = living(b, 'hero').filter((h) => !h.acted).length;
  if (ui.mode === 'bonusmove' && unit) {
    ui.actions = [
      { id: 'wait', label: 'Stay Here (X)', primary: true, enabled: true },
      { id: 'help', label: '?  Help (H)', enabled: true },
    ];
    return;
  }
  if ((ui.mode === 'target' || ui.mode === 'ability') && unit) {
    ui.actions = [
      { id: 'confirm-strike', label: ui.forecastTarget ? `⚔ Strike ${ui.forecastTarget.name}!` : 'Pick a foe in red',
        primary: true, enabled: !!ui.forecastTarget },
      { id: 'cancel-target', label: '←  Back', enabled: true },
      { id: 'wait', label: 'Wait (X)', enabled: true },
      { id: 'end-turn', label: `End Turn (E) · ${heroesLeft} left`, enabled: true },
    ];
    return;
  }
  if (unit && !unit.acted) {
    const canAttack = targetsFrom(b, unit).length > 0;
    const canHeal = unit.heal > 0 && healTargets(unit).length > 0;
    ui.actions = [
      { id: 'attack', label: canAttack ? '⚔ Attack (Q)' : '⚔ Attack — none in range', enabled: canAttack },
      { id: 'ability', label: unit.cooldown > 0 ? `★ ${unit.ability} (${unit.cooldown})` : `★ ${unit.ability} (F)`,
        enabled: canAttack && unit.cooldown === 0 },
      ...(unit.heal > 0
        ? [{ id: 'heal', label: canHeal ? `✚ Heal ${unit.heal} (R)` : '✚ Heal — nobody hurt', enabled: canHeal }]
        : []),
      { id: 'wait', label: 'Wait (X)', enabled: true },
      { id: 'end-turn', label: `End Turn (E) · ${heroesLeft} left`, primary: true, enabled: true },
      { id: 'danger', label: ui.showDanger ? '◆ Danger Zone ON (V)' : '◇ Danger Zone (V)', enabled: true },
    ];
    return;
  }
  ui.actions = [
    { id: 'next-hero', label: 'Tab · Next Hero', enabled: heroesLeft > 0 },
    { id: 'end-turn', label: `End Turn (E) · ${heroesLeft} left`, primary: true, enabled: true },
    { id: 'danger', label: ui.showDanger ? '◆ Danger Zone ON (V)' : '◇ Danger Zone (V)', enabled: true },
    { id: 'pause', label: '❚❚ Pause (Esc)', enabled: true },
  ];
}

// ---------- movement and combat animation ----------

async function animateMove(unit, path) {
  if (!path || path.length < 2) return;
  sfx.move();
  for (let i = 1; i < path.length; i++) {
    const from = path[i - 1], to = path[i];
    const steps = 7;
    for (let s = 1; s <= steps; s++) {
      unit.drawX = from.x + (to.x - from.x) * (s / steps);
      unit.drawY = from.y + (to.y - from.y) * (s / steps);
      await sleep(16);
    }
  }
  unit.x = path[path.length - 1].x;
  unit.y = path[path.length - 1].y;
  unit.drawX = unit.x;
  unit.drawY = unit.y;
}

async function animateLunge(attacker, defender) {
  const dx = Math.sign(defender.x - attacker.x) * 0.32;
  const dy = Math.sign(defender.y - attacker.y) * 0.32;
  attacker.drawX += dx; attacker.drawY += dy;
  await sleep(130);
  attacker.drawX -= dx; attacker.drawY -= dy;
  await sleep(90);
}

function awardXp(unit, amount) {
  if (gainXp(unit, amount)) {
    floaterAt(unit.x, unit.y, `LEVEL UP! ${unit.name} Lv${unit.level}`, '#ffe66d', 25);
    log(`${unit.name} reaches level ${unit.level}! +3 HP, +1 damage.`);
    sfx.levelUp();
  }
}

// One strike, forecast-identical math, with counterattack. Returns when the
// dust settles; callers check the battle outcome afterwards.
async function resolveStrike(attacker, defender, opts = {}) {
  const b = ui.battle;
  if (attacker.kind === 'archer' || attacker.kind === 'eel') sfx.bowShot();
  else if (attacker.kind === 'storm') sfx.spark();
  else sfx.swing();
  await animateLunge(attacker, defender);
  const result = rollStrike(b, attacker, defender, opts);
  if (attacker.side === 'hero') {
    b.shotsFired += 1;
    if (result.hit) b.shotsHit += 1;
  }
  if (!result.hit) {
    const why = result.coverNote ? `MISS — ${result.coverNote.split(' ')[0]} cover!` : 'MISS!';
    floaterAt(defender.x, defender.y, why, '#cfe4ec', 23);
    log(`${attacker.name} attacks ${defender.name}… ${result.coverNote ? 'the ' + result.coverNote.split(' ')[0] + ' cover saves them' : 'a clean miss'} (${result.hit}% to hit).`);
    sfx.miss();
    await sleep(340);
    return result;
  }
  defender.hp -= result.damage;
  ui.shake = Math.max(ui.shake, 0.55);
  floaterAt(defender.x, defender.y, `-${result.damage}`, defender.side === 'hero' ? '#ff8fa3' : '#ffe66d', 30);
  sfx.hit();
  log(`${attacker.name} hits ${defender.name} for ${result.damage} (${result.hit}% shot).`);
  if (opts.splash) {
    for (const other of living(b, defender.side)) {
      if (other.uid !== defender.uid && manhattan(other, defender) === 1) {
        other.hp -= opts.splash;
        floaterAt(other.x, other.y, `arc -${opts.splash}`, '#9be7ff', 20);
        log(`Chain Spark arcs to ${other.name} for ${opts.splash}.`);
        if (other.hp <= 0) await foeFalls(other, attacker);
      }
    }
  }
  if (defender.hp <= 0) {
    await foeFalls(defender, attacker);
    awardXp(attacker, 40);
    await sleep(260);
    return result;
  }
  if (opts.stun) {
    defender.stunned = true;
    floaterAt(defender.x, defender.y, 'STUNNED!', '#ffe66d', 22);
    log(`${defender.name} is stunned and will skip its next turn.`);
  }
  awardXp(attacker, 12);
  await sleep(300);
  // counterattack, exactly as the forecast promised
  if (result.counter && defender.hp > 0 && attacker.hp > 0) {
    await animateLunge(defender, attacker);
    if (Math.random() * 100 < result.counterHit) {
      attacker.hp -= result.counterDmg;
      floaterAt(attacker.x, attacker.y, `counter -${result.counterDmg}`,
        attacker.side === 'hero' ? '#ff8fa3' : '#ffe66d', 22);
      log(`${defender.name} counters ${attacker.name} for ${result.counterDmg}.`);
      sfx.hit();
      if (attacker.hp <= 0) await foeFalls(attacker, defender);
    } else {
      floaterAt(attacker.x, attacker.y, 'counter MISS', '#cfe4ec', 20);
      log(`${defender.name}'s counterattack misses.`);
      sfx.miss();
    }
    await sleep(300);
  }
  return result;
}

async function foeFalls(unit, killer) {
  floaterAt(unit.x, unit.y, unit.side === 'foe' ? `${unit.name} felled!` : `${unit.name} is down!`,
    unit.side === 'foe' ? '#57cc5e' : '#ef476f', 24);
  log(unit.side === 'foe'
    ? `${killer.name} fells the ${unit.name}!`
    : `${unit.name} is down — the tide drags them back.`);
  if (unit.side === 'foe') ui.battle.kills += 1;
  sfx.down();
  await sleep(240);
}

async function heroStrike(useAbility) {
  const unit = selected();
  const target = ui.forecastTarget;
  if (!unit || !target || busy) return;
  busy = true;
  refreshActions();
  const opts = useAbility ? abilityOpts(unit) : {};
  if (useAbility) {
    unit.cooldown = 3;
    log(`${unit.name} uses ${unit.ability}!`);
    floaterAt(unit.x, unit.y, `★ ${unit.ability}`, '#ffd166', 22);
  }
  ui.forecastTarget = null;
  ui.forecast = null;
  ui.confirmedTargetUid = null;
  await resolveStrike(unit, target, opts);
  busy = false;
  if (checkOutcome()) return;
  if (useAbility && unit.kind === 'scout' && unit.hp > 0) {
    // Slip Away: a second, shorter move after the strike
    ui.mode = 'bonusmove';
    ui.reach = reachableTiles(ui.battle, unit, 3);
    ui.rangeTiles = null;
    ui.hint = `${unit.name} slips away — click a blue tile (3 move) or Stay Here.`;
    refreshActions();
    return;
  }
  endHeroAction(unit);
}

async function heroHeal(target) {
  const unit = selected();
  if (!unit || busy) return;
  busy = true;
  refreshActions();
  const healed = Math.min(unit.heal, target.maxHp - target.hp);
  target.hp += healed;
  floaterAt(target.x, target.y, `+${healed} HP`, '#57cc5e', 27);
  log(`${unit.name}'s lantern mends ${target.name} for ${healed} HP.`);
  sfx.heal();
  awardXp(unit, 15);
  await sleep(420);
  busy = false;
  endHeroAction(unit);
}

function endHeroAction(unit) {
  unit.acted = true;
  const next = living(ui.battle, 'hero').find((h) => !h.acted);
  if (next) {
    selectHero(next);
    ui.hint = `${unit.name} done. ${next.name} is up — blue tiles move, red tiles strike.`;
  } else {
    clearSelection();
    ui.hint = 'All heroes have acted. Press End Turn (E) to face the tide-crew.';
    refreshActions();
  }
}

// ---------- enemy phase ----------

async function enemyPhase() {
  const b = ui.battle;
  b.phase = 'enemy';
  clearSelection();
  showBanner('ENEMY TURN', 'The tide-crew answers…');
  sfx.phaseEnemy();
  refreshActions();
  await sleep(950);
  for (const foe of living(b, 'foe')) {
    if (foe.hp <= 0) continue;
    if (checkOutcome()) return;
    ui.activeFoe = foe;
    if (foe.stunned) {
      foe.stunned = false;
      floaterAt(foe.x, foe.y, 'stunned — skips turn', '#ffe66d', 20);
      log(`The ${foe.name} is stunned and cannot move.`);
      await sleep(520);
      continue;
    }
    const plan = planFoeTurn(b, foe);
    if (plan.path && plan.path.length > 1) await animateMove(foe, plan.path);
    if (plan.hitLighthouse) {
      const light = findLighthouse(b);
      b.lighthouseHp -= foe.damage;
      ui.shake = Math.max(ui.shake, 0.7);
      floaterAt(light.x, light.y, `Light -${foe.damage}!`, '#ef476f', 26);
      log(`The ${foe.name} batters the lighthouse for ${foe.damage}! Light at ${Math.max(0, b.lighthouseHp)} HP.`);
      sfx.hit();
      await sleep(460);
    } else if (plan.target && plan.target.hp > 0) {
      await resolveStrike(foe, plan.target);
    } else {
      await sleep(200);
    }
    if (checkOutcome()) { ui.activeFoe = null; return; }
    await sleep(180);
  }
  ui.activeFoe = null;
  b.turn += 1;
  if (checkOutcome()) return;
  b.phase = 'player';
  for (const hero of living(b, 'hero')) {
    hero.acted = false;
    hero.moved = false;
    if (hero.cooldown > 0) hero.cooldown -= 1;
  }
  showBanner(`YOUR TURN — Turn ${b.turn}`,
    b.map.goal === 'defend' ? `Hold the light ${Math.max(0, b.map.defendTurns - b.turn + 1)} more turn(s)` : b.map.objective);
  sfx.phasePlayer();
  const first = living(b, 'hero')[0];
  if (first) selectHero(first);
  refreshActions();
}

async function endPlayerTurn() {
  if (busy || ui.battle.phase !== 'player') return;
  busy = true;
  await enemyPhase();
  busy = false;
  refreshActions();
}

// ---------- intents from input.js ----------

function beginTargeting(mode) {
  const unit = selected();
  if (!unit) return;
  ui.mode = mode;
  ui.reach = null;
  ui.path = null;
  ui.rangeTiles = tilesInRange(ui.battle, unit);
  ui.forecastTarget = null;
  ui.forecast = null;
  ui.confirmedTargetUid = null;
  ui.hint = mode === 'heal'
    ? `${unit.name}: click a wounded ally inside the green range to heal ${unit.heal}.`
    : `${unit.name}: click a foe in red range to read the forecast, click again to strike.`;
  sfx.select();
  refreshActions();
}

function setForecast(target) {
  const unit = selected();
  ui.forecastTarget = target;
  ui.forecast = forecast(ui.battle, unit, target,
    ui.mode === 'ability' ? abilityOpts(unit) : {});
  ui.hint = `Forecast ready — click ${target.name} again (or Enter / Strike) to commit. Esc backs out.`;
  refreshActions();
}

async function onTile(tile) {
  if (ui.screen !== 'battle' || busy || ui.battle.phase !== 'player') return;
  const b = ui.battle;
  const clicked = unitAt(b, tile.x, tile.y);
  const unit = selected();

  if (ui.mode === 'bonusmove' && unit) {
    if (ui.reach?.has(key(tile.x, tile.y)) && !(tile.x === unit.x && tile.y === unit.y)) {
      busy = true;
      await animateMove(unit, pathTo(ui.reach, tile.x, tile.y));
      busy = false;
      endHeroAction(unit);
    }
    return;
  }

  if ((ui.mode === 'target' || ui.mode === 'ability') && unit) {
    if (clicked && clicked.side === 'foe' &&
        targetsFrom(b, unit).some((t) => t.uid === clicked.uid)) {
      if (ui.confirmedTargetUid === clicked.uid) {
        await heroStrike(ui.mode === 'ability');
      } else {
        ui.confirmedTargetUid = clicked.uid;
        setForecast(clicked);
        sfx.select();
      }
    }
    return;
  }

  if (ui.mode === 'heal' && unit) {
    if (clicked && healTargets(unit).some((t) => t.uid === clicked.uid)) {
      await heroHeal(clicked);
    }
    return;
  }

  if (clicked && clicked.side === 'hero') {
    selectHero(clicked);
    return;
  }

  if (unit && !unit.acted && ui.mode === 'move' && ui.reach?.has(key(tile.x, tile.y))) {
    if (tile.x === unit.x && tile.y === unit.y) {
      unit.moved = true;
      selectHero(unit);
      return;
    }
    busy = true;
    ui.path = null;
    await animateMove(unit, pathTo(ui.reach, tile.x, tile.y));
    unit.moved = true;
    busy = false;
    selectHero(unit);
    const foes = targetsFrom(b, unit);
    ui.hint = foes.length
      ? `${unit.name} moved. ${foes.length} foe(s) in range — Attack or ★ ${unit.ability}.`
      : `${unit.name} moved. No foe in range — Wait, or pick another hero.`;
    return;
  }

  if (unit && !unit.acted && clicked && clicked.side === 'foe' &&
      targetsFrom(b, unit).some((t) => t.uid === clicked.uid)) {
    beginTargeting('target');
    ui.confirmedTargetUid = clicked.uid;
    setForecast(clicked);
    return;
  }

  if (clicked && clicked.side === 'foe') {
    ui.hoverUnit = clicked;
    ui.hint = `${clicked.name} — ${clicked.title}. HP ${clicked.hp}/${clicked.maxHp}, move ${clicked.move}, ` +
      `range ${clicked.minRange}–${clicked.maxRange}, damage ${clicked.damage}–${clicked.damage + 2}.`;
    return;
  }

  clearSelection();
  ui.hint = 'Pick a hero — blue-ringed, not yet acted. Tab cycles the crew.';
  refreshActions();
}

function onHover() {
  if (!ui.battle || ui.screen !== 'battle') return;
  const tile = ui.hover;
  ui.hoverUnit = tile ? unitAt(ui.battle, tile.x, tile.y) : null;
  const unit = selected();
  ui.path = null;
  if (unit && (ui.mode === 'move' || ui.mode === 'bonusmove') && tile &&
      ui.reach?.has(key(tile.x, tile.y))) {
    ui.path = pathTo(ui.reach, tile.x, tile.y);
  }
  if (unit && (ui.mode === 'target' || ui.mode === 'ability') && ui.hoverUnit &&
      ui.hoverUnit.side === 'foe' &&
      targetsFrom(ui.battle, unit).some((t) => t.uid === ui.hoverUnit.uid) &&
      ui.confirmedTargetUid !== ui.hoverUnit.uid) {
    ui.forecastTarget = ui.hoverUnit;
    ui.forecast = forecast(ui.battle, unit, ui.hoverUnit,
      ui.mode === 'ability' ? abilityOpts(unit) : {});
    refreshActions();
  }
}

function onConfirm() {
  if (ui.screen === 'title') { onAction('start'); return; }
  if (ui.screen === 'help') { onAction('back'); return; }
  if (ui.screen === 'pause') { onAction('resume'); return; }
  if (ui.screen === 'mapclear') { onAction('next-map'); return; }
  if (ui.screen === 'victory') { onAction('again'); return; }
  if (ui.screen === 'defeat') { onAction('retry'); return; }
  if (ui.screen !== 'battle' || busy) return;
  if ((ui.mode === 'target' || ui.mode === 'ability') && ui.forecastTarget) {
    ui.confirmedTargetUid = ui.forecastTarget.uid;
    heroStrike(ui.mode === 'ability');
    return;
  }
  if (ui.cursor) onTile(ui.cursor);
}

function onNextHero() {
  if (ui.screen !== 'battle' || busy || ui.battle.phase !== 'player') return;
  const ready = living(ui.battle, 'hero').filter((h) => !h.acted);
  if (!ready.length) return;
  const current = selected();
  const idx = ready.findIndex((h) => h.uid === current?.uid);
  selectHero(ready[(idx + 1) % ready.length]);
}

function onCancel() {
  if (ui.screen === 'help') { onAction('back'); return; }
  if (ui.screen === 'pause') { onAction('resume'); return; }
  if (ui.screen !== 'battle' || busy) return;
  if (ui.mode === 'target' || ui.mode === 'ability' || ui.mode === 'heal') {
    const unit = selected();
    if (unit) selectHero(unit);
    return;
  }
  if (ui.selectedUnit) {
    clearSelection();
    ui.hint = 'Pick a hero — blue-ringed, not yet acted. Tab cycles the crew.';
    refreshActions();
    sfx.cancel();
    return;
  }
  ui.screen = 'pause';
  ui.overlay = {
    icon: '❚❚', title: 'Paused',
    lines: [`${ui.battle.map.name} · Turn ${ui.battle.turn}. The lanterns wait for you.`],
    stats: ui.battle.map.objective,
  };
  refreshActions();
}

function onAction(id) {
  switch (id) {
    case 'start': case 'again': startCampaign(); break;
    case 'help':
      helpReturn = ui.screen === 'help' ? helpReturn : ui.screen;
      ui.screen = 'help';
      refreshActions();
      break;
    case 'back':
      ui.screen = helpReturn === 'help' ? 'title' : helpReturn;
      refreshActions();
      break;
    case 'pause':
      if (ui.screen === 'battle') { clearSelection(); onCancel(); }
      break;
    case 'resume':
      ui.screen = 'battle';
      refreshActions();
      break;
    case 'restart': case 'retry':
      savedHeroes = JSON.parse(JSON.stringify(mapStartSaved));
      startMap(ui.battle.mapIndex);
      break;
    case 'next-map': startMap(ui.battle.mapIndex + 1); break;
    case 'title':
      ui.screen = 'title';
      ui.battle = null;
      clearSelection();
      refreshActions();
      break;
    case 'mute': {
      const nowMuted = toggleMute();
      if (ui.battle) ui.hint = nowMuted ? 'Sound muted (M to unmute).' : 'Sound on.';
      break;
    }
    case 'danger':
      ui.showDanger = !ui.showDanger;
      if (ui.battle) {
        ui.hint = ui.showDanger
          ? 'Danger zone ON: purple tiles are where the tide-crew can strike next phase. V hides it.'
          : 'Danger zone off. Press V to see where foes can strike.';
      }
      refreshActions();
      break;
    case 'next-hero': onNextHero(); break;
    case 'attack': if (selected() && !busy) beginTargeting('target'); break;
    case 'ability': if (selected() && !busy && selected().cooldown === 0) beginTargeting('ability'); break;
    case 'heal': if (selected() && !busy) beginTargeting('heal'); break;
    case 'cancel-target': if (selected()) selectHero(selected()); break;
    case 'confirm-strike':
      if (ui.forecastTarget && !busy) heroStrike(ui.mode === 'ability');
      break;
    case 'wait': {
      const unit = selected();
      if (unit && !busy && ui.battle.phase === 'player') {
        log(`${unit.name} holds position.`);
        endHeroAction(unit);
      }
      break;
    }
    case 'end-turn':
      if (ui.screen === 'battle') endPlayerTurn();
      break;
    default: break;
  }
  void isMuted;
}

attachInput(canvas, ui, { onTile, onHover, onConfirm, onNextHero, onCancel, onAction });

// ---------- screenshot staging (?shot=…) ----------
// Real battle states arranged through the same code paths a player uses,
// so the hand-in screenshots show the game exactly as it plays.

function stageShot(name) {
  if (name === 'cover') {
    startCampaign();
    const b = ui.battle;
    b.turn = 2;
    const place = (id, x, y, hp) => {
      const u = b.units.find((unit) => unit.id === id);
      u.x = x; u.y = y; u.drawX = x; u.drawY = y;
      if (hp) u.hp = hp;
      return u;
    };
    place('sari', 5, 4);
    place('bimo', 6, 3, 24);
    const laras = place('laras', 4, 2); // on the signal hill: range 2-4
    place('tejo', 6, 5, 15);
    place('wraith', 7, 1, 9);
    place('stalker', 8, 5, 13);
    place('eel', 10, 2);
    b.units.find((u) => u.id === 'husk').hp = 18;
    b.log = ['Bimo holds the bridge approach.', 'Laras climbs the signal hill — range 2–4 now.'];
    selectHero(laras);
    const target = b.units.find((u) => u.id === 'wraith');
    ui.forecastTarget = target;
    ui.forecast = forecast(b, laras, target);
    ui.hint = 'Laras on the hill: blue = move, red = range 2–4, forecast vs the tide-wraith.';
    ui.banner = null; // screenshots show the board, not the phase banner
  } else if (name === 'forecast') {
    startCampaign();
    const b = ui.battle;
    b.turn = 3;
    const place = (id, x, y, hp) => {
      const u = b.units.find((unit) => unit.id === id);
      u.x = x; u.y = y; u.drawX = x; u.drawY = y;
      if (hp) u.hp = hp;
      return u;
    };
    const bimo = place('bimo', 7, 7, 22);
    place('sari', 5, 6);
    place('laras', 4, 7);
    place('tejo', 7, 5, 12);
    const husk = place('husk', 8, 7, 11);
    place('stalker', 9, 5, 7);
    b.log = ['Tejo slipped past the stalker.', 'Bimo squares up to the Brine Husk.'];
    bimo.moved = true;
    selectHero(bimo);
    beginTargeting('ability');
    ui.confirmedTargetUid = husk.uid;
    setForecast(husk);
    ui.hint = 'Shield Slam forecast: damage, hit chance and the counter — before you commit.';
    ui.banner = null;
  } else if (name === 'map3') {
    savedHeroes = {
      sari: { level: 3, xp: 10, hp: 24 }, bimo: { level: 3, xp: 20, hp: 33 },
      laras: { level: 2, xp: 30, hp: 19 }, tejo: { level: 3, xp: 5, hp: 23 },
      nara: { level: 2, xp: 15, hp: 18 },
    };
    campaignKills = 11;
    campaignTurns = 13;
    startMap(2);
    const b = ui.battle;
    b.turn = 4;
    const place = (id, x, y, hp) => {
      const u = b.units.find((unit) => unit.id === id);
      u.x = x; u.y = y; u.drawX = x; u.drawY = y;
      if (hp) u.hp = hp;
      return u;
    };
    place('sari', 4, 6, 20);
    place('bimo', 5, 5, 28);
    place('laras', 3, 6, 15);
    place('tejo', 6, 6, 17);
    const nara = place('nara', 7, 6);
    place('captain', 6, 4, 26);
    const target = place('wraith', 6, 5, 8);
    b.log = ['The sunken bell tolls below the bridge.', 'Nara calls the storm down on the channel.'];
    selectHero(nara);
    beginTargeting('ability');
    ui.confirmedTargetUid = target.uid;
    setForecast(target);
    ui.hint = 'Map 3: drop the Drowned Captain. Nara\'s Chain Spark arcs to neighbours.';
    ui.banner = null;
  } else if (name === 'victory') {
    savedHeroes = {
      sari: { level: 4, xp: 0, hp: 27 }, bimo: { level: 4, xp: 0, hp: 36 },
      laras: { level: 3, xp: 0, hp: 21 }, tejo: { level: 3, xp: 0, hp: 22 },
      nara: { level: 3, xp: 0, hp: 20 },
    };
    campaignKills = 19;
    campaignTurns = 17;
    startMap(2);
    const b = ui.battle;
    b.turn = 6;
    b.kills = 6;
    b.shotsFired = 21;
    b.shotsHit = 17;
    for (const foe of living(b, 'foe')) if (foe.boss) foe.hp = 0;
    ui.banner = null;
    finishBattle('victory');
  }
  refreshActions();
}

const shot = new URLSearchParams(location.search).get('shot');
if (shot) stageShot(shot);
else refreshActions();

// A small handle for local smoke tests; not used by the game itself.
window.__emberfall = { ui, onAction, onTile, startCampaign, stageShot, isBusy: () => busy };

// ---------- frame loop ----------

let lastFrame = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastFrame) / 1000);
  lastFrame = now;
  ui.time += dt;
  if (ui.banner) {
    ui.banner.t += dt;
    if (ui.banner.t > 2.1) ui.banner = null;
  }
  for (const f of ui.floaters) f.t += dt;
  ui.floaters = ui.floaters.filter((f) => f.t < 1.5);
  ui.shake = Math.max(0, ui.shake - dt * 1.8);
  draw(ctx, ui);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

void COLS; void ROWS;
