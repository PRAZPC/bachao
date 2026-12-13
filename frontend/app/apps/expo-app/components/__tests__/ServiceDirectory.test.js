import { nearbyPlaces, photoForPlace, reportCategoryForService, serviceFilters } from '../services/serviceDirectory';
import { demoServicePlaces } from '../services/demoServicePlaces';

test('ranks offline public listings by distance within the directory search radius', () => {
  const ratnaPark = { latitude: 27.705, longitude: 85.315 };
  const results = nearbyPlaces(ratnaPark);
  expect(results.length).toBeGreaterThan(0);
  expect(results.map(place => place.distance)).toEqual(results.map(place => place.distance).sort((a, b) => a - b));
  expect(results.every(place => place.distance <= 3 && serviceFilters.includes(place.category))).toBe(true);
  expect(nearbyPlaces({ latitude: 0, longitude: 0 })).toEqual([]);
});

test('uses the existing emergency categories for a report started from Services', () => {
  expect(reportCategoryForService('Hospitals').key).toBe('medical');
  expect(reportCategoryForService('Pharmacy').key).toBe('medical');
  expect(reportCategoryForService('Police').key).toBe('crime');
  expect(reportCategoryForService('Fire').key).toBe('fire');
});

test('every sample listing has its matching image from the Services design', () => {
  for (const filter of serviceFilters) {
    for (const entry of demoServicePlaces(filter)) expect(photoForPlace(entry.name)).toBeDefined();
  }
});
