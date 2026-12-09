// The mail catcher (Mailpit) as the tests read it: the mails sent to an address, or naming a word in their subject.
// NEW_MAIL_URL is its web address (http://localhost:8025 unless set). Search only for addresses and words a test made.

export const MAIL_API = (process.env.NEW_MAIL_URL ?? "http://localhost:8025").replace(/\/+$/, "");

export type MailSummary = { ID: string; Subject: string; To: { Address: string }[] };
export type Mail = MailSummary & { From: { Name: string; Address: string }; Text: string; HTML: string };

const search = async (query: string, limit = 50): Promise<MailSummary[]> => {
  const res = await fetch(`${MAIL_API}/api/v1/search?query=${encodeURIComponent(query)}&limit=${limit}`);
  return ((await res.json()) as { messages: MailSummary[] }).messages;
};

/** The mails the catcher holds that were sent to exactly this address, newest first. */
export async function mailsTo(address: string): Promise<MailSummary[]> {
  return (await search(`to:"${address}"`)).filter((m) => m.To.some((t) => t.Address === address));
}

/** Waits until the address has at least `n` mails (up to `ms`); then returns its mails. */
export async function untilMailsTo(address: string, n: number, ms = 5000): Promise<MailSummary[]> {
  const until = Date.now() + ms;
  for (;;) {
    const mails = await mailsTo(address);
    if (mails.length >= n || Date.now() >= until) return mails;
    await new Promise((r) => setTimeout(r, 200));
  }
}

/** One mail in full. */
export const mail = async (id: string): Promise<Mail> => (await (await fetch(`${MAIL_API}/api/v1/message/${id}`)).json()) as Mail;

/** One mail as it was sent, headers and all. */
export const rawMail = async (id: string): Promise<string> => (await fetch(`${MAIL_API}/api/v1/message/${id}/raw`)).text();

/** The mails whose subject names `word` (a unique seminar title), waiting up to `ms` for the first. */
export async function mailsNaming(word: string, ms = 5000): Promise<Mail[]> {
  const until = Date.now() + ms;
  for (;;) {
    const found = (await search(`subject:${word}`)).filter((m) => m.Subject.includes(word));
    if (found.length > 0 || Date.now() >= until) return Promise.all(found.map((m) => mail(m.ID)));
    await new Promise((r) => setTimeout(r, 200));
  }
}

/** The path of the cancel link in the newest mail to this address. */
export async function cancelPathIn(address: string): Promise<string> {
  const [newest] = await untilMailsTo(address, 1);
  if (!newest) throw new Error(`no mail to ${address}`);
  const link = /https?:\/\/\S+\/cancel/.exec((await mail(newest.ID)).Text);
  if (!link) throw new Error(`no cancel link in the mail to ${address}`);
  return new URL(link[0]).pathname;
}
