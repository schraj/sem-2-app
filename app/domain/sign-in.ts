// The sign-in rule (A3): whether an attempt on an account may have its password checked, and what the account's
// count of wrong passwords becomes either way. The figures are the organisation's values from the configuration
// (DR-09: 5 wrong passwords, 15 minutes); the moment is passed in.

export type SignInLimits = {
  /** How many wrong passwords within the window lock the account. */
  maxFailures: number;
  /** How long after the last wrong password the account stays locked, and the window for counting them. */
  lockMinutes: number;
};

/** What the account holds about its wrong passwords. */
export type FailureRecord = {
  failedCount: number;
  lastFailedAt: Temporal.Instant | null;
};

export type Judgement =
  /** Refused without checking the password; nothing about the account changes (S-01.01.04 #3). */
  | { kind: "locked" }
  /**
   * The password is checked. `ifWrong` is what the account holds once the attempt is counted as wrong: the count is
   * taken before the check, so that simultaneous attempts are judged one after another. `ifRight` is what it holds
   * after a right password: the count back to 0, the last wrong password's moment as it was before this attempt.
   */
  | { kind: "check"; ifWrong: FailureRecord; ifRight: FailureRecord };

/** True when the last wrong password is less than the window old at `now`. */
function withinWindow(lastFailedAt: Temporal.Instant | null, now: Temporal.Instant, limits: SignInLimits): boolean {
  if (lastFailedAt === null) return false;
  const windowEnd = lastFailedAt.add({ minutes: limits.lockMinutes });
  return Temporal.Instant.compare(now, windowEnd) < 0;
}

/** Judges one attempt on an existing account at `now`. */
export function judgeAttempt(record: FailureRecord, now: Temporal.Instant, limits: SignInLimits): Judgement {
  const recent = withinWindow(record.lastFailedAt, now, limits);
  if (recent && record.failedCount >= limits.maxFailures) return { kind: "locked" };
  return {
    kind: "check",
    // A wrong password older than the window does not count towards a lockout: the count starts again at 1 (B-02).
    ifWrong: { failedCount: recent ? record.failedCount + 1 : 1, lastFailedAt: now },
    ifRight: { failedCount: 0, lastFailedAt: record.lastFailedAt },
  };
}
