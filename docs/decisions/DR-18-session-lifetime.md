# DR-18 A session's idle time and absolute limit, set in configuration; a new form token at sign-in

- **Status:** not reviewed by the operator. Written after the operator's answer on #163 (decision 9), which asked for
  this record.
- **Commitment:** yes (access: how long a session left open, or a copied cookie, stays usable).
- **Replaces:** [DR-06](DR-06-sessions.md) in one point only, how long a session lasts. DR-06's storage, identifier,
  cookie and sign-out stand.

## Decision

A session ends after an idle time without a request, and at the latest an absolute limit after sign-in, however active.
Both are server configuration, with defaults of 30 minutes and 8 hours. Signing in also gives the browser a new form
token.

## Summary

- **Chosen:** `SESSION_IDLE_MINUTES` (default 30) and `SESSION_MAX_HOURS` (default 8). Each request moves a session's end
  to the idle time from now, never past the limit; an idle time longer than the limit is refused at start (A19).
- **Defaults, and where they come from:** the OWASP Session Management Cheat Sheet ("Session Expiration") gives 15–30
  minutes idle for low-risk applications and 4–8 hours absolute for an office day; the upper figures were taken. Both are
  within NIST SP 800-63B-4's limits for AAL2 (§2.2.3: inactivity 1 hour, overall 24 hours).
- **Form token:** renewed at sign-in by the owner's decision, applying the sources' rule for the session's secret (a new
  one at sign-in: NIST §5.1, OWASP) to the token too, so a token seen before sign-in is useless afterwards.
- **Cost:** a person idle half an hour signs in again; one new column, `sessions.created_at` (migration 0002).
- **Rejected:** DR-06's 8 hours idle with no limit; fixed figures in code. **Revisit** if staff find 30 minutes too short.

## Read first in the briefing

`docs/domain-briefing.md`: §2.1 steps on signing in and out.

## Appendix 1: the alternatives

- **A. As legacy.** PHP's default browser session (`includes/common.php:4`): the cookie ends with the browser, the
  server forgets a session after about 24 minutes (`session.gc_maxlifetime`, 1440 s, collected by chance), no absolute
  limit. Not a figure the organisation chose (Q-06); an absolute limit the owner asked for would be missing.
- **B. DR-06 as approved.** 8 hours from the last request, fixed in code, no absolute limit. A session used once an hour
  never ends; the owner asked for both figures as configuration.
- **C. Chosen.** Idle and absolute figures as configuration, OWASP's upper defaults, form token renewed at sign-in.
- **D. NIST AAL2's upper limits** (60 minutes idle, 24 hours overall). Allowed, but OWASP's figures fit a staff
  application used through a working day; a server can still be set to these.

## Appendix 2: sources

- OWASP Session Management Cheat Sheet, "Session Expiration" and "Renew the Session ID After Any Privilege Level
  Change": https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html
- NIST SP 800-63B-4 (July 2025), §2.1.3, §2.2.3, §2.3.3 (reauthentication by level), §5.1 (session bindings), §5.2
  (session activity resets the inactivity timeout): https://pages.nist.gov/800-63-4/sp800-63b.html

## Change log

- Created after the operator's answer on #163 (decision 9), replacing DR-06's session lifetime (`docs/design-changes.md`,
  entry 8).
- The summary's form-token line no longer says the sources ask for it, and the entry number is corrected, at the
  reviewer's request on #166 (review 6271412390).
