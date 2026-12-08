// Unit, weapon and zombie definitions. Adding a new unit type for a future campaign means adding an entry here.
//
// Weapons: `reserve` = rounds carried outside the magazine (Infinity = unlimited, e.g. police pistols in
// Campaign 1). `splash` makes a weapon explosive. `indirect` weapons (artillery, mortars) need a spotted
// target and can fire over buildings. `minRange` keeps heavy guns from firing at point-blank targets.
export const WEAPONS = {
  pistol: { id: 'pistol', name: 'P30 Pistol', range: 13, dmg: 20, rof: 0.5, acc: 0.74, mag: 15, reload: 1.5, noise: 24, model: 'pistol' },
  mp5: { id: 'mp5', name: 'MP5 SMG', range: 16, dmg: 14, rof: 0.15, acc: 0.6, mag: 30, reload: 2.1, noise: 30, model: 'smg' },
  rifle: { id: 'rifle', name: 'Assault Rifle', range: 22, dmg: 30, rof: 0.26, acc: 0.8, mag: 30, reload: 2.3, noise: 36, model: 'rifle', reserve: 240 },
  lmg: { id: 'lmg', name: 'Light Machine Gun', range: 25, dmg: 24, rof: 0.1, acc: 0.55, mag: 100, reload: 4.5, noise: 42, model: 'lmg', reserve: 500 },
  dmr: { id: 'dmr', name: 'Marksman Rifle', range: 36, dmg: 62, rof: 0.95, acc: 0.9, mag: 10, reload: 2.6, noise: 40, model: 'rifle', reserve: 80 },
  smg_crew: { id: 'smg_crew', name: 'Personal Defence Weapon', range: 15, dmg: 16, rof: 0.16, acc: 0.6, mag: 30, reload: 2.2, noise: 28, model: 'smg', reserve: 90 },
  at4: { id: 'at4', name: 'Anti-armour Launcher', range: 30, dmg: 170, splash: 3.2, rof: 3.5, acc: 0.85, mag: 1, reload: 3.2, noise: 60, model: 'launcher', reserve: 5, cluster: 3 },
  tank_gun: { id: 'tank_gun', name: '120 mm Main Gun', range: 46, minRange: 6, dmg: 280, splash: 4.2, rof: 4.2, acc: 0.92, mag: 1, reload: 0, noise: 90, reserve: 39, cluster: 3, heavy: true },
  coax: { id: 'coax', name: 'Coaxial MG', range: 30, dmg: 24, rof: 0.1, acc: 0.6, mag: 200, reload: 5, noise: 40, reserve: 1800 },
  hmg: { id: 'hmg', name: '.50 Heavy MG', range: 34, dmg: 46, rof: 0.14, acc: 0.62, mag: 100, reload: 5, noise: 55, reserve: 900 },
  door_gun: { id: 'door_gun', name: 'Door Gun', range: 36, dmg: 32, rof: 0.1, acc: 0.5, mag: 200, reload: 4, noise: 45, reserve: 800 },
  autocannon: { id: 'autocannon', name: 'Autocannon', range: 40, dmg: 92, splash: 1.7, rof: 0.32, acc: 0.82, mag: 30, reload: 4.5, noise: 70, reserve: 270 },
  heli_gun: { id: 'heli_gun', name: 'Chin Cannon', range: 42, dmg: 60, splash: 1.2, rof: 0.12, acc: 0.55, mag: 150, reload: 3, noise: 60, reserve: 450 },
  heli_rockets: { id: 'heli_rockets', name: 'Rocket Pods', range: 48, dmg: 190, splash: 4.2, rof: 0.5, acc: 0.8, mag: 8, reload: 6, noise: 80, reserve: 24, cluster: 4, heavy: true },
  howitzer: { id: 'howitzer', name: '155 mm Howitzer', range: 170, minRange: 24, dmg: 300, splash: 7.5, rof: 7, acc: 1, scatter: 4, mag: 1, reload: 0, noise: 160, reserve: 59, indirect: true, cluster: 4, heavy: true },
  mortar: { id: 'mortar', name: '81 mm Mortar', range: 80, minRange: 10, dmg: 160, splash: 4.6, rof: 3.2, acc: 1, scatter: 3, mag: 1, reload: 0, noise: 70, reserve: 79, indirect: true, cluster: 3 },
};

// Infantry roles + support. `crew` is the number of soldiers a vehicle/weapon represents, so mission
// force totals (e.g. "Norway: 80 soldiers") count vehicle crews as well as infantry.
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
    id: 'army_rifleman', label: 'Rifleman', team: 'player', controllable: true,
    hp: 140, speed: 3.7, weapon: 'rifle', outfit: 'army', role: 'infantry', sight: 28,
  },
  machinegunner: { id: 'machinegunner', label: 'Machine Gunner', short: 'MG', team: 'player', controllable: true, hp: 150, speed: 3.2, weapon: 'lmg', outfit: 'army', gear: 'mg', role: 'infantry', sight: 28 },
  engineer: { id: 'engineer', label: 'Combat Engineer', short: 'ENG', team: 'player', controllable: true, hp: 140, speed: 3.6, weapon: 'rifle', outfit: 'army', gear: 'engineer', role: 'infantry', repair: 26, builder: true, demo: 2, sight: 26 },
  at_soldier: { id: 'at_soldier', label: 'Anti-armour Soldier', short: 'AT', team: 'player', controllable: true, hp: 140, speed: 3.5, weapons: ['rifle', 'at4'], outfit: 'army', gear: 'at', role: 'infantry', sight: 28 },
  medic: { id: 'medic', label: 'Combat Medic', short: 'MED', team: 'player', controllable: true, hp: 130, speed: 3.7, weapon: 'rifle', outfit: 'army', gear: 'medic', role: 'infantry', heal: 7, healR: 7, sight: 26 },
  recon: { id: 'recon', label: 'Reconnaissance Scout', short: 'REC', team: 'player', controllable: true, hp: 120, speed: 4.1, weapon: 'dmr', outfit: 'army', gear: 'recon', role: 'infantry', sight: 44 },
  officer: { id: 'officer', label: 'Officer', short: 'CO', team: 'player', controllable: true, commander: true, hp: 160, speed: 3.7, weapon: 'rifle', outfit: 'army', gear: 'officer', role: 'commander', sight: 32 },
  crewman: { id: 'crewman', label: 'Vehicle Crew', short: 'CRW', team: 'player', controllable: true, hp: 110, speed: 3.6, weapon: 'smg_crew', outfit: 'army', gear: 'crew', role: 'infantry', sight: 24 },

  // ---------- ground vehicles ----------
  mbt: { id: 'mbt', label: 'Main Battle Tank', short: 'MBT', vehicle: true, tracked: true, crush: true, team: 'player', controllable: true, hp: 2600, armor: 0.86, speed: 4.6, radius: 1.75, w: 3.7, d: 7.6, crew: 4, seats: 0, weapons: ['tank_gun', 'coax'], sight: 34, fuel: 700, model: 'mbt', smashes: true },
  ifv: { id: 'ifv', label: 'Infantry Fighting Vehicle', short: 'IFV', vehicle: true, tracked: true, crush: true, team: 'player', controllable: true, hp: 1500, armor: 0.76, speed: 5.6, radius: 1.55, w: 3.2, d: 6.6, crew: 3, seats: 6, weapons: ['autocannon', 'coax'], sight: 32, fuel: 700, model: 'ifv' },
  apc: { id: 'apc', label: 'Armoured Personnel Carrier', short: 'APC', vehicle: true, team: 'player', controllable: true, hp: 1150, armor: 0.7, speed: 6.4, radius: 1.45, w: 2.9, d: 7.2, crew: 2, seats: 8, weapons: ['hmg'], sight: 30, fuel: 800, model: 'apc' },
  armored_car: { id: 'armored_car', label: 'Armoured Car (roof MG)', short: 'MGV', vehicle: true, team: 'player', controllable: true, hp: 760, armor: 0.62, speed: 7.2, radius: 1.2, w: 2.4, d: 5.2, crew: 3, seats: 2, weapons: ['hmg'], sight: 32, fuel: 800, model: 'armored_car' },
  recon_vehicle: { id: 'recon_vehicle', label: 'Reconnaissance Vehicle', short: 'RCN', vehicle: true, team: 'player', controllable: true, hp: 650, armor: 0.55, speed: 8, radius: 1.15, w: 2.4, d: 4.8, crew: 3, seats: 1, weapons: ['hmg'], sight: 52, fuel: 900, model: 'recon_vehicle' },
  bv206: { id: 'bv206', label: 'Oversnow Carrier', short: 'BV', vehicle: true, tracked: true, team: 'player', controllable: true, hp: 760, armor: 0.5, speed: 6.2, radius: 1.3, w: 2.0, d: 7.4, crew: 2, seats: 8, weapons: ['hmg'], sight: 34, fuel: 900, model: 'bv206' },
  truck: { id: 'truck', label: 'Troop Transport', short: 'TRK', vehicle: true, team: 'player', controllable: true, hp: 620, armor: 0.35, speed: 6.6, radius: 1.4, w: 2.5, d: 7.0, crew: 1, seats: 12, weapons: [], sight: 22, fuel: 900, model: 'truck' },
  supply_truck: { id: 'supply_truck', label: 'Supply Truck', short: 'SUP', vehicle: true, team: 'player', controllable: true, hp: 620, armor: 0.35, speed: 6.2, radius: 1.4, w: 2.5, d: 7.0, crew: 1, seats: 0, weapons: [], sight: 22, fuel: 900, model: 'supply_truck', supplies: 11 },
  medevac: { id: 'medevac', label: 'Medical Evacuation Vehicle', short: 'MEDV', vehicle: true, team: 'player', controllable: true, hp: 720, armor: 0.5, speed: 6.6, radius: 1.35, w: 2.6, d: 6.4, crew: 2, seats: 4, weapons: [], sight: 22, fuel: 900, model: 'medevac', heal: 6, healR: 8 },
  engineer_vehicle: { id: 'engineer_vehicle', label: 'Engineering & Repair Vehicle', short: 'ENGV', vehicle: true, tracked: true, crush: true, team: 'player', controllable: true, hp: 1500, armor: 0.78, speed: 4.6, radius: 1.6, w: 3.4, d: 7.2, crew: 3, seats: 0, weapons: ['coax'], sight: 26, fuel: 700, model: 'engineer_vehicle', repair: 45, autoRepair: 8, smashes: true, builder: true },
  security_vehicle: { id: 'security_vehicle', label: 'Airport Security Vehicle', short: 'SEC', vehicle: true, team: 'player', controllable: true, hp: 600, armor: 0.45, speed: 7.4, radius: 1.15, w: 2.2, d: 5.0, crew: 2, seats: 3, weapons: ['hmg'], sight: 30, fuel: 900, model: 'security_vehicle' },
  artillery: { id: 'artillery', label: 'Self-propelled Howitzer', short: 'ART', vehicle: true, tracked: true, team: 'player', controllable: true, hp: 1350, armor: 0.7, speed: 3.4, radius: 1.7, w: 3.5, d: 7.6, crew: 6, seats: 0, weapons: ['howitzer'], sight: 20, fuel: 700, model: 'artillery', deployFire: true },
  mortar_team: { id: 'mortar_team', label: 'Mortar Team', short: 'MOR', vehicle: true, team: 'player', controllable: true, hp: 260, armor: 0.1, speed: 2.6, radius: 0.95, w: 1.6, d: 1.6, crew: 3, seats: 0, weapons: ['mortar'], sight: 22, model: 'mortar_team', deployFire: true, infantryLike: true },
  hmg_nest: { id: 'hmg_nest', label: 'Heavy MG Position', short: 'HMG', vehicle: true, static: true, team: 'player', controllable: true, hp: 950, armor: 0.6, speed: 0, radius: 1.15, w: 2.4, d: 2.4, crew: 3, seats: 0, weapons: ['hmg'], sight: 34, model: 'hmg_nest' },
  bunker: { id: 'bunker', label: 'Reinforced Bunker', short: 'BNK', vehicle: true, static: true, team: 'player', controllable: true, hp: 4400, armor: 0.82, speed: 0, radius: 2.4, w: 5.2, d: 4.4, crew: 6, seats: 6, garrisonFire: true, weapons: ['hmg', 'hmg'], sight: 36, model: 'bunker' },

  // ---------- aircraft ----------
  heli_attack: { id: 'heli_attack', label: 'Attack Helicopter', short: 'AH', vehicle: true, air: true, team: 'player', controllable: true, hp: 950, armor: 0.6, speed: 15, radius: 1.6, w: 3, d: 14, crew: 2, seats: 0, weapons: ['heli_gun', 'heli_rockets'], sight: 58, fuel: 520, model: 'heli_attack', alt: 11 },
  heli_transport: { id: 'heli_transport', label: 'Transport Helicopter', short: 'TH', vehicle: true, air: true, team: 'player', controllable: true, hp: 1050, armor: 0.55, speed: 12.5, radius: 2.0, w: 3.5, d: 16, crew: 3, seats: 10, weapons: ['door_gun'], sight: 44, fuel: 600, model: 'heli_transport', alt: 10, lands: true },
  heli_recon: { id: 'heli_recon', label: 'Reconnaissance Helicopter', short: 'RH', vehicle: true, air: true, team: 'player', controllable: true, hp: 620, armor: 0.45, speed: 17, radius: 1.4, w: 2.6, d: 11, crew: 2, seats: 0, weapons: ['door_gun'], sight: 80, fuel: 600, model: 'heli_recon', alt: 14 },

  // ---------- boats ----------
  boat_transport: { id: 'boat_transport', label: 'Assault / Transport Boat', short: 'BT', vehicle: true, naval: true, team: 'player', controllable: true, hp: 820, armor: 0.5, speed: 7.5, radius: 1.6, w: 3.6, d: 15, crew: 3, seats: 12, weapons: ['hmg'], sight: 34, fuel: 900, model: 'boat_transport' },
  boat_patrol: { id: 'boat_patrol', label: 'Patrol Boat', short: 'PB', vehicle: true, naval: true, team: 'player', controllable: true, hp: 950, armor: 0.55, speed: 9, radius: 1.7, w: 4, d: 18, crew: 4, seats: 0, weapons: ['autocannon', 'hmg'], sight: 40, fuel: 900, model: 'boat_patrol' },
  bus: { id: 'bus', label: 'Evacuation Bus', short: 'BUS', vehicle: true, team: 'player', controllable: false, hp: 820, armor: 0.3, speed: 6, radius: 1.4, w: 2.6, d: 11, crew: 1, seats: 0, weapons: [], sight: 20, fuel: 900, model: 'bus' },
  supply_boat: { id: 'supply_boat', label: 'Supply Vessel', short: 'SV', vehicle: true, naval: true, team: 'player', controllable: false, hp: 1400, armor: 0.4, speed: 4.8, radius: 2.4, w: 5, d: 22, crew: 4, seats: 0, weapons: [], sight: 24, model: 'supply_boat' },

  // ---------- civilians & non-combatants ----------
  civilian: {
    id: 'civilian', label: 'Civilian', team: 'civilian', controllable: false,
    hp: 55, speed: 3.9, weapon: null, outfit: 'civilian', role: 'civilian',
  },
  scientist: { id: 'scientist', label: 'Scientist', team: 'civilian', controllable: false, hp: 50, speed: 3.2, weapon: null, outfit: 'scientist' },
  miner: { id: 'miner', label: 'Miner', team: 'civilian', controllable: false, hp: 70, speed: 3.6, weapon: null, outfit: 'miner' },
  ranger: { id: 'ranger', label: 'Border Guard Ranger', team: 'civilian', controllable: false, hp: 90, speed: 3.8, weapon: null, outfit: 'army' },
  official: { id: 'official', label: 'Government Official', team: 'civilian', controllable: false, hp: 50, speed: 3.6, weapon: null, outfit: 'suit' },
};

export const INFANTRY_ROLES = ['army_rifleman', 'machinegunner', 'engineer', 'at_soldier', 'medic', 'recon', 'officer', 'crewman'];
export const isInfantry = (t) => !t.vehicle && t.controllable;
export const crewOf = (t) => (t.vehicle ? t.crew || 1 : 1);

// Country-specific names so every army is recognisable in the selection panel.
export const VEHICLE_NAMES = {
  norway: { mbt: 'Leopard 2A4NO', ifv: 'CV9030N', apc: 'XA-186 Sisu', armored_car: 'Dingo 2 (roof MG)', recon_vehicle: 'Recon Dingo', bv206: 'Bv206', truck: 'Scania troop truck', supply_truck: 'Scania supply truck', medevac: 'Sisu ambulance', engineer_vehicle: 'Wisent 2 engineer', artillery: 'K9 Vidar', mortar_team: '81 mm mortar', hmg_nest: '.50 HMG nest', bunker: 'Coastal bunker', heli_attack: 'Bell 412 gunship', heli_transport: 'NH90', heli_recon: 'Bell 412 recon', boat_transport: 'CB90', boat_patrol: 'Skjold-class', supply_boat: 'Supply vessel' },
  sweden: { mbt: 'Strv 122', ifv: 'CV9040', apc: 'Patgb 360', armored_car: 'Galten (roof MG)', recon_vehicle: 'Patgb recon', bv206: 'Bv 410', truck: 'Volvo FMX', supply_truck: 'Volvo supply truck', medevac: 'Patgb ambulance', engineer_vehicle: 'Ingbgv 120', artillery: 'Archer', mortar_team: '81 mm grk', hmg_nest: 'Ksp 58 nest', bunker: 'Bunker', heli_attack: 'Hkp 16 gunship', heli_transport: 'Hkp 16 Black Hawk', heli_recon: 'Hkp 15', boat_transport: 'Stridsbåt 90', boat_patrol: 'Visby-class', supply_boat: 'Supply vessel' },
  denmark: { mbt: 'Leopard 2A7DK', ifv: 'CV9035DK', apc: 'Piranha V', armored_car: 'Eagle V (roof MG)', recon_vehicle: 'Eagle recon', truck: 'Scania troop truck', supply_truck: 'Scania supply truck', medevac: 'Piranha ambulance', engineer_vehicle: 'Wisent engineer', artillery: 'CAESAR 8×8', mortar_team: '120 mm mortar', hmg_nest: '.50 HMG nest', bunker: 'Coastal bunker', heli_attack: 'AS550 Fennec', heli_transport: 'EH101 Merlin', heli_recon: 'AS550 recon', boat_transport: 'SB90', boat_patrol: 'Diana-class' },
  germany: { mbt: 'Leopard 2A6', ifv: 'Puma', apc: 'Boxer', armored_car: 'Dingo 2 (roof MG)', recon_vehicle: 'Fennek', truck: 'MAN HX troop truck', supply_truck: 'MAN HX supply truck', medevac: 'Boxer ambulance', engineer_vehicle: 'Kodiak', artillery: 'PzH 2000', mortar_team: '120 mm mortar', hmg_nest: 'MG3 nest', bunker: 'Bunker', heli_attack: 'Tiger', heli_transport: 'CH-53G', heli_recon: 'H145M' },
  finland: { mbt: 'Leopard 2A6FIN', ifv: 'CV9030FIN', apc: 'Patria AMV', armored_car: 'XA-180 (roof MG)', recon_vehicle: 'Patria recon', bv206: 'Bv206', truck: 'Sisu E13TP', supply_truck: 'Sisu supply truck', medevac: 'XA-180 ambulance', engineer_vehicle: 'Leopard 2R', artillery: 'K9 Moukari', mortar_team: '120 mm KRH', hmg_nest: 'NSV nest', bunker: 'Bunker', heli_attack: 'NH90 gunship', heli_transport: 'NH90', heli_recon: 'Hughes 500', boat_transport: 'Jehu U700', boat_patrol: 'Hamina-class', supply_boat: 'Supply vessel' },
  iceland: { security_vehicle: 'Airport security SUV', truck: 'Coast Guard truck', supply_truck: 'Airport supply truck', medevac: 'Ambulance', heli_transport: 'Coast Guard H225', hmg_nest: 'Coast Guard .50 position', boat_patrol: 'Þór-class' },
};
export function unitLabel(u) {
  return (u.type.vehicle && VEHICLE_NAMES[u.country]?.[u.typeId]) || u.type.label;
}

export const ZOMBIE_TYPES = {
  walker: { id: 'walker', label: 'Infected', hp: 70, speed: [2.0, 2.9], dmg: 9, attackCd: 1.05, reach: 0.55, sight: 12, barricadeDmg: 5 },
  runner: { id: 'runner', label: 'Runner', hp: 45, speed: [3.6, 4.2], dmg: 7, attackCd: 0.8, reach: 0.5, sight: 16, barricadeDmg: 3 },
  brute: { id: 'brute', label: 'Brute', hp: 320, speed: [1.6, 1.9], dmg: 22, attackCd: 1.6, reach: 0.8, sight: 10, barricadeDmg: 24, scale: 1.5 },
};
