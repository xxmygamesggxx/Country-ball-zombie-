// Country registry. Every faction/civilian look is driven from here so future campaigns only add data.
export const COUNTRIES = {
  norway: {
    id: 'norway', name: 'Norway', flag: 'norway', capital: 'Oslo',
    police: { name: 'Politiet', vest: 0x161c26, trim: 0xd8dde4, cap: 0x10141a, band: 'checker' },
    army: { name: 'Hæren', camo: 0x55603e, helmet: 0x4d5636 },
    names: {
      first: ['Ingrid', 'Lars', 'Sigrid', 'Ole', 'Kari', 'Magnus', 'Nora', 'Henrik', 'Astrid', 'Jonas', 'Silje', 'Erik', 'Maja', 'Even', 'Tuva', 'Sindre'],
      last: ['Berg', 'Hansen', 'Johansen', 'Olsen', 'Larsen', 'Andersen', 'Pedersen', 'Nilsen', 'Haugen', 'Bakken', 'Dahl', 'Lie', 'Moen', 'Strand', 'Solberg', 'Vik'],
    },
  },
  sweden: { id: 'sweden', name: 'Sweden', flag: 'sweden', capital: 'Stockholm', police: { vest: 0x1d2a44, trim: 0xf2c200, cap: 0x14213a }, army: { camo: 0x4f5a3c, helmet: 0x495235 }, names: { first: ['Elsa', 'Oskar'], last: ['Lindqvist', 'Nyberg'] } },
  denmark: { id: 'denmark', name: 'Denmark', flag: 'denmark', capital: 'Copenhagen', police: { vest: 0x1a2236, trim: 0xe4e4e4, cap: 0x111827 }, army: { camo: 0x58603f, helmet: 0x4b5236 }, names: { first: ['Freja', 'Mads'], last: ['Jensen', 'Nielsen'] } },
  finland: { id: 'finland', name: 'Finland', flag: 'finland', capital: 'Helsinki', police: { vest: 0x1c2740, trim: 0xd6dbe3, cap: 0x121a2c }, army: { camo: 0x5b6342, helmet: 0x4c5438 }, names: { first: ['Aino', 'Eero'], last: ['Virtanen', 'Korhonen'] } },
  germany: { id: 'germany', name: 'Germany', flag: 'germany', capital: 'Berlin', police: { vest: 0x1f2c4a, trim: 0xd2d2d2, cap: 0x1a2540 }, army: { camo: 0x5a5f40, helmet: 0x4d5237 }, names: { first: ['Lena', 'Jonas'], last: ['Müller', 'Schmidt'] } },
  uk: { id: 'uk', name: 'United Kingdom', flag: 'uk', capital: 'London', police: { vest: 0x161616, trim: 0xd9f20b, cap: 0x111111 }, army: { camo: 0x5f5a3e, helmet: 0x4f4b34 }, names: { first: ['Amelia', 'Oliver'], last: ['Smith', 'Jones'] } },
  france: { id: 'france', name: 'France', flag: 'france', capital: 'Paris', police: { vest: 0x1b2440, trim: 0xd5d5d5, cap: 0x141c33 }, army: { camo: 0x5c613f, helmet: 0x4e5336 }, names: { first: ['Chloé', 'Louis'], last: ['Martin', 'Bernard'] } },
  usa: { id: 'usa', name: 'United States', flag: 'usa', capital: 'Washington', police: { vest: 0x14203a, trim: 0xc9c9c9, cap: 0x0f1830 }, army: { camo: 0x6b6446, helmet: 0x5a5439 }, names: { first: ['Emma', 'Jack'], last: ['Miller', 'Davis'] } },
  poland: { id: 'poland', name: 'Poland', flag: 'poland', capital: 'Warsaw', police: { vest: 0x1d2742, trim: 0xd0d0d0, cap: 0x162036 }, army: { camo: 0x596040, helmet: 0x4c5236 }, names: { first: ['Zofia', 'Jakub'], last: ['Nowak', 'Kowalski'] } },
  italy: { id: 'italy', name: 'Italy', flag: 'italy', capital: 'Rome', police: { vest: 0x1a2340, trim: 0xd8d8d8, cap: 0x121a30 }, army: { camo: 0x5e6141, helmet: 0x4f5336 }, names: { first: ['Giulia', 'Marco'], last: ['Rossi', 'Russo'] } },
};

export function countryName(id) { return COUNTRIES[id]?.name ?? id; }
