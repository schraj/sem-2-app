import { MESSAGE_KINDS } from "../domain/wording.ts";

/**
 * A message about what just happened (A17): the one way pages show a refusal or a confirmation. It says in words
 * what kind of message it is, so that colour is never the only signal (QR-25), and has the matching role: an error
 * is an alert, a confirmation a status. The message's own words are in the element marked `data-message-text`.
 */
export function Message({ kind, children }: { kind: keyof typeof MESSAGE_KINDS; children: React.ReactNode }) {
  return (
    <p role={kind === "error" ? "alert" : "status"} data-message={kind}>
      <strong>{MESSAGE_KINDS[kind]}</strong> <span data-message-text="">{children}</span>
    </p>
  );
}
