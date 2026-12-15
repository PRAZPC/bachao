import { findHomeCategory, searchHomeProblems } from '../../app/data/homeEmergencies';

test('global emergency search matches problem titles instead of broad categories', () => {
  expect(searchHomeProblems(' fire ').map(problem => problem.title)).toEqual([
    'Vehicle on fire', 'House fire', 'Electrical fire',
  ]);
});

test('a category search puts its own matches first and can still surface other categories', () => {
  const fire = findHomeCategory('fire');
  expect(searchHomeProblems('fire', fire).map(problem => problem.title)).toEqual([
    'House fire', 'Electrical fire', 'Vehicle on fire',
  ]);
  expect(searchHomeProblems('', fire).map(problem => problem.title)).toEqual([
    'House fire', 'Gas leak', 'Electrical fire',
  ]);
});
