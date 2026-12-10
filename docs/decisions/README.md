# Decision records

One file per decision that would be costly to reverse. An approved record's decision and summary are never edited: a
change of decision is a new record naming the one it replaces. `docs/system-design.md` §3 ranks them, and
`docs/design-changes.md` logs every change made after the design was approved.

| Record | Decision | State |
|---|---|---|
| [DR-01](DR-01-application-shape.md) | Application shape: React Router framework mode, server-rendered documents | approved |
| [DR-02](DR-02-domain-rules.md) | Domain rules in one place, kept apart by lint rules | approved |
| [DR-03](DR-03-database-access.md) | Database access: Kysely and its migrator | approved |
| [DR-04](DR-04-data-model.md) | Data model: legacy's records in PostgreSQL types; seminars are hidden, never deleted | approved |
| [DR-05](DR-05-booking-concurrency.md) | Booking under simultaneous use: lock the seminar row | approved |
| [DR-06](DR-06-sessions.md) | Sessions kept in PostgreSQL | approved; its session lifetime replaced by DR-18 |
| [DR-07](DR-07-cancel-link.md) | The cancel link carries a random key | approved |
| [DR-08](DR-08-accounts-and-passwords.md) | The team keeps managing accounts in the database; PostgreSQL hashes passwords | approved |
| [DR-09](DR-09-configuration.md) | Configuration: environment variables for the server, the settings table for the team | approved |
| [DR-10](DR-10-confirmation-mail.md) | The confirmation mail is sent by SMTP after the booking is stored | approved |
| [DR-11](DR-11-dates-and-time-zone.md) | Dates and the time zone: the Temporal API, with a clock passed in | approved |
| [DR-12](DR-12-client-sign-in-limit.md) | A per-client limit on failed sign-ins, kept in PostgreSQL | approved |
| [DR-13](DR-13-old-addresses.md) | Old legacy addresses | approved |
| [DR-14](DR-14-appearance.md) | Appearance: Pico CSS, unthemed | approved |
| DR-15 | Test data: a seed that mirrors legacy's, and test-only routes switched off by default | approved, then replaced by DR-17 and removed from this folder; read it with `git show e08ffff:docs/decisions/DR-15-test-data.md` |
| [DR-16](DR-16-request-protections.md) | Request protections: headers, a strict content security policy, form tokens | approved |
| [DR-17](DR-17-test-data-as-built.md) | Test data: the shared seed, and one test-only route that stores a booking without checks or mail | not reviewed by the operator; replaces DR-15 |
| [DR-18](DR-18-session-lifetime.md) | A session's idle time and absolute limit, set in configuration; a new form token at sign-in | not reviewed by the operator; replaces DR-06's session lifetime |
