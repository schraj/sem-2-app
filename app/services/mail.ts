import nodemailer from "nodemailer";
import type SMTPTransport from "nodemailer/lib/smtp-transport";
import type { Logger } from "pino";
import type { Config } from "../config.ts";
import type { ConfirmationMail } from "../domain/confirmation-mail.ts";

/** How long a person waits for the relay at most (DR-10). */
export const RELAY_TIMEOUT_MS = 10_000;

/**
 * The SMTP transport's settings from the configuration (DR-10, A20). STARTTLS is required unless SMTP_REQUIRE_TLS is
 * off (then it is still used when the relay offers it); port 465 speaks TLS from the start. With SMTP_REQUIRE_AUTH on,
 * the credentials are sent even when the relay does not offer to take them, so a relay that will not check them
 * refuses the mail instead of taking it unauthenticated. Credentials given with the requirement off are used when the
 * relay offers sign-in.
 */
export function transportOptions(smtp: Config["smtp"]): SMTPTransport.Options {
  return {
    host: smtp.host,
    port: smtp.port,
    secure: smtp.port === 465,
    requireTLS: smtp.requireTls,
    auth: smtp.user && smtp.password ? { user: smtp.user, pass: smtp.password } : undefined,
    forceAuth: smtp.requireAuth,
    connectionTimeout: RELAY_TIMEOUT_MS,
    greetingTimeout: RELAY_TIMEOUT_MS,
    socketTimeout: RELAY_TIMEOUT_MS,
    // No pooling: one connection per mail, closed after it (DR-10).
    pool: false,
  };
}

export type Mailer = {
  /**
   * One attempt to send the mail; true when the relay took it. A failure is logged with `about` (no mail text, no
   * address, no key: A15) and answered false; nothing is tried again (DR-10).
   */
  send(mail: ConfirmationMail, about: Record<string, unknown>): Promise<boolean>;
  close(): void;
};

/** The mailer, made once when the server starts, with its one transport. */
export function createMailer(smtp: Config["smtp"], log: Logger): Mailer {
  const transport = nodemailer.createTransport(transportOptions(smtp));
  return {
    async send(mail, about) {
      try {
        await transport.sendMail({ from: mail.from, to: mail.to, subject: mail.subject, text: mail.text });
        return true;
      } catch (e) {
        const err = e as { message?: unknown; code?: unknown; responseCode?: unknown };
        // Only what says why: never the error object itself, which may carry the message being sent. The relay's
        // message can name the recipient's address; it never carries the body or the cancel key (A15).
        log.error(
          { ...about, error: { message: String(err.message ?? e), code: err.code, responseCode: err.responseCode } },
          "the confirmation mail could not be sent",
        );
        return false;
      }
    },
    close() {
      transport.close();
    },
  };
}
