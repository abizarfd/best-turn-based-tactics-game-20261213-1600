// Emberfall Lighthouse — cast, creatures, terrain and the three campaign maps.
// One job: every number and name the rest of the game reads, in one place.

export const COLS = 12;
export const ROWS = 9;
export const TILE = 62;
export const BOARD_X = 24;
export const BOARD_Y = 86;
export const PANEL_X = 792;

export const TERRAIN = {
  '.': { name: 'Shore grass', moveCost: 1, cover: 0, note: 'Open ground.' },
  F: { name: 'Pine forest', moveCost: 2, cover: 25, note: 'Cover: attackers suffer -25 hit, -2 damage.' },
  H: { name: 'Signal hill', moveCost: 2, cover: 0, note: 'High ground: +1 range, +10 hit, +1 damage.' },
  M: { name: 'Salt marsh', moveCost: 3, cover: 10, note: 'Slow going (3 move), light cover -10 hit.' },
  W: { name: 'Deep water', moveCost: 99, cover: 0, note: 'Impassable.' },
  B: { name: 'Stone bridge', moveCost: 1, cover: 0, note: 'A dry crossing over the channel.' },
  L: { name: 'Emberfall Lighthouse', moveCost: 99, cover: 0, note: 'Defend the light. If it falls, the map is lost.' },
  R: { name: 'Reef rock', moveCost: 99, cover: 0, note: 'Impassable rock.' },
};

export const HEROES = [
  {
    id: 'sari', name: 'Sari', title: 'Lantern Keeper', kind: 'lantern',
    hp: 20, move: 4, minRange: 1, maxRange: 2, damage: 5, heal: 8,
    color: '#f2a541', dark: '#8a4b12', skin: '#c98a5e', hair: '#2b1c12',
    ability: 'Lantern Flare', abilityNote: '+3 damage and no counterattack. Cooldown 3 turns.',
    blurb: 'Keeps the Emberfall flame; mends friends with warm light.',
  },
  {
    id: 'bimo', name: 'Bimo', title: 'Breakwater Knight', kind: 'knight',
    hp: 30, move: 4, minRange: 1, maxRange: 1, damage: 8, heal: 0,
    color: '#3e7cb1', dark: '#1d3f5c', skin: '#a96f45', hair: '#14100c',
    ability: 'Shield Slam', abilityNote: '+2 damage and stuns: the foe skips its next turn. Cooldown 3.',
    blurb: 'A harbour wall with a shield. Nothing walks past Bimo twice.',
  },
  {
    id: 'laras', name: 'Laras', title: 'Reef Archer', kind: 'archer',
    hp: 18, move: 5, minRange: 2, maxRange: 3, damage: 7, heal: 0,
    color: '#4f9d69', dark: '#245c38', skin: '#d9a06b', hair: '#40260f',
    ability: 'Piercing Arrow', abilityNote: 'Ignores forest cover, +3 damage. Cooldown 3 turns.',
    blurb: 'Counts gulls for fun. Counts wraiths for work.',
  },
  {
    id: 'tejo', name: 'Tejo', title: 'Tide Scout', kind: 'scout',
    hp: 19, move: 6, minRange: 1, maxRange: 1, damage: 6, heal: 0,
    color: '#9b5de5', dark: '#552a86', skin: '#b57a4e', hair: '#0f0f14',
    ability: 'Slip Away', abilityNote: 'Strike, then move up to 3 extra tiles. Cooldown 3 turns.',
    blurb: 'Knows every sandbar by heart and every shortcut by foot.',
  },
  {
    id: 'nara', name: 'Nara', title: 'Storm Caller', kind: 'storm',
    hp: 17, move: 4, minRange: 1, maxRange: 2, damage: 8, heal: 0,
    color: '#00b4d8', dark: '#075a75', skin: '#8a5a3b', hair: '#e8e3d8',
    ability: 'Chain Spark', abilityNote: 'Lightning also arcs 3 damage to foes beside the target. Cooldown 3.',
    blurb: 'Arrives with the weather. The weather apologises afterwards.',
  },
];

export const FOES = {
  wraith: {
    name: 'Tide Wraith', title: 'drowned lantern-thief', kind: 'wraith',
    hp: 14, move: 4, minRange: 1, maxRange: 1, damage: 5,
    color: '#7fd8c9', dark: '#1f5f57',
    blurb: 'It still carries the lantern it stole a hundred years ago.',
  },
  husk: {
    name: 'Brine Husk', title: 'barnacled brute', kind: 'husk',
    hp: 24, move: 3, minRange: 1, maxRange: 1, damage: 7,
    color: '#5b8e7d', dark: '#27473c',
    blurb: 'Slow, salt-crusted, and very hard to argue with.',
  },
  stalker: {
    name: 'Kelp Stalker', title: 'fast ambusher', kind: 'stalker',
    hp: 13, move: 6, minRange: 1, maxRange: 1, damage: 6,
    color: '#386641', dark: '#17301e',
    blurb: 'You hear the kelp rustle one heartbeat too late.',
  },
  eel: {
    name: 'Spit Eel', title: 'ranged spitter', kind: 'eel',
    hp: 12, move: 4, minRange: 2, maxRange: 3, damage: 5,
    color: '#bc6c25', dark: '#6b3a10',
    blurb: 'Lobs burning brine from a safe, smug distance.',
  },
  captain: {
    name: 'Drowned Captain', title: 'keeper of the sunken bell', kind: 'captain',
    hp: 34, move: 4, minRange: 1, maxRange: 2, damage: 9,
    color: '#606c38', dark: '#2c3317',
    blurb: 'Ring his bell and every wreck on the reef answers.',
  },
};

// Map rows use TERRAIN keys. Hero and foe starts are [id-or-kind, x, y].
export const MAPS = [
  {
    name: 'Map 1 · Dawn at Breakwater Shoal',
    objective: 'Rout the tide-wraiths — defeat every foe.',
    goal: 'rout',
    intro: 'Dawn. Five shapes are stealing lanterns off the breakwater. Sari lights hers first.',
    rows: [
      '....FF...W..',
      '.F......FW..',
      '...HH...W.F.',
      '..F.....BB..',
      '....MM..W...',
      '.F..MM..W.F.',
      '...F....W...',
      '..HH..F.W..F',
      '....F...W...',
    ],
    heroes: [['sari', 1, 4], ['bimo', 2, 3], ['laras', 1, 6], ['tejo', 2, 5]],
    foes: [['wraith', 8, 1], ['wraith', 9, 4], ['stalker', 10, 6], ['eel', 10, 2], ['husk', 9, 7]],
  },
  {
    name: 'Map 2 · The Lighthouse Stairs',
    objective: 'Defend the lighthouse for 6 turns — or rout them all. Nara joins!',
    goal: 'defend',
    defendTurns: 6,
    lighthouseHp: 30,
    intro: 'The wraiths come for the light itself. Nara rides in on the storm to help.',
    rows: [
      '..FF....FF..',
      '.F...HH...F.',
      '....F..F....',
      '.MM......MM.',
      '....R.L.R...',
      '.F......F...',
      '...HH..HH...',
      '..F..MM..F..',
      '.....MM.....',
    ],
    heroes: [['sari', 4, 5], ['bimo', 5, 6], ['laras', 3, 6], ['tejo', 7, 5], ['nara', 8, 6]],
    foes: [['wraith', 1, 1], ['stalker', 10, 1], ['eel', 0, 4], ['wraith', 11, 4],
           ['husk', 5, 0], ['stalker', 6, 8], ['eel', 11, 7]],
  },
  {
    name: 'Map 3 · Captain of the Drowned Bell',
    objective: 'Defeat the Drowned Captain — his crew may still stand.',
    goal: 'boss',
    intro: 'Below the reef the sunken bell tolls. The Captain rises to collect his light.',
    rows: [
      '..F..WW..F..',
      '.F...WW...F.',
      '...HHBBHH...',
      '.F..WWWW..F.',
      '....W..W....',
      '.MM.W..W.MM.',
      '...F.BB.F...',
      '..HH....HH..',
      '....F..F....',
    ],
    heroes: [['sari', 4, 8], ['bimo', 5, 7], ['laras', 3, 7], ['tejo', 7, 8], ['nara', 8, 7]],
    foes: [['captain', 4, 1], ['husk', 4, 2], ['husk', 7, 2], ['eel', 2, 1],
           ['eel', 9, 1], ['stalker', 1, 4], ['stalker', 10, 4], ['wraith', 5, 4]],
  },
];

export const TITLE = 'Emberfall Lighthouse';
export const SUBTITLE = 'Sari, Bimo, Laras, Tejo & Nara vs. the Tide-Wraith Siege';
export const FEATURES = '5 named heroes · 3 maps · forest cover · hill range · forecast every shot';
