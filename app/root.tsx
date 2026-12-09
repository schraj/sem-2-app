import { isRouteErrorResponse, Links, Meta, Outlet } from "react-router";
import type { Route } from "./+types/root";
import { requestContext } from "./context.ts";
import { requestMiddleware } from "./middleware.ts";
import { Frame } from "./ui/Frame.tsx";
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

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  const notFound = isRouteErrorResponse(error) && error.status === 404;
  return (
    <main>
      <title>{notFound ? "Not found" : "Error"}</title>
      <h1>{notFound ? "Not found" : "Something went wrong"}</h1>
      <p role="alert">{notFound ? "There is no page at this address." : "Please try again later."}</p>
      <p>
        <a href="/">Back to the seminar list</a>
      </p>
    </main>
  );
}
