// Difficulty presets. Every number here is a multiplier or absolute tuning value consumed by the sim.
export const DIFFICULTY = {
  easy: {
    id: 'easy', label: 'Recruit',
    zombieHp: 0.8, zombieDmg: 0.7, zombieSpeed: 0.92, waveSize: 0.7,
    infectChance: 0.06, prepTime: 600, reinforceTime: 240, reanimateDelay: 7,
  },
  normal: {
    id: 'normal', label: 'Officer',
    zombieHp: 0.88, zombieDmg: 0.75, zombieSpeed: 0.97, waveSize: 0.78,
    infectChance: 0.08, prepTime: 480, reinforceTime: 240, reanimateDelay: 6,
  },
  hard: {
    id: 'hard', label: 'Veteran',
    zombieHp: 1.2, zombieDmg: 1.3, zombieSpeed: 1.06, waveSize: 1.2,
    infectChance: 0.2, prepTime: 390, reinforceTime: 300, reanimateDelay: 4.5,
  },
};
