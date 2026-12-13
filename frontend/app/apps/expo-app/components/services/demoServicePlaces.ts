import type { ServiceFilter, ServiceKind } from './serviceDirectory';

type ExamplePlace = { name: string; category: ServiceKind; detail: string; phone: string };

const hospital: ExamplePlace = {
  name: 'Kathmandu Model Hospital', category: 'Hospitals', detail: '0.8 km · 4 min · Open 24h', phone: '102',
};
const clinic: ExamplePlace = {
  name: 'Thamel Community Clinic', category: 'Hospitals', detail: '0.5 km · Open till 20:00', phone: '102',
};
const policePost: ExamplePlace = {
  name: 'Thamel Police Post', category: 'Police', detail: '0.3 km · 2 min', phone: '100',
};
const pharmacy: ExamplePlace = {
  name: 'Himal Pharmacy', category: 'Pharmacy', detail: '0.4 km · Open till 22:00', phone: '102',
};

const examples: Record<ServiceFilter, ExamplePlace[]> = {
  All: [hospital, policePost, pharmacy, clinic],
  Hospitals: [
    hospital,
    { name: 'Patan Hospital', category: 'Hospitals', detail: '3.1 km · 12 min · Open 24h', phone: '102' },
    { name: 'Bir Hospital', category: 'Hospitals', detail: '2.6 km · 10 min · Open 24h', phone: '102' },
    clinic,
  ],
  Police: [
    { ...policePost, detail: '0.3 km · 2 min · Open 24h' },
    { name: 'Durbar Marg Police', category: 'Police', detail: '1.4 km · 6 min', phone: '100' },
  ],
  Pharmacy: [
    pharmacy,
    { name: 'Thamel Medical Hall', category: 'Pharmacy', detail: '0.6 km · 24h', phone: '102' },
  ],
  Fire: [{ name: 'Kathmandu Fire Station', category: 'Fire', detail: '1.9 km · 8 min · Open 24h', phone: '101' }],
};

export function demoServicePlaces(filter: ServiceFilter) {
  return examples[filter].map(place => ({ ...place, id: 'demo/' + place.name }));
}
