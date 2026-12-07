// Campaign registry: the full worldwide arc (~100 campaigns). Phase 1 ships Campaign 1; every other
// entry is data only, so new campaigns plug in by adding a module with { META, createMap, Mission }.
import * as C01 from './norway/c01_first_response.js';

const R = (region, country, titles) => titles.map((t) => ({ region, country, title: t[0], location: t[1] }));

const PLAN = [
  ...R('Scandinavia — Patient Zero', 'norway', [['First Response', 'Oslo'], ['Blackfrost', 'Finnmark'], ['Harbour Evacuation', 'Bergen'], ['The Trondheim Line', 'Trondheim'], ['Fjord Convoy', 'Sognefjord'], ['Seed Vault', 'Svalbard']]),
  ...R('Scandinavia — Patient Zero', 'sweden', [['Bridges of Stockholm', 'Stockholm'], ['Port of No Return', 'Gothenburg'], ['Deep Mine', 'Kiruna'], ['Island Fortress', 'Gotland']]),
  ...R('Scandinavia — Patient Zero', 'denmark', [['Canal Siege', 'Copenhagen'], ['The Great Belt', 'Funen'], ['Jutland Retreat', 'Aarhus']]),
  ...R('Scandinavia — Patient Zero', 'finland', [['Winter Capital', 'Helsinki'], ['Lapland Rangers', 'Rovaniemi'], ['Archipelago', 'Åland']]),
  ...R('Scandinavia — Patient Zero', 'iceland', [['Airlift', 'Reykjavík']]),
  ...R('Western Europe', 'uk', [['Underground', 'London'], ['Thames Barrier', 'London'], ['Castle Rock', 'Edinburgh'], ['Shipyards', 'Belfast'], ['The Chunnel', 'Folkestone']]),
  ...R('Western Europe', 'germany', [['Quarantine Port', 'Hamburg'], ['The Wall Reborn', 'Berlin'], ['Rhine Crossing', 'Cologne'], ['Airport Lockdown', 'Munich'], ['Black Forest', 'Freiburg']]),
  ...R('Western Europe', 'netherlands', [['Breaking the Dikes', 'Rotterdam'], ['Canal Ring', 'Amsterdam']]),
  ...R('Western Europe', 'belgium', [['Emergency Summit', 'Brussels']]),
  ...R('Western Europe', 'france', [['Catacombs', 'Paris'], ['Beachhead', 'Normandy'], ['Metro Line', 'Lyon'], ['Exodus', 'Marseille'], ['Alpine Pass', 'Chamonix']]),
  ...R('Western Europe', 'ireland', [['Liffey Stand', 'Dublin']]),
  ...R('Southern Europe', 'spain', [['Plaza Mayor', 'Madrid'], ['Sagrada', 'Barcelona'], ['The Rock', 'Gibraltar']]),
  ...R('Southern Europe', 'portugal', [['Seven Hills', 'Lisbon']]),
  ...R('Southern Europe', 'italy', [['Colosseum', 'Rome'], ['Lagoon', 'Venice'], ['Fashion District', 'Milan'], ['Vesuvius', 'Naples']]),
  ...R('Southern Europe', 'switzerland', [['Alpine Bunker', 'Bern']]),
  ...R('Southern Europe', 'greece', [['Acropolis', 'Athens']]),
  ...R('Central & Eastern Europe', 'austria', [['Ringstrasse', 'Vienna']]),
  ...R('Central & Eastern Europe', 'poland', [['Old Town Barricades', 'Warsaw'], ['Shipyard Strike', 'Gdańsk'], ['Salt Mine', 'Kraków']]),
  ...R('Central & Eastern Europe', 'ukraine', [['Dnipro Bridges', 'Kyiv'], ['Potemkin Steps', 'Odesa']]),
  ...R('Central & Eastern Europe', 'estonia', [['Baltic Gate', 'Tallinn']]),
  ...R('Central & Eastern Europe', 'hungary', [['Chain Bridge', 'Budapest']]),
  ...R('Central & Eastern Europe', 'turkey', [['Bosphorus', 'Istanbul']]),
  ...R('Central & Eastern Europe', 'russia', [['Arctic Port', 'Murmansk'], ['White Nights', 'St Petersburg'], ['Ring Road', 'Moscow']]),
  ...R('Africa', 'egypt', [['Nile Barrier', 'Cairo']]),
  ...R('Africa', 'nigeria', [['Megacity', 'Lagos']]),
  ...R('Africa', 'south_africa', [['Table Mountain', 'Cape Town']]),
  ...R('Asia', 'india', [['Monsoon', 'Mumbai'], ['Red Fort', 'Delhi']]),
  ...R('Asia', 'china', [['The Bund', 'Shanghai'], ['Forbidden City', 'Beijing'], ['Harbour Lights', 'Hong Kong']]),
  ...R('Asia', 'japan', [['Shibuya Crossing', 'Tokyo'], ['Castle Moat', 'Osaka'], ['Snow Country', 'Hokkaido']]),
  ...R('Asia', 'south_korea', [['Han River', 'Seoul'], ['Last Train', 'Busan']]),
  ...R('Oceania', 'australia', [['Harbour Bridge', 'Sydney'], ['The Outback', 'Alice Springs'], ['Western Front', 'Perth']]),
  ...R('The Americas', 'usa', [['Times Square', 'New York'], ['Capitol', 'Washington'], ['The Loop', 'Chicago'], ['Lone Star', 'Houston'], ['Freeway', 'Los Angeles'], ['Pipeline', 'Alaska'], ['Hurricane Season', 'Miami'], ['Sound', 'Seattle'], ['The Strip', 'Las Vegas'], ['Area Zero', 'Nevada']]),
  ...R('The Americas', 'canada', [['Tower', 'Toronto'], ['Rain City', 'Vancouver'], ['Arctic Patrol', 'Nunavut']]),
  ...R('The Americas', 'mexico', [['Zócalo', 'Mexico City']]),
  ...R('The Americas', 'brazil', [['Carnival', 'Rio de Janeiro'], ['Green Hell', 'Amazon']]),
  ...R('The Americas', 'argentina', [['Tango District', 'Buenos Aires']]),
  ...R('Global Alliance — Endgame', 'allied', [['North Atlantic Convoy', 'Atlantic'], ['Strait of Gibraltar', 'Mediterranean'], ['Suez Line', 'Egypt'], ['Siberian Front', 'Siberia'], ['Ice Station', 'Antarctica'], ['Return to Blackfrost', 'Finnmark'], ['The Source', 'Arctic Ice Shelf'], ['Last Stand', 'Oslo'], ['The Last Revival', 'Worldwide']]),
];

export const CAMPAIGNS = PLAN.map((p, i) => ({ number: i + 1, id: `c${String(i + 1).padStart(3, '0')}`, ...p, status: 'planned' }));

// Playable campaign modules (Phase 1)
const MODULES = { 1: { META: C01.META, createMap: C01.createMap, Mission: C01.FirstResponse } };
CAMPAIGNS[0].status = 'available';
CAMPAIGNS[0].title = C01.META.title;

export function getCampaign(n) { return MODULES[n] ? { ...CAMPAIGNS[n - 1], ...MODULES[n] } : null; }
export function isPlayable(n) { return !!MODULES[n]; }
