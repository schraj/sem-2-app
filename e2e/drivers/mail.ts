// The mail a person receives, read from the target's mail catcher (Mailpit, on both targets) through its HTTP API.
// Shared by every driver: the catcher is the person's mailbox, so reading it is reading what the person reads. It never
// deletes mail and reads only what a mailbox shows: who it is to and from, its subject and its plain text.

/** One mail as its recipient reads it. */
export type Mail = {
  /** The addresses it was sent to (To, Cc and Bcc together). */
  to: string[];
  /** The sender as shown: "Name <address>", or the address alone when it has no name. */
  from: string;
  subject: string;
  /** The plain-text body, line by line, with line endings as "\n" and the empty lines at the end removed. */
  body: string;
  /** The first web address in the body, as found ('' when there is none). */
  link: string;
};

/** Where the mailbox stood before an action: the newest mail then, or null when it was empty. */
export type MailMark = { newest: string | null };

type Address = { Name: string; Address: string };
type Summary = { ID: string; To: Address[] | null; Cc: Address[] | null; Bcc: Address[] | null; Subject: string };
type Message = Summary & { From: Address | null; Text: string };

/** How long a reader waits for a mail to arrive after the action that sends it. */
const ARRIVAL_MS = 5_000;
const PAGE = 50;

export class Mailbox {
  private readonly url: string;

  constructor(mailURL: string | undefined) {
    if (!mailURL) throw new Error('setup: the target has no mailURL in e2e/targets.json');
    this.url = mailURL.replace(/\/+$/, '');
  }

  private async get<T>(path: string): Promise<T> {
    const res = await fetch(`${this.url}/api/v1/${path}`);
    if (!res.ok) throw new Error(`setup: the mail catcher answered ${res.status} to ${path}`);
    return (await res.json()) as T;
  }

  /** Notes the newest mail now, so that a reader can tell the mails that arrive after it. */
  async mark(): Promise<MailMark> {
    const list = await this.get<{ messages: Summary[] }>('messages?start=0&limit=1');
    return { newest: list.messages[0]?.ID ?? null };
  }

  /** The summaries of the mails that arrived after the mark, newest first. */
  private async since(mark: MailMark): Promise<Summary[]> {
    const found: Summary[] = [];
    for (let start = 0; ; start += PAGE) {
      const list = await this.get<{ messages: Summary[] }>(`messages?start=${start}&limit=${PAGE}`);
      for (const m of list.messages) {
        if (m.ID === mark.newest) return found;
        found.push(m);
      }
      if (list.messages.length < PAGE) return found;
    }
  }

  private async read(id: string): Promise<Mail> {
    const m = await this.get<Message>(`message/${encodeURIComponent(id)}`);
    const body = (m.Text ?? '').replace(/\r\n?/g, '\n').replace(/\s+$/, '');
    const from = m.From ? (m.From.Name ? `${m.From.Name} <${m.From.Address}>` : m.From.Address) : '';
    return {
      to: [...(m.To ?? []), ...(m.Cc ?? []), ...(m.Bcc ?? [])].map((a) => a.Address),
      from,
      subject: m.Subject,
      body,
      link: body.match(/https?:\/\/\S+/)?.[0] ?? '',
    };
  }

  /**
   * The mails that arrived after the mark and name this text (a seminar's title) in their subject or body, oldest first;
   * when `to` is given, only those sent to that address. Waits, with a bound, until at least one is there, then returns
   * what has arrived; returns [] when none has arrived within the bound. Between two looks it calls `pause`, which the
   * driver gives as its one shared wait for the page (drivers/settle.ts), so this reader adds no fixed wait of its own.
   */
  async find(mark: MailMark, names: string, pause: () => Promise<void>, to?: string): Promise<Mail[]> {
    const deadline = Date.now() + ARRIVAL_MS;
    for (;;) {
      const mails: Mail[] = [];
      for (const s of (await this.since(mark)).reverse()) {
        const mail = await this.read(s.ID);
        if (!(mail.subject.includes(names) || mail.body.includes(names))) continue;
        if (to !== undefined && !mail.to.some((a) => a.toLowerCase() === to.toLowerCase())) continue;
        mails.push(mail);
      }
      if (mails.length > 0 || Date.now() >= deadline) return mails;
      await pause();
    }
  }
}
