import { footerLine, signedInAs } from "../domain/wording.ts";
import { PostForm } from "./PostForm.tsx";

/**
 * The frame of every page (A17): the site name linking to the list; who is signed in, with a Sign out button, or a
 * Sign in link; the page; and the contact line.
 */
export function Frame({
  siteName,
  contactEmail,
  signedInName,
  formToken,
  children,
}: {
  siteName: string;
  contactEmail: string;
  /** The signed-in person's name, or null when nobody is signed in. */
  signedInName: string | null;
  formToken: string;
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
          <ul>
            {signedInName === null ? (
              <li>
                <a href="/sign-in">Sign in</a>
              </li>
            ) : (
              <>
                <li>{signedInAs(signedInName)}</li>
                <li>
                  <PostForm formToken={formToken} action="/sign-out">
                    <button type="submit">Sign out</button>
                  </PostForm>
                </li>
              </>
            )}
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
