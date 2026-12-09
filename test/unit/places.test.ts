import { expect, it } from "vitest";
import { places } from "../../app/domain/places.ts";
import { placesWording } from "../../app/domain/wording.ts";

// The places rule (A1), at the capacity's edges. The list shows it through placesWording; the booking page decides
// "full" with the same rule (B-09).
it.each([
  ["capacity 20, none taken", 20, 0, { full: false, left: 20 }, "20 left"],
  ["capacity 4, capacity - 1 taken", 4, 3, { full: false, left: 1 }, "1 left"],
  ["capacity 4, capacity taken", 4, 4, { full: true }, "Full"],
  ["capacity 4, capacity + 1 taken", 4, 5, { full: true }, "Full"],
  ["capacity 4, capacity + 3 taken", 4, 7, { full: true }, "Full"],
  ["capacity 0, none taken", 0, 0, { full: true }, "Full"],
  ["capacity 0, one taken", 0, 1, { full: true }, "Full"],
])("A1: S-02.01.03 #2, #3: places left below the capacity, Full at it or above, never a negative number[%s]", (_case, capacity, taken, expected, words) => {
  expect(places(capacity, taken)).toEqual(expected);
  expect(placesWording(places(capacity, taken))).toBe(words);
});
