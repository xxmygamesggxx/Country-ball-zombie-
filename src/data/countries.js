// Country registry. Every faction/civilian look is driven from here so future campaigns only add data.
export const COUNTRIES = {
  norway: {
    id: 'norway', name: 'Norway', flag: 'norway', capital: 'Oslo',
    police: { name: 'Politiet', vest: 0x161c26, trim: 0xd8dde4, cap: 0x10141a, band: 'checker' },
    army: { name: 'Hæren', camo: 0x55603e, helmet: 0x4d5636, accent: 0xba0c2f, pattern: 'm98' },
    names: {
      first: ['Ingrid', 'Lars', 'Sigrid', 'Ole', 'Kari', 'Magnus', 'Nora', 'Henrik', 'Astrid', 'Jonas', 'Silje', 'Erik', 'Maja', 'Even', 'Tuva', 'Sindre'],
      last: ['Berg', 'Hansen', 'Johansen', 'Olsen', 'Larsen', 'Andersen', 'Pedersen', 'Nilsen', 'Haugen', 'Bakken', 'Dahl', 'Lie', 'Moen', 'Strand', 'Solberg', 'Vik'],
    },
  },
  sweden: { id: 'sweden', name: 'Sweden', flag: 'sweden', capital: 'Stockholm', police: { vest: 0x1d2a44, trim: 0xf2c200, cap: 0x14213a }, army: { name: 'Armén', camo: 0x4a5a3a, helmet: 0x3f4d31, accent: 0x006aa7, pattern: 'm90' }, names: { first: ['Elsa', 'Oskar', 'Linnea', 'Viktor', 'Saga', 'Axel', 'Ebba', 'Hugo'], last: ['Lindqvist', 'Nyberg', 'Andersson', 'Karlsson', 'Eriksson', 'Holm', 'Sjöberg', 'Lund'] } },
  denmark: { id: 'denmark', name: 'Denmark', flag: 'denmark', capital: 'Copenhagen', police: { vest: 0x1a2236, trim: 0xe4e4e4, cap: 0x111827 }, army: { name: 'Hæren', camo: 0x5d6a3f, helmet: 0x4f5a34, accent: 0xc8102e, pattern: 'm84' }, names: { first: ['Freja', 'Mads', 'Ida', 'Rasmus', 'Clara', 'Frederik', 'Sofie', 'Emil'], last: ['Jensen', 'Nielsen', 'Hansen', 'Madsen', 'Kristensen', 'Poulsen', 'Rasmussen', 'Holm'] } },
  finland: { id: 'finland', name: 'Finland', flag: 'finland', capital: 'Helsinki', police: { vest: 0x1c2740, trim: 0xd6dbe3, cap: 0x121a2c }, army: { name: 'Maavoimat', camo: 0x67704c, helmet: 0x5a6142, accent: 0x002f6c, pattern: 'm05', winter: 0xe7ebee }, names: { first: ['Aino', 'Eero', 'Siiri', 'Juho', 'Venla', 'Lauri', 'Helmi', 'Onni'], last: ['Virtanen', 'Korhonen', 'Mäkinen', 'Nieminen', 'Heikkinen', 'Laine', 'Koskinen', 'Lehtonen'] } },
  germany: { id: 'germany', name: 'Germany', flag: 'germany', capital: 'Berlin', police: { vest: 0x1f2c4a, trim: 0xd2d2d2, cap: 0x1a2540 }, army: { name: 'Bundeswehr', camo: 0x535a3a, helmet: 0x484f33, accent: 0xffce00, pattern: 'flecktarn' }, names: { first: ['Lena', 'Jonas', 'Mia', 'Lukas', 'Hannah', 'Felix', 'Lea', 'Paul'], last: ['Müller', 'Schmidt', 'Schneider', 'Fischer', 'Weber', 'Wagner', 'Becker', 'Hoffmann'] } },
  iceland: { id: 'iceland', name: 'Iceland', flag: 'iceland', capital: 'Reykjavík', police: { vest: 0x14213d, trim: 0xd4d9e0, cap: 0x0e1729 }, army: { name: 'Landhelgisgæslan', camo: 0x1d2b46, helmet: 0x18223a, accent: 0xdc1e35, pattern: 'coastguard' }, names: { first: ['Guðrún', 'Jón', 'Sigríður', 'Ólafur', 'Katrín', 'Einar', 'Helga', 'Bjarni'], last: ['Jónsson', 'Sigurðsson', 'Guðmundsdóttir', 'Ólafsson', 'Magnúsdóttir', 'Einarsson', 'Kristjánsson', 'Stefánsdóttir'] } },
  uk: { id: 'uk', name: 'United Kingdom', flag: 'uk', capital: 'London', police: { vest: 0x161616, trim: 0xd9f20b, cap: 0x111111 }, army: { camo: 0x5f5a3e, helmet: 0x4f4b34 }, names: { first: ['Amelia', 'Oliver'], last: ['Smith', 'Jones'] } },
  france: { id: 'france', name: 'France', flag: 'france', capital: 'Paris', police: { vest: 0x1b2440, trim: 0xd5d5d5, cap: 0x141c33 }, army: { camo: 0x5c613f, helmet: 0x4e5336 }, names: { first: ['Chloé', 'Louis'], last: ['Martin', 'Bernard'] } },
  usa: { id: 'usa', name: 'United States', flag: 'usa', capital: 'Washington', police: { vest: 0x14203a, trim: 0xc9c9c9, cap: 0x0f1830 }, army: { camo: 0x6b6446, helmet: 0x5a5439 }, names: { first: ['Emma', 'Jack'], last: ['Miller', 'Davis'] } },
  poland: { id: 'poland', name: 'Poland', flag: 'poland', capital: 'Warsaw', police: { vest: 0x1d2742, trim: 0xd0d0d0, cap: 0x162036 }, army: { camo: 0x596040, helmet: 0x4c5236 }, names: { first: ['Zofia', 'Jakub'], last: ['Nowak', 'Kowalski'] } },
  italy: { id: 'italy', name: 'Italy', flag: 'italy', capital: 'Rome', police: { vest: 0x1a2340, trim: 0xd8d8d8, cap: 0x121a30 }, army: { camo: 0x5e6141, helmet: 0x4f5336 }, names: { first: ['Giulia', 'Marco'], last: ['Rossi', 'Russo'] } },
};

export function countryName(id) { return COUNTRIES[id]?.name ?? id; }
export function soldierName(country, i) {
  const n = (COUNTRIES[country] || COUNTRIES.norway).names;
  return `${n.first[(i * 7 + 3) % n.first.length][0]}. ${n.last[(i * 5 + (i >> 3)) % n.last.length]}`;
}
