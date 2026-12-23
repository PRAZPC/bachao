import { makeRequestId } from './requestId';

export type GuestReviewDraft = {
  category: string;
  problem?: string;
  note: string;
  details: string[];
};

let pending: { id: string; draft: GuestReviewDraft } | undefined;

export function keepGuestReview(draft: GuestReviewDraft) {
  const id = makeRequestId();
  pending = { id, draft: { ...draft, details: [...draft.details] } };
  return id;
}

export function readGuestReview() {
  return pending?.draft;
}

export function discardGuestReview() {
  pending = undefined;
}

export function takeGuestReview(id: string) {
  if (pending?.id !== id) return;
  const { draft } = pending;
  pending = undefined;
  return draft;
}
