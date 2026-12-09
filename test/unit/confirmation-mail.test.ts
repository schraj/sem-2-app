import { describe, expect, it } from "vitest";
import { readConfig } from "../../app/config.ts";
import { cancelLink, confirmationMail } from "../../app/domain/confirmation-mail.ts";
import { RELAY_TIMEOUT_MS, transportOptions } from "../../app/services/mail.ts";

// The confirmation mail's text (A1, A6) and the mail transport's settings (A20, DR-10).

const facts = {
  to: "helen.cho@example.org",
  from: "Staff Development <staffdev@example.org>",
  name: "Helen Cho",
  title: "Open Access Publishing",
  date: Temporal.PlainDate.from("2027-01-07"),
  startTime: "11:00",
  room: "Library Seminar Room",
  siteOrigin: "http://localhost:3000",
  key: "k3y-of-the-booking_0123456789abcdefghijklmnopq",
};

describe("A6: the mail's text", () => {
  it("A6: S-02.03.01 #1, #2, #3: to the account's address only, from the mail_from setting, subject \"Your place at: <title>\"", () => {
    const mail = confirmationMail(facts);
    expect(mail.to).toBe("helen.cho@example.org");
    expect(mail.from).toBe("Staff Development <staffdev@example.org>");
    expect(mail.subject).toBe("Your place at: Open Access Publishing");
  });

  it("A6: S-02.03.02 #1, #2, #3, #4: the body, line for line as legacy writes it, with the cancel link of DR-07", () => {
    expect(confirmationMail(facts).text).toBe(
      [
        "Dear Helen Cho,",
        "",
        "Thank you for signing up. Your place is booked:",
        "",
        "  Open Access Publishing",
        "  Thursday 7 January 2027 at 11:00",
        "  Library Seminar Room",
        "",
        "If you can no longer come, please cancel so that someone else can have the place:",
        "http://localhost:3000/bookings/k3y-of-the-booking_0123456789abcdefghijklmnopq/cancel",
        "",
        "Staff Development",
        "",
      ].join("\n"),
    );
  });

  it("A6: S-02.03.03 #1a, #2 (B-15): the link is the configured site address with one slash before the path", () => {
    expect(cancelLink("https://seminars.example.org", "abc")).toBe("https://seminars.example.org/bookings/abc/cancel");
    expect(confirmationMail({ ...facts, siteOrigin: "https://seminars.example.org" }).text).toContain(
      "\nhttps://seminars.example.org/bookings/k3y-of-the-booking_0123456789abcdefghijklmnopq/cancel\n",
    );
  });

  it("A6: S-02.03.02 #2: the start time and room are as stored, an empty room an empty indented line", () => {
    const text = confirmationMail({ ...facts, startTime: "half past ten", room: "" }).text;
    expect(text).toContain("\n  Thursday 7 January 2027 at half past ten\n  \n\n");
  });
});

const smtpFrom = (env: Record<string, string>) =>
  readConfig({ DATABASE_URL: "postgres://x@localhost/x", SITE_URL: "https://seminars.example.org", SESSION_SECRET: "s".repeat(32), SMTP_HOST: "relay.example.org", ...env }).smtp;

describe("A20: the mail transport", () => {
  it("A20: QR-15: by default STARTTLS and sign-in to the relay are required, with the configured credentials", () => {
    const o = transportOptions(smtpFrom({ SMTP_USER: "mailer", SMTP_PASSWORD: "pw" }));
    expect(o).toMatchObject({ host: "relay.example.org", port: 587, secure: false, requireTLS: true, forceAuth: true });
    expect(o.auth).toEqual({ user: "mailer", pass: "pw" });
  });

  it("A20: QR-15: switched off, neither is required; credentials given are still used where the relay offers sign-in", () => {
    const off = transportOptions(smtpFrom({ SMTP_REQUIRE_TLS: "off", SMTP_REQUIRE_AUTH: "off" }));
    expect(off).toMatchObject({ requireTLS: false, forceAuth: false, auth: undefined });
    // ignoreTLS is never set: a relay that offers STARTTLS is still used encrypted.
    expect(off.ignoreTLS).toBeUndefined();
    const withCredentials = transportOptions(smtpFrom({ SMTP_REQUIRE_AUTH: "off", SMTP_USER: "mailer", SMTP_PASSWORD: "pw" }));
    expect(withCredentials).toMatchObject({ forceAuth: false, auth: { user: "mailer", pass: "pw" } });
  });

  it("A20: port 465 speaks TLS from the start", () => {
    expect(transportOptions(smtpFrom({ SMTP_PORT: "465", SMTP_USER: "u", SMTP_PASSWORD: "p" })).secure).toBe(true);
  });

  it("A20: DR-10: the relay is given at most the time limit, and each mail gets its own connection", () => {
    const o = transportOptions(smtpFrom({ SMTP_USER: "u", SMTP_PASSWORD: "p" }));
    expect(RELAY_TIMEOUT_MS).toBe(10_000);
    expect(o).toMatchObject({ connectionTimeout: 10_000, greetingTimeout: 10_000, socketTimeout: 10_000, pool: false });
  });
});
