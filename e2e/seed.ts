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
// minutes from one address). Every wrong password in the whole run counts against that one limit, so type as few as a
// test needs and count them in the table. Total so far: 18.
//
// | File (e2e/…)                     | Test                    | Account / seminar                  | Use                                           |
// |----------------------------------|-------------------------|------------------------------------|-----------------------------------------------|
// | specs/frame/site-name.spec.ts    | S-01.03.01 #3           | nobody                             | reads the list's frame                         |
// | pending/sign-in.spec.ts          | S-01.01.01 #1a          | Anna Berg                          | signs in only (no change)                      |
// | pending/sign-in.spec.ts          | S-01.01.01 #2, #3       | Jamal Reid (only this test)        | 5 wrong passwords, 2 sign-ins; ends with count 0 |
// | pending/sign-in.spec.ts          | S-01.01.02 #1, #2       | Priya Shah                         | signs in only (no change)                      |
// | pending/sign-in.spec.ts          | S-01.01.03 #1, #2       | Oliver Brown (only this test)      | 5 wrong passwords + 1 refused: LOCKED all run  |
// | pending/sign-in.spec.ts          | S-01.01.03 #1, #2       | sem-2-e01-… (no account)           | 1 refused sign-in to an address with no account |
// | pending/sign-in.spec.ts          | S-01.01.04 #2           | Marek Nowak (only this test)       | 5 wrong passwords + 1 refused: LOCKED all run  |
// | pending/sign-in.spec.ts          | S-01.01.07 #2, #3       | Ruth Evans (only this test)        | signs in; books a place                        |
// | pending/sign-in.spec.ts          | S-01.01.07 #2, #3       | Open Access Publishing             | gains Ruth Evans's booking (1 place fewer)     |
// | pending/sign-out.spec.ts         | S-01.02.01 #1           | Anna Berg; Copyright for Teaching  | signs in and out; opens the booking page only  |
// | pending/page-frame.spec.ts       | S-01.03.02 #1a          | Anna Berg; Copyright for Teaching  | signs in and out; opens the booking page only  |
// | pending/page-frame.spec.ts       | S-01.03.03 #1           | Anna Berg; Copyright for Teaching  | signs in; opens the booking page only          |
// | pending/page-frame.spec.ts       | S-01.03.04 #1           | nobody                             | reads the sign-in page                         |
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
