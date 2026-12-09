// The seed both targets restore before a run: legacy's setup/reset.php and the new application's db/test-seed.ts load
// the same people, seminars and bookings. All of it is test data. Specs reach it through e2e/fixtures.ts.
//
// The suite runs with one worker and the seed is restored only before the run, so every test uses accounts and
// seminars that no other test in the whole run changes in a way it depends on. The table below says which file and
// test uses what, and for what. Keep the allocations disjoint: read the table before choosing, and add your rows.
//
// Seminars are dated relative to the day of the run. "Presenting with Confidence" is tomorrow, so it closes at 17:00
// today: never use it where open or closed matters. "Introduction to Research Data Management" is today: always
// closed. Seminars 7, 14 and 30 days ahead are always open. "Ethics in Fieldwork" has capacity 4 and 4 live bookings.
//
// Wrong passwords: the new application also limits failed sign-ins per client (docs/differences.md row 4: 20 in 15
// minutes from one address in production). Every wrong password in the whole run counts against that one limit. The
// decision: ci/start-app.sh raises the new application's CLIENT_MAX_FAILURES for the suite's environment only (1000),
// and the production figure stays 20. Still type as few as a test needs and count them in the table. Total so far: 18.
//
// | File (e2e/…)                     | Test                    | Account / seminar                  | Use                                           |
// |----------------------------------|-------------------------|------------------------------------|-----------------------------------------------|
// | specs/frame/site-name.spec.ts    | S-01.03.01 #3           | nobody                             | reads the list's frame                         |
// | specs/sign-in.spec.ts            | S-01.01.01 #1a          | Anna Berg                          | signs in only (no change)                      |
// | specs/sign-in.spec.ts            | S-01.01.01 #2, #3       | Jamal Reid (only this test)        | 5 wrong passwords, 2 sign-ins; ends with count 0 |
// | specs/sign-in.spec.ts            | S-01.01.02 #1, #2       | Priya Shah                         | signs in only (no change)                      |
// | specs/sign-in.spec.ts            | S-01.01.03 #1, #2       | Oliver Brown (only this test)      | 5 wrong passwords + 1 refused: LOCKED all run  |
// | specs/sign-in.spec.ts            | S-01.01.03 #1, #2       | sem-2-e01-… (no account)           | 1 refused sign-in to an address with no account |
// | specs/sign-in.spec.ts            | S-01.01.04 #2           | Marek Nowak (only this test)       | 5 wrong passwords + 1 refused: LOCKED all run  |
// | specs/sign-in.spec.ts            | S-01.01.07 #2, #3       | Ruth Evans (only this test)        | signs in; books a place                        |
// | specs/sign-in.spec.ts            | S-01.01.07 #2, #3       | Open Access Publishing             | gains Ruth Evans's booking (1 place fewer)     |
// | specs/sign-out.spec.ts           | S-01.02.01 #1           | Anna Berg; Copyright for Teaching  | signs in and out; opens the booking page only  |
// | specs/page-frame.spec.ts         | S-01.03.02 #1a          | Anna Berg; Copyright for Teaching  | signs in and out; opens the booking page only  |
// | specs/page-frame.spec.ts         | S-01.03.03 #1           | Anna Berg; Copyright for Teaching  | signs in; opens the booking page only          |
// | specs/page-frame.spec.ts         | S-01.03.04 #1           | nobody                             | reads the sign-in page                         |
// | specs/seminar-list.spec.ts       | S-02.01.01 #1…#4        | nobody; Priya Shah                 | reads the list; signs in only                  |
// | specs/seminar-list.spec.ts       | S-02.01.02 #1a, #2      | nobody                             | reads the list                                 |
// | specs/seminar-list.spec.ts       | S-02.01.03 #2, #3       | Research Data Management, Presenting with Confidence, Ethics in Fieldwork | reads their places: needs the seed's counts on the first two (nobody may book them) |
// | specs/seminar-list.spec.ts       | S-02.01.03 #2, #3       | Helen Cho × Ethics in Fieldwork    | givenSeminarOverCapacity (see below)           |
// | specs/seminar-list.spec.ts       | S-02.01.03 #1, #4a      | Li Wei × Copyright for Teaching    | books, then cancels by the mail's link (counts relative to before) |
// | specs/booking.spec.ts            | S-02.02.01 #1a          | Anna Berg; Copyright for Teaching  | opens the booking as a visitor, then signs in and opens it; reads its places (relative) |
// | specs/booking.spec.ts            | S-02.02.02 #1a…#5, #2   | Anna Berg; Copyright for Teaching, Open Access Publishing | opens the booking pages only (needs their seed details) |
// | specs/booking.spec.ts            | S-02.02.03 #2, #3       | Anna Berg; Research Data Management | tries to book: closed, nothing made            |
// | specs/booking.spec.ts            | S-02.02.04 #1a, #3      | Anna Berg × Statistics Refresher   | refused: holds a seed booking (needs it live)  |
// | specs/booking.spec.ts            | S-02.02.04 #1a, #3      | David Mills × Statistics Refresher | books                                          |
// | specs/booking.spec.ts            | S-02.02.04 #2, S-03.01.03 #5 | Sarah Jones × Copyright for Teaching | books, cancels by the mail's link, books again |
// | specs/booking.spec.ts            | S-02.02.05 #1b, #2      | Li Wei × Ethics in Fieldwork       | refused (full) on the new target; on legacy it books (B-09) and leaves it over capacity: must be the first test of the run to touch the seminar |
// | specs/booking.spec.ts            | S-02.02.05 #1a, #3      | Helen Cho × Ethics in Fieldwork    | givenSeminarOverCapacity (see below)           |
// | specs/booking.spec.ts            | S-02.02.05 #1a, #3      | Fiona Grant × Ethics in Fieldwork; Anna Berg × Ethics | refused (full; already booked): nothing made |
// | specs/booking.spec.ts            | S-02.02.06 #5           | Helen Cho × Ethics in Fieldwork    | givenSeminarOverCapacity (see below)           |
// | specs/booking.spec.ts            | S-02.02.06 #5           | Fiona Grant × Ethics in Fieldwork  | refused (full): nothing made                   |
// | specs/booking.spec.ts            | S-02.02.08 #2, #4       | Tom Okafor × Statistics Refresher  | books (counts relative to before)              |
// | specs/confirmation-mail.spec.ts  | S-02.03.01 #1…#3       | Priya Shah × Statistics Refresher  | books; needs to be the only mail naming the seminar while it reads |
// | specs/confirmation-mail.spec.ts  | S-02.03.01 #5          | Anna Berg × Statistics Refresher; Fiona Grant × Ethics; Helen Cho × Ethics (given) | refused: nothing made |
// | specs/confirmation-mail.spec.ts  | S-02.03.02 #1…#4       | Helen Cho × Open Access Publishing | books                                          |
// | specs/confirmation-mail.spec.ts  | S-02.03.03 #4          | Sarah Jones × Open Access Publishing | books; opens the cancel link signed out; cancels nothing |
// | specs/cancelling.spec.ts         | S-03.01.01 #1           | Fiona Grant × Copyright for Teaching | books; cancels by the mail's link, signed out |
// | specs/cancelling.spec.ts         | S-03.01.01 #2           | Tom Okafor × Open Access Publishing; Anna Berg | Tom books; Anna, signed in, cancels it by Tom's link |
// | specs/cancelling.spec.ts         | S-03.01.02 #1…#3        | David Mills × Open Access Publishing | books; opens the link twice; cancels (counts relative to before) |
// | specs/cancelling.spec.ts         | S-03.01.03 #2…#4a       | Li Wei × Open Access Publishing    | books; cancels; reads that no mail follows (counts relative) |
// | specs/cancelling.spec.ts         | S-03.01.04 #1           | nobody                             | reads the list; opens a cancel address naming no booking |
// | specs/cancelling.spec.ts         | S-03.01.04 #2, #3       | Priya Shah × Copyright for Teaching | books; cancels in a second tab, confirms again in the first (counts relative) |
// | specs/cancelling.spec.ts         | QR-13a                  | Helen Cho × Copyright for Teaching | books; cancels; follows the link again (counts relative) |
// | specs/cancelling.spec.ts         | QR-23a                  | David Mills × Copyright for Teaching | books; cancels by the link, signed out (counts relative) |
// | checks/pages.ts (after the suite, new target only) | booking, full | Fiona Grant × Ethics in Fieldwork | refused (full): nothing made |
// | checks/pages.ts (after the suite, new target only) | booking, booked | Anna Berg × Copyright for Teaching, Open Access Publishing | books (one each check); the suite no longer reads them |
// | checks/pages.ts (after the suite, new target only) | cancel, question | Jamal Reid × Statistics Refresher, Open Access Publishing | books (one each check) and opens the link: the booking stays live |
// | checks/pages.ts (after the suite, new target only) | cancel, cancelled; cancel, not found | Jamal Reid × Copyright for Teaching | books and cancels by the mail's link (each check, each state); not found opens the cancelled link again |
// | checks/keyboard.spec.ts (after the suite, new target only) | QR-24 booking walk | Fiona Grant × Copyright for Teaching | books from the keyboard and leaves it live; nothing later reads it |
// | checks/keyboard.spec.ts (after the suite, new target only) | QR-24 cancelling walk | Jamal Reid × Copyright for Teaching | books and cancels by the mail's link, as the checks above |
//
// Over capacity: givenSeminarOverCapacity(Ethics in Fieldwork, Helen Cho) is called by four tests. The B-09 test in
// booking.spec.ts (S-02.02.05 #1b, #2) runs before all of them: its file sorts before every other file that uses the
// seminar, and it comes before the file's own givens. On legacy it books Li Wei's place (the B-09 defect it shows); the
// first given then finds the seminar over capacity already. Without it, the first given in a run books Helen Cho's place (legacy takes one booking more than the capacity, docs/differences.md row 5); the later ones
// are refused and leave it so. Ethics in Fieldwork then has 5 live bookings for the rest of the run: nobody may cancel
// one, and nobody may book it but Li Wei in the B-09 test and Helen Cho through that given. Anna Berg's seed bookings on Statistics Refresher and
// Ethics in Fieldwork must stay live. No test types a wrong password in E-02 or E-03.
//
// Cancelling (E-03): every test cancels only the booking it made itself, by the link of its own confirmation mail,
// and reads places relative to before; it books only seminars 7 or 30 days ahead and never cancels a seed booking.
//
// "Signs in only" changes nothing another test can see, so those accounts may be shared by tests that also only sign
// in or read. An account marked "only this test" must not be used anywhere else; "LOCKED all run" accounts cannot
// sign in for the rest of the run.

/** A seed account: the address it signs in with, its password and the name pages show for it. */
export type SeedAccount = { readonly address: string; readonly password: string; readonly name: string };

function account(address: string, password: string, name: string): SeedAccount {
  return { address, password, name };
}

/** Anna Berg's password stays out of the repository: it comes from STAFF_PASSWORD, as e2e/targets.json has it. */
function staffPassword(): string {
  const p = process.env.STAFF_PASSWORD;
  if (!p) throw new Error('setup: set STAFF_PASSWORD to the password of anna.berg@example.org');
  return p;
}

/** The seed's people (setup/reset.php; db/test-seed.ts). Ruth Evans's account is marked inactive. */
export const accounts = {
  annaBerg: { address: 'anna.berg@example.org', name: 'Anna Berg', get password() { return staffPassword(); } } as SeedAccount,
  tomOkafor: account('tom.okafor@example.org', 'Lagos1984', 'Tom Okafor'),
  priyaShah: account('priya.shah@example.org', 'bookworm', 'Priya Shah'),
  davidMills: account('david.mills@example.org', 'password1', 'David Mills'),
  helenCho: account('helen.cho@example.org', 'tulip5', 'Helen Cho'),
  marekNowak: account('marek.nowak@example.org', 'krakow99', 'Marek Nowak'),
  sarahJones: account('sarah.jones@example.org', 'Spring2019', 'Sarah Jones'),
  liWei: account('li.wei@example.org', 'quantum7', 'Li Wei'),
  fionaGrant: account('fiona.grant@example.org', 'fgrant01', 'Fiona Grant'),
  jamalReid: account('jamal.reid@example.org', 'reid1966', 'Jamal Reid'),
  /** Marked inactive in the seed. */
  ruthEvans: account('ruth.evans@example.org', 'evans123', 'Ruth Evans'),
  oliverBrown: account('oliver.brown@example.org', 'maps4ever', 'Oliver Brown'),
} as const;

/** The seed's seminar titles, with when each takes place relative to the day of the run. */
export const seminars = {
  /** 14 days ahead, capacity 20; booked by Anna Berg and Helen Cho. */
  statisticsRefresher: 'Statistics Refresher',
  /** 14 days ago, capacity 15; booked by Fiona Grant. */
  writingGrantProposals: 'Writing Grant Proposals',
  /** 7 days ahead, capacity 4, full: booked by Anna Berg, Tom Okafor, Priya Shah and David Mills. */
  ethicsInFieldwork: 'Ethics in Fieldwork',
  /** Today: always closed; capacity 25; booked by Sarah Jones and Li Wei. */
  researchDataManagement: 'Introduction to Research Data Management',
  /** 2 days ago, capacity 12; booked by Tom Okafor (Marek Nowak's booking is cancelled). */
  spreadsheetBasics: 'Spreadsheet Basics',
  /** Tomorrow: closes at 17:00 today, so never use it where open or closed matters. */
  presentingWithConfidence: 'Presenting with Confidence',
  /** 7 days ahead, capacity 30; no bookings. */
  copyrightForTeaching: 'Copyright for Teaching',
  /** 30 days ahead, capacity 25; booked by Priya Shah. */
  openAccessPublishing: 'Open Access Publishing',
} as const;

/** What the seed holds about one seminar (setup/reset.php; db/test-seed.ts). */
export type SeedSeminar = {
  readonly title: string;
  /** Its date, in days from the day of the run (negative: in the past). */
  readonly daysFromToday: number;
  readonly startTime: string;
  readonly room: string;
  readonly capacity: number;
  /** '' when it has none. */
  readonly description: string;
  /** Its bookings that are not cancelled, in the seed, before any test runs. */
  readonly liveBookings: number;
};

function seminar(
  title: string, daysFromToday: number, startTime: string, room: string, capacity: number, description: string, liveBookings: number,
): SeedSeminar {
  return { title, daysFromToday, startTime, room, capacity, description, liveBookings };
}

/** The seed's seminars in full, under the same names as `seminars`. */
export const seminarFacts: Record<keyof typeof seminars, SeedSeminar> = {
  statisticsRefresher: seminar(seminars.statisticsRefresher, 14, '10:00', 'Maths Building 1.05', 20,
    'A gentle run through the basics for anyone who has to read or present figures.', 2),
  writingGrantProposals: seminar(seminars.writingGrantProposals, -14, '14:00', 'Library Seminar Room', 15, '', 1),
  ethicsInFieldwork: seminar(seminars.ethicsInFieldwork, 7, '13:30', 'Arts Tower 4.12', 4,
    'Small group discussion. Please bring a case from your own work if you have one.', 4),
  researchDataManagement: seminar(seminars.researchDataManagement, 0, '09:30', 'Library Seminar Room', 25,
    'Storing, sharing and archiving research data.', 2),
  spreadsheetBasics: seminar(seminars.spreadsheetBasics, -2, '10:00', 'IT Training Room', 12, '', 1),
  presentingWithConfidence: seminar(seminars.presentingWithConfidence, 1, '14:00', 'Main Hall Room 2', 16,
    'Practical session, you will give a short talk.', 0),
  copyrightForTeaching: seminar(seminars.copyrightForTeaching, 7, '15:00', 'Library Seminar Room', 30,
    'What you can and cannot put on the course pages.', 0),
  openAccessPublishing: seminar(seminars.openAccessPublishing, 30, '11:00', 'Library Seminar Room', 25, '', 1),
};

/** The site's time zone (the seed's `timezone` setting): "today" is taken there. */
const SITE_TIME_ZONE = 'Europe/London';
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October',
  'November', 'December'];

/** The date `days` from today in the site's time zone, as a date at midnight UTC. */
function dayFromToday(days: number): Date {
  const [y = NaN, m = NaN, d = NaN] = new Intl.DateTimeFormat('en-CA', { timeZone: SITE_TIME_ZONE })
    .format(new Date())
    .split('-')
    .map(Number);
  return new Date(Date.UTC(y, m - 1, d + days));
}

/** A seminar's date as a plain date ("2026-12-22"), as the drivers' readers return a date a page shows. */
export function isoDate(s: SeedSeminar): string {
  return dayFromToday(s.daysFromToday).toISOString().slice(0, 10);
}

/**
 * A seminar's date written in full, where a required criterion fixes the wording: the mail (S-02.03.02 #2) and the
 * cancel question (S-03.01.02 #1): weekday, day, month name and year ("Tuesday 22 December 2026").
 */
export function fullDate(s: SeedSeminar): string {
  const day = dayFromToday(s.daysFromToday);
  return `${DAYS[day.getUTCDay()]} ${day.getUTCDate()} ${MONTHS[day.getUTCMonth()]} ${day.getUTCFullYear()}`;
}
