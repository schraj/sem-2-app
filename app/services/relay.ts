import nodemailer, { type Transporter } from "nodemailer";
import type { Config } from "../config.ts";

// The mail relay's connection (DR-10, A20): STARTTLS and the configured credentials are required unless a setting
// switches either off. The confirmation mail and the health check's probe use these same options, so that the probe
// tests the connection the mail will use.

/** nodemailer's options for the configured relay, with every wait limited to `timeLimitMs`. */
export function relayOptions(smtp: Config["smtp"], timeLimitMs: number) {
  return {
    host: smtp.host,
    port: smtp.port,
    // Port 465 is the relay's encrypted port from the first byte; on any other the connection is upgraded with STARTTLS.
    secure: smtp.port === 465,
    // A20: without STARTTLS on offer the connection is refused, not used in clear.
    requireTLS: smtp.requireTls,
    // A20: with credentials required, a relay that does not ask for them, or refuses them, is refused.
    forceAuth: smtp.requireAuth,
    auth: smtp.user ? { user: smtp.user, pass: smtp.password ?? "" } : undefined,
    connectionTimeout: timeLimitMs,
    greetingTimeout: timeLimitMs,
    socketTimeout: timeLimitMs,
    // nodemailer writes nothing to the log: its debug output would carry the mail.
    logger: false,
    debug: false,
  };
}

/** A transport to the configured relay. */
export function createRelayTransport(smtp: Config["smtp"], timeLimitMs: number): Transporter {
  return nodemailer.createTransport(relayOptions(smtp, timeLimitMs));
}
