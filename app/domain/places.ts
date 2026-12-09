// The places rule (A1, S-02.01.03, B-09): how many places a seminar has left, and when it is full. The list and the
// booking page both decide "full" here, so they always agree.

/** A seminar's places: some left, or full. */
export type Places = { full: false; left: number } | { full: true };

/**
 * The places of a seminar with this capacity and this many live (not cancelled) bookings. It is full when the places
 * taken are equal to the capacity or more, so the number left is never 0 or negative.
 */
export function places(capacity: number, taken: number): Places {
  return taken >= capacity ? { full: true } : { full: false, left: capacity - taken };
}
