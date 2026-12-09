// Every browser the suite launches reaches this machine only: legacy pages reach other hosts, and no result may depend
// on them. The resolver rule stops the requests at launch; the fixture fails a test that tried one anyway.
export const LOCAL_HOSTS = ["localhost", "127.0.0.1", "[::1]"];

export const launchOptions = {
  args: [`--host-resolver-rules=MAP * ~NOTFOUND, ${LOCAL_HOSTS.map((h) => `EXCLUDE ${h}`).join(", ")}`],
};

/** True when `url` is an address on another host (data: and about: addresses are not requests to a host). */
export function isOutsideHost(url: string): boolean {
  const u = new URL(url);
  if (u.protocol !== "http:" && u.protocol !== "https:" && u.protocol !== "ws:" && u.protocol !== "wss:") return false;
  return !LOCAL_HOSTS.includes(u.hostname);
}
