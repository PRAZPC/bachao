import { loadIntroPhoto } from './loadIntroPhoto';

import { entryColors } from '../../app/config/entryTheme';

export type IntroSlide = {
  title: string;
  description: string;
  image: number;
  corners: readonly [number, number, number, number];
  layers: readonly [string, string];
  badge: {
    title: string;
    detail: string;
    color: string;
    path: string;
    upperRight?: boolean;
  };
};

export const introSlides: readonly IntroSlide[] = [
  {
    title: 'Help is one hold away.',
    description: 'Report an emergency in seconds. Bachau shares your location and finds a nearby guardian.',
    image: require('../../assets/images/onboarding/help.jpg'),
    corners: [190, 190, 34, 34],
    layers: ['#F7D2C4', '#FBE9C9'],
    badge: {
      title: 'Report sent',
      detail: 'Help is being found',
      color: entryColors.red,
      path: 'M12 3 2 20h20L12 3zM12 10v4M12 17v.5',
    },
  },
  {
    title: 'Neighbours who show up.',
    description: 'Trained guardians and volunteers near you see your report and respond.',
    image: require('../../assets/images/onboarding/guardian.jpg'),
    corners: [40, 190, 40, 190],
    layers: ['#CDE8DB', '#F7D2C4'],
    badge: {
      title: 'Arjun accepted',
      detail: '6 min away',
      color: entryColors.teal,
      path: 'M5 12l5 5L20 7',
      upperRight: true,
    },
  },
  {
    title: 'Works even offline.',
    description: 'No signal? Bachau prepares an SMS report so you can still reach help.',
    image: require('../../assets/images/onboarding/phone-offline.jpg'),
    corners: [190, 40, 190, 40],
    layers: ['#DAD6F5', '#CDE3F3'],
    badge: {
      title: 'SMS ready',
      detail: 'No signal needed',
      color: entryColors.amber,
      path: 'M4 5h16v11H8l-4 4z',
    },
  },
];

export function preloadIntroPhotos() {
  for (const slide of introSlides) void loadIntroPhoto(slide.image);
}
