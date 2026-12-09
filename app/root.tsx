import { isRouteErrorResponse, Links, Meta, Outlet } from "react-router";
import type { Route } from "./+types/root";
import { requestContext } from "./context.ts";
import { requestMiddleware } from "./middleware.ts";
import { BACK_TO_LIST, DATABASE_NOT_AVAILABLE, NOT_AVAILABLE_TITLE, NOT_FOUND, pageTitle, UNEXPECTED_ERROR } from "./domain/wording.ts";
import { Frame } from "./ui/Frame.tsx";
import { Message } from "./ui/Message.tsx";
import pico from "@picocss/pico/css/pico.classless.min.css?url";

export const links: Route.LinksFunction = () => [{ rel: "stylesheet", href: pico }];

/** The session and form-token checks, applied to every request before any loader or action (A9, A10). */
export const middleware: Route.MiddlewareFunction[] = [requestMiddleware];

/** What the frame of every page shows, read for each request (A2): nothing else (A21). */
export function loader({ context }: Route.LoaderArgs) {
  const { settings, account, formToken } = context.get(requestContext);
  return {
    siteName: settings.siteName,
    contactEmail: settings.contactEmail,
    signedInName: account?.name ?? null,
    formToken,
  };
}

// The document. No client script is sent (DR-01): no <Scripts />, so every control is a native link or form.
export function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-GB" data-theme="light">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <Meta />
        <Links />
      </head>
      <body>{children}</body>
    </html>
  );
}

export default function App({ loaderData }: Route.ComponentProps) {
  return (
    <Frame
      siteName={loaderData.siteName}
      contactEmail={loaderData.contactEmail}
      signedInName={loaderData.signedInName}
      formToken={loaderData.formToken}
    >
      <Outlet />
    </Frame>
  );
}

/**
 * The answer to an error no page handled (A15): the database not available (status 503, QR-11), an address with no
 * page (404, or 405 for a form sent to one), or the generic error page (500, S-04.05.02). The error itself is logged by entry.server.tsx and never
 * shown. The frame is shown when its data could be read before the error; while the database cannot be reached it
 * cannot, and the page is the plain document with its message.
 */
export function ErrorBoundary({ error, loaderData }: Route.ErrorBoundaryProps) {
  const status = isRouteErrorResponse(error) ? error.status : 500;
  const { title, text } =
    status === 503
      ? { title: NOT_AVAILABLE_TITLE, text: DATABASE_NOT_AVAILABLE }
      : status === 404 || status === 405
        ? NOT_FOUND
        : UNEXPECTED_ERROR;
  const page = (
    <>
      <title>{loaderData ? pageTitle(title, loaderData.siteName) : title}</title>
      <h1>{title}</h1>
      <Message kind="error">{text}</Message>
      <p>
        <a href="/">{BACK_TO_LIST}</a>
      </p>
    </>
  );
  if (!loaderData) return <main>{page}</main>;
  return (
    <Frame
      siteName={loaderData.siteName}
      contactEmail={loaderData.contactEmail}
      signedInName={loaderData.signedInName}
      formToken={loaderData.formToken}
    >
      {page}
    </Frame>
  );
}
