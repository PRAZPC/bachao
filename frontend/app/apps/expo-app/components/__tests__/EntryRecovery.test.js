import React from 'react';
import { Animated, StyleSheet } from 'react-native';
import { act, create } from 'react-test-renderer';
import { Asset } from 'expo-asset';
import { SignInEntrance } from '../auth/SignInEntrance';
import { loadIntroPhoto } from '../onboarding/loadIntroPhoto';

jest.mock('expo-asset', () => ({ Asset: { fromModule: jest.fn() } }));

afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
});

test('a stalled first photo releases the queue and shares its in-flight request', async () => {
  jest.useFakeTimers();
  Asset.fromModule.mockReturnValueOnce({ downloadAsync: () => new Promise(() => {}) })
    .mockReturnValueOnce({ localUri: 'file:///second.jpg' });
  const first = loadIntroPhoto(1);
  expect(loadIntroPhoto(1)).toBe(first);
  const second = loadIntroPhoto(2);
  await Promise.resolve();
  expect(Asset.fromModule).toHaveBeenCalledTimes(1);
  jest.advanceTimersByTime(4000);
  await expect(first).resolves.toBeNull();
  await expect(second).resolves.toBe('file:///second.jpg');
});

test.each([[590, undefined], [0, 250]])('sign-in clears stalled keyframes after delay %i', (delay, headerHeight) => {
  jest.useFakeTimers();
  let tree;
  act(() => {
    tree = create(<SignInEntrance active reduced={false} delay={delay} headerHeight={headerHeight}>
      <Field />
    </SignInEntrance>);
  });
  function Field() { return null; }
  const field = tree.root.findByType(Field);
  const style = () => StyleSheet.flatten(tree.root.findByType(SignInEntrance).children[0].props.style) || {};
  expect(style().animationName).toBeDefined();
  expect(style().opacity).toBeUndefined();
  expect(style().transform).toBeUndefined();
  act(() => jest.advanceTimersByTime(2000));
  expect(style().animationName).toBeUndefined();
  expect(tree.root.findByType(Field)).toBe(field);
  act(() => tree.unmount());
});

test('the badge entrance and its floating motion share the native driver', () => {
  const { OnboardingSlide } = require('../onboarding/OnboardingSlide');
  const { introSlides } = require('../onboarding/slides');
  const timing = jest.spyOn(Animated, 'timing');
  jest.useFakeTimers();
  let tree;
  act(() => {
    tree = create(<OnboardingSlide slide={introSlides[0]} width={375} top={97} imageHeight={320}
      animateEntrance reduceMotion={false} />);
  });
  const motions = timing.mock.calls.map(([, config]) => config).filter(c => [900, 2000].includes(c.duration));
  expect(motions.map(c => c.duration)).toEqual(expect.arrayContaining([900, 2000]));
  expect(motions.every(c => c.useNativeDriver)).toBe(true);
  act(() => tree.unmount());
});

jest.mock('../onboarding/IntroPhoto', () => ({ IntroPhoto: 'IntroPhoto' }));
jest.mock('../onboarding/BadgeGlass', () => ({ BadgeGlass: 'BadgeGlass' }));

test.each([[320, 568, 20, 0], [375, 667, 20, 0], [375, 812, 44, 34], [393, 852, 59, 34]])(
  'entry respects safe areas at %i by %i', (width, height, insetTop, insetBottom) => {
    const { introLayout, signInHeaderHeight } = require('../onboarding/entryLayout');
    const layout = introLayout(width, height, insetTop, insetBottom);
    expect(layout.top - 44).toBeGreaterThanOrEqual(insetTop);
    expect(layout.bottom).toBeGreaterThanOrEqual(insetBottom);
    expect(layout.imageHeight).toBeGreaterThanOrEqual(180);
    if (height >= 667) expect(layout.top + layout.bottom + layout.imageHeight + 297).toBeLessThanOrEqual(height);
    expect(signInHeaderHeight(height, Math.max(54, insetTop + 20))).toBeLessThanOrEqual(250);
  },
);
