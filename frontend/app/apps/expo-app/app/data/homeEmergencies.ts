import type { ImageSourcePropType } from 'react-native';

import type { EmergencyTypeId } from './emergencyData';

export const homeCategories = [
  { key: 'medical', title: 'Medical', type: 'medical', code: 'M', image: require('../../assets/images/home/emergency-medical.png'), tile: require('../../assets/images/home/tile-medical.webp') },
  { key: 'accident', title: 'Accident', type: 'medical', code: 'A', image: require('../../assets/images/home/emergency-accident.png'), tile: require('../../assets/images/home/tile-accident.webp') },
  { key: 'fire', title: 'Fire', type: 'fire', code: 'F', image: require('../../assets/images/home/emergency-fire.png'), tile: require('../../assets/images/home/tile-fire.webp') },
  { key: 'crime', title: 'Crime', type: 'police', code: 'P', image: require('../../assets/images/home/emergency-crime.png'), tile: require('../../assets/images/home/tile-crime.webp') },
  { key: 'disaster', title: 'Disaster', type: 'disaster', code: 'N', image: require('../../assets/images/home/emergency-disaster.png'), tile: require('../../assets/images/home/tile-disaster.webp') },
  { key: 'other', title: 'Other', type: 'guardian', code: 'G', image: require('../../assets/images/home/emergency-other.png'), tile: require('../../assets/images/home/tile-other.webp') },
] as const satisfies readonly {
  key: string; title: string; type: EmergencyTypeId; code: string; image: ImageSourcePropType; tile: ImageSourcePropType;
}[];

export type HomeCategory = typeof homeCategories[number];

type Problem = { key: string; title: string; category: HomeCategory['key']; subType: string; image?: ImageSourcePropType };

export const homeProblems: readonly Problem[] = [
  { key: 'heart-attack', title: 'Heart attack', category: 'medical', subType: 'medical.heart', image: require('../../assets/images/home/prob-heart-attack.png') },
  { key: 'severe-bleeding', title: 'Severe bleeding', category: 'medical', subType: 'medical.bleeding', image: require('../../assets/images/home/prob-severe-bleeding.png') },
  { key: 'unconscious', title: 'Someone is unconscious', category: 'medical', subType: 'medical.unconscious', image: require('../../assets/images/home/prob-unconscious.png') },
  { key: 'snake-bite', title: 'Snake bite', category: 'medical', subType: 'medical.snake_bite', image: require('../../assets/images/home/prob-snake-bite.png') },
  { key: 'fall', title: 'Fall or injury', category: 'medical', subType: 'medical.fall', image: require('../../assets/images/home/prob-fall.png') },
  { key: 'road-accident', title: 'Road accident', category: 'accident', subType: 'medical.accident', image: require('../../assets/images/home/prob-road-accident.png') },
  { key: 'vehicle-fire', title: 'Vehicle on fire', category: 'accident', subType: 'fire.vehicle_fire', image: require('../../assets/images/home/prob-vehicle-fire.png') },
  { key: 'motorbike-crash', title: 'Motorbike crash', category: 'accident', subType: 'medical.accident' },
  { key: 'house-fire', title: 'House fire', category: 'fire', subType: 'fire.house_fire', image: require('../../assets/images/home/prob-house-fire.png') },
  { key: 'gas-leak', title: 'Gas leak', category: 'fire', subType: 'fire.gas', image: require('../../assets/images/home/prob-gas-leak.png') },
  { key: 'electrical-fire', title: 'Electrical fire', category: 'fire', subType: 'fire.electrical' },
  { key: 'assault', title: 'Assault', category: 'crime', subType: 'police.assault', image: require('../../assets/images/home/prob-assault.png') },
  { key: 'robbery', title: 'Robbery', category: 'crime', subType: 'police.robbery', image: require('../../assets/images/home/prob-robbery.png') },
  { key: 'harassment', title: 'Harassment or threat', category: 'crime', subType: 'police.threat' },
  { key: 'flood', title: 'Flood', category: 'disaster', subType: 'disaster.flood', image: require('../../assets/images/home/prob-flood.png') },
  { key: 'earthquake', title: 'Earthquake', category: 'disaster', subType: 'disaster.earthquake', image: require('../../assets/images/home/prob-earthquake.png') },
  { key: 'landslide', title: 'Landslide', category: 'disaster', subType: 'disaster.landslide', image: require('../../assets/images/home/prob-landslide.png') },
  { key: 'building-collapse', title: 'Building collapse', category: 'disaster', subType: 'fire.building_collapse' },
  { key: 'missing-person', title: 'Missing person', category: 'other', subType: 'police.missing' },
  { key: 'lost-child', title: 'Lost child', category: 'other', subType: 'guardian.lost_child' },
  { key: 'stranded', title: 'Stranded and need help', category: 'other', subType: 'guardian.stranded' },
];

export type HomeProblem = typeof homeProblems[number];

export function findHomeCategory(key: unknown) {
  return homeCategories.find(category => category.key === key);
}

export function findHomeReport(categoryKey: unknown, problemKey: unknown) {
  const category = findHomeCategory(categoryKey);
  if (!category) return null;
  const problem = homeProblems.find(item => item.category === category.key && item.key === problemKey);
  return { category, problem };
}

export function searchHomeProblems(query: string, selected?: HomeCategory) {
  const search = query.trim().toLowerCase();
  const matches = (p: HomeProblem) => !search || p.title.toLowerCase().includes(search)
    || p.category.includes(search) || !!findHomeCategory(p.category)?.title.toLowerCase().includes(search);
  const first = homeProblems.filter(p => (!selected || p.category === selected.key) && matches(p));
  if (!selected || !search) return first;
  return first.concat(homeProblems.filter(p => p.category !== selected.key && matches(p)));
}
