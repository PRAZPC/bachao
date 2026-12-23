import { keepGuestReview, takeGuestReview } from '../../app/services/guestReviewDraft';

const draft = { category: 'medical', problem: 'heart-attack', note: 'Test note', details: ['Awake'] };

test('only the corresponding sign-in can take a guest draft, and it can do so once', () => {
  const details = [...draft.details];
  const id = keepGuestReview({ ...draft, details });
  details.push('Bleeding');
  expect(takeGuestReview('another-sign-in')).toBeUndefined();
  expect(takeGuestReview(id)).toEqual(draft);
  expect(takeGuestReview(id)).toBeUndefined();
});

test('a newer guest sign-in replaces the earlier pending draft', () => {
  const earlier = keepGuestReview(draft);
  const latest = keepGuestReview({ ...draft, note: '' });
  expect(takeGuestReview(earlier)).toBeUndefined();
  expect(takeGuestReview(latest)?.note).toBe('');
});
