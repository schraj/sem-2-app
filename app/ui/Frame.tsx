import { footerLine } from "../domain/wording.ts";

/** The frame of every page (A17): the site name linking to the list, the page, and the contact line. */
export function Frame({
  siteName,
  contactEmail,
  children,
}: {
  siteName: string;
  contactEmail: string;
  children: React.ReactNode;
}) {
  return (
    <>
      <header>
        <nav aria-label="Site">
          <ul>
            <li>
              <a href="/">
                <strong>{siteName}</strong>
              </a>
            </li>
          </ul>
        </nav>
      </header>
      <main>{children}</main>
      <footer>
        <p>{footerLine(contactEmail)}</p>
      </footer>
    </>
  );
}
