// Unit, weapon and zombie definitions. Adding a new unit type for a future campaign means adding an entry here.
export const WEAPONS = {
  pistol: { id: 'pistol', name: 'P30 Pistol', range: 13, dmg: 20, rof: 0.5, acc: 0.74, mag: 15, reload: 1.5, noise: 24, model: 'pistol' },
  mp5: { id: 'mp5', name: 'MP5 SMG', range: 16, dmg: 14, rof: 0.15, acc: 0.6, mag: 30, reload: 2.1, noise: 30, model: 'smg' },
  rifle: { id: 'rifle', name: 'HK416 Rifle', range: 22, dmg: 30, rof: 0.26, acc: 0.8, mag: 30, reload: 2.3, noise: 36, model: 'rifle' },
  // Future: shotgun, lmg, sniper, tank cannon, artillery...
};

export const HUMAN_TYPES = {
  police_officer: {
    id: 'police_officer', label: 'Police Officer', team: 'player', controllable: true,
    hp: 100, speed: 3.6, weapon: 'pistol', outfit: 'police', role: 'officer',
  },
  police_smg: {
    id: 'police_smg', label: 'Police Officer (MP5)', team: 'player', controllable: true,
    hp: 100, speed: 3.5, weapon: 'mp5', outfit: 'police', role: 'officer',
  },
  police_sergeant: {
    id: 'police_sergeant', label: 'Police Sergeant', team: 'player', controllable: true, commander: true,
    hp: 125, speed: 3.6, weapon: 'mp5', outfit: 'police_sergeant', role: 'commander',
  },
  army_rifleman: {
    id: 'army_rifleman', label: 'Army Rifleman', team: 'player', controllable: true,
    hp: 140, speed: 3.7, weapon: 'rifle', outfit: 'army', role: 'infantry',
  },
  civilian: {
    id: 'civilian', label: 'Civilian', team: 'civilian', controllable: false,
    hp: 55, speed: 3.9, weapon: null, outfit: 'civilian', role: 'civilian',
  },
  // Cutscene-only actors (also valid sim units)
  scientist: { id: 'scientist', label: 'Scientist', team: 'civilian', controllable: false, hp: 50, speed: 3.2, weapon: null, outfit: 'scientist' },
};

export const ZOMBIE_TYPES = {
  walker: { id: 'walker', label: 'Infected', hp: 70, speed: [2.0, 2.9], dmg: 9, attackCd: 1.05, reach: 0.55, sight: 12, barricadeDmg: 5 },
  // Future zombie types: runner (fast/fragile), brute (tank), screamer (calls horde), spitter (ranged)...
  runner: { id: 'runner', label: 'Runner', hp: 45, speed: [3.6, 4.2], dmg: 7, attackCd: 0.8, reach: 0.5, sight: 16, barricadeDmg: 3 },
  brute: { id: 'brute', label: 'Brute', hp: 320, speed: [1.6, 1.9], dmg: 22, attackCd: 1.6, reach: 0.8, sight: 10, barricadeDmg: 24, scale: 1.5 },
};
