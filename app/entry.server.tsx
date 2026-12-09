import { PassThrough } from "node:stream";
import type { EntryContext, HandleErrorFunction } from "react-router";
import { createReadableStreamFromReadable } from "@react-router/node";
import { isRouteErrorResponse, ServerRouter } from "react-router";
import { renderToPipeableStream } from "react-dom/server";

import { servicesContext } from "./context.ts";
import { errorFields, requestFields } from "./services/log.ts";

// What server.ts takes from the build: the context keys must be the very objects the routes use.
export { clientAddressContext, servicesContext, notFoundContext } from "./context.ts";
export { readConfig, ConfigError } from "./config.ts";
export { createServices, closeServices } from "./services/index.ts";
export { healthAnswer } from "./services/health.ts";
export { errorFields, requestFields } from "./services/log.ts";
export { oldAddressAnswer } from "./old-addresses.ts";
export { testRoutes } from "./test-routes.ts";

/**
 * Every error React Router catches in a request comes here, once, in place of its own console output (A15, QR-09): an
 * unexpected error is logged with its time, the request's method and path, and the error; an answer a page gave on
 * purpose (not found, refused) is not an error and is not logged, nor is a request the browser gave up.
 */
export const handleError: HandleErrorFunction = (error, { request, context }) => {
  if (request.signal.aborted) return;
  if (isRouteErrorResponse(error) && error.status < 500) return;
  // React Router's own error answers carry the error that caused them.
  const cause = (isRouteErrorResponse(error) && (error as { error?: unknown }).error) || error;
  context.get(servicesContext).log.error({ ...requestFields(request), error: errorFields(cause) }, "request failed");
};

export const streamTimeout = 5_000;

// Pages are whole documents with no client script (DR-01): render everything, then send it.
export default function handleRequest(
  request: Request,
  responseStatusCode: number,
  responseHeaders: Headers,
  routerContext: EntryContext,
) {
  if (request.method.toUpperCase() === "HEAD") {
    return new Response(null, { status: responseStatusCode, headers: responseHeaders });
  }
  return new Promise((resolve, reject) => {
    let failed = false;
    const timeout = setTimeout(() => abort(), streamTimeout + 1000);
    const { pipe, abort } = renderToPipeableStream(<ServerRouter context={routerContext} url={request.url} />, {
      onAllReady() {
        const body = new PassThrough({
          final(callback) {
            clearTimeout(timeout);
            callback();
          },
        });
        responseHeaders.set("Content-Type", "text/html; charset=utf-8");
        pipe(body);
        resolve(
          new Response(createReadableStreamFromReadable(body), {
            headers: responseHeaders,
            status: failed ? 500 : responseStatusCode,
          }),
        );
      },
      onShellError(error: unknown) {
        clearTimeout(timeout);
        reject(error);
      },
      onError() {
        failed = true;
      },
    });
  });
}
