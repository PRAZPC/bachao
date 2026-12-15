import type { ImageSourcePropType } from 'react-native';
import { homeCategories } from '../../app/data/homeEmergencies';

export const serviceFilters = ['All', 'Hospitals', 'Police', 'Pharmacy', 'Fire'] as const;
export type ServiceFilter = typeof serviceFilters[number];
export type ServiceKind = Exclude<ServiceFilter, 'All'>;

export const callNow = [
  { name: 'Ambulance', number: '102', art: homeCategories[0].image, scale: 1.25 },
  { name: 'Police', number: '100', art: homeCategories[3].image, scale: 1.3 },
  { name: 'Fire', number: '101', art: homeCategories[2].image, scale: 1.3 },
] as const;

export const helplines = [
  { name: 'Traffic police', detail: 'Road accidents and blocked roads', number: '103' },
  { name: 'Tourist police', detail: 'Help for visitors, English spoken', number: '1144' },
  { name: 'Women and children', detail: 'Free helpline, 24 hours', number: '1145' },
  { name: 'Child helpline', detail: 'Report a child in danger', number: '1098' },
] as const;

export const firstAid = [
  { title: 'CPR', time: '2 min read', image: require('../../assets/images/services/firstaid-cpr.jpg') },
  { title: 'Bleeding', time: '1 min read', image: require('../../assets/images/services/firstaid-bleeding.jpg') },
  { title: 'Burns', time: '2 min read', image: require('../../assets/images/services/firstaid-burns.jpg') },
  { title: 'Choking', time: '1 min read', image: require('../../assets/images/services/firstaid-choking.jpg') },
] as const;

export const serviceArt: Record<ServiceKind, ImageSourcePropType> = {
  Hospitals: homeCategories[0].image,
  Police: homeCategories[3].image,
  Pharmacy: homeCategories[0].image,
  Fire: homeCategories[2].image,
};

const placePhotos: Record<string, ImageSourcePropType> = {
  'kathmandu model hospital': require('../../assets/images/services/place-hospital.jpg'),
  'patan hospital': require('../../assets/images/services/place-hospital-patan.webp'),
  'bir hospital': require('../../assets/images/services/place-hospital-bir.webp'),
  'thamel community clinic': require('../../assets/images/services/place-clinic.webp'),
  'thamel police post': require('../../assets/images/services/place-police-post.webp'),
  'durbar marg police': require('../../assets/images/services/place-police-station.webp'),
  'himal pharmacy': require('../../assets/images/services/place-pharmacy.webp'),
  'thamel medical hall': require('../../assets/images/services/place-pharmacy-2.webp'),
  'kathmandu fire station': require('../../assets/images/services/place-fire-station.webp'),
};

export function reportCategoryForService(kind: ServiceKind) {
  if (kind === 'Police') return homeCategories[3];
  if (kind === 'Fire') return homeCategories[2];
  return homeCategories[0];
}

export function photoForPlace(name: string) {
  const key = name.trim().toLowerCase();
  return Object.prototype.hasOwnProperty.call(placePhotos, key) ? placePhotos[key] : undefined;
}

const featuredPlaceholderNames: Record<ServiceKind, string> = {
  Hospitals: 'kathmandu model hospital',
  Police: 'thamel police post',
  Pharmacy: 'himal pharmacy',
  Fire: 'kathmandu fire station',
};

export function featuredPhotoForPlace(name: string, category: ServiceKind) {
  const photo = photoForPlace(name);
  return {
    source: photo ?? placePhotos[featuredPlaceholderNames[category]],
    isPlaceholder: photo === undefined,
  };
}

export type ServiceLocation = { latitude: number; longitude: number };

export type DirectoryPlace = {
  id: string; name: string; category: ServiceKind; latitude: number; longitude: number;
  phone?: string; alwaysOpen?: true;
};

function distanceKm(from: ServiceLocation, to: ServiceLocation) {
  const radians = Math.PI / 180;
  const h = Math.sin((to.latitude - from.latitude) * radians / 2) ** 2
    + Math.cos(from.latitude * radians) * Math.cos(to.latitude * radians)
    * Math.sin((to.longitude - from.longitude) * radians / 2) ** 2;
  return 12742 * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function nearbyPlaces(location: ServiceLocation) {
  const { places } = require('./nepalServicePlaces.json') as { places: DirectoryPlace[] };
  return places
    .filter(place => Math.abs(place.latitude - location.latitude) <= 0.028
      && Math.abs(place.longitude - location.longitude) <= 0.033)
    .map(place => ({ ...place, distance: distanceKm(location, place) }))
    .filter(place => place.distance <= 3)
    .sort((first, second) => first.distance - second.distance);
}

export type NearbyPlace = ReturnType<typeof nearbyPlaces>[number];

export function placeDetail(place: NearbyPlace) {
  const distance = place.distance < 0.1
    ? Math.max(10, Math.round(place.distance * 1000 / 10) * 10) + ' m'
    : place.distance.toFixed(1) + ' km';
  return distance + (place.alwaysOpen ? ' · Listed 24h' : '');
}
