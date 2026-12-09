// The production server (docs/system-design.md §4): Express with the security headers, the static files and the
// React Router request handler. Tests run this same server over the same build. Start: npm run build && npm start.
import path from "node:path";
import express from "express";
import helmet from "helmet";
import { createRequestHandler } from "@react-router/express";
import { RouterContextProvider, type ServerBuild } from "react-router";

const buildDir = path.join(import.meta.dirname, "build");
const build = (await import(path.join(buildDir, "server", "index.js"))) as ServerBuild;
// Taken from the build, so the context key is the very object the routes use.
const {
  servicesContext,
  clientAddressContext,
  notFoundContext,
  readConfig,
  ConfigError,
  createServices,
  closeServices,
  testRoutes,
  healthAnswer,
  oldAddressAnswer,
  requestFields,
  errorFields,
} = build.entry.module as unknown as typeof import("./app/entry.server.tsx");

let config;
try {
  config = readConfig(process.env);
} catch (e) {
  if (e instanceof ConfigError) {
    console.error(e.message);
    process.exit(1);
  }
  throw e;
}
const services = createServices(config);
const { log } = services;
const https = config.siteUrl.protocol === "https:";

const app = express();
app.disable("x-powered-by");
// How many proxies in front of the server to believe for the client's address (TRUST_PROXY, DR-12).
app.set("trust proxy", config.trustProxy);
// Behind a proxy left at 0, every person has the proxy's address and shares one count of failed sign-ins (DR-12). The
// first request that came through a proxy says so in the log, once.
if (config.trustProxy === 0) {
  let warned = false;
  app.use((req, _res, next) => {
    if (!warned && req.headers["x-forwarded-for"] !== undefined) {
      warned = true;
      log.warn("a request came through a proxy (X-Forwarded-For) and TRUST_PROXY is 0: every client counts as the proxy's address for the sign-in limit; set TRUST_PROXY to the number of proxies in front of the server");
    }
    next();
  });
}

// Every response carries these headers, stated one by one rather than taken from helmet's defaults (A11, DR-16).
app.use(
  helmet({
    contentSecurityPolicy: {
      useDefaults: false,
      directives: {
        "default-src": ["'self'"],
        "script-src": ["'none'"],
        "style-src": ["'self'"],
        "img-src": ["'self'", "data:"],
        "object-src": ["'none'"],
        "frame-ancestors": ["'none'"],
        "form-action": ["'self'"],
        "base-uri": ["'none'"],
        ...(https ? { "upgrade-insecure-requests": [] } : {}),
      },
    },
    xFrameOptions: { action: "deny" },
    xContentTypeOptions: true,
    // helmet's default "no-referrer" makes browsers send `Origin: null` on a form post without script, which React
    // Router refuses; "same-origin" sends no referrer to other sites (the spike, DR-16).
    referrerPolicy: { policy: "same-origin" },
    strictTransportSecurity: https ? { maxAge: 31536000, includeSubDomains: false } : false,
    crossOriginOpenerPolicy: { policy: "same-origin" },
    crossOriginResourcePolicy: { policy: "same-origin" },
    crossOriginEmbedderPolicy: false,
    originAgentCluster: true,
    xDnsPrefetchControl: { allow: false },
    xDownloadOptions: true,
    xPermittedCrossDomainPolicies: { permittedPolicies: "none" },
    xXssProtection: false,
  }),
);

// A request line names a path. One that names a whole address ("GET http://host/ HTTP/1.1") or "*" is refused here,
// before React Router, which cannot build a request from it and would answer with an error and an error log line (A15).
app.use((req, res, next) => {
  if (req.url.startsWith("/")) return next();
  res.status(400).type("text/plain").send("Bad request");
});

// The pages read a post's whole body (its form) before judging it, so the body is bounded before anything reads it:
// a post must say its length, as a browser always does for a form, and one longer than the limit is refused at once,
// its body unread and the connection closed. The largest form is a few hundred bytes; the limit only bounds memory.
const MAX_BODY_BYTES = 1024 * 1024;
app.use((req, res, next) => {
  if (req.headers["transfer-encoding"] !== undefined) {
    res.set("Connection", "close").status(411).type("text/plain").send("Length required");
    return;
  }
  if (Number(req.headers["content-length"] ?? 0) > MAX_BODY_BYTES) {
    res.set("Connection", "close").status(413).type("text/plain").send("Too large");
    return;
  }
  next();
});

// The framework's data addresses serve client navigation, which pages without script never use: closed (A21).
app.use((req, res, next) => {
  if (req.path.endsWith(".data") || req.path === "/__manifest") {
    res.status(404).type("text/plain").send("Not found");
    return;
  }
  next();
});

// The health check (A13): no sign-in; the probe's result, at most one probe at a time (app/services/health.ts).
app.get("/healthz", async (_req, res) => {
  const { status, body } = healthAnswer(await services.health.check());
  res.status(status).set("Cache-Control", "no-store").type("text/plain").send(body);
});

// Legacy's addresses, answered in one place (A18, DR-13: app/old-addresses.ts). A redirect is sent from here; the
// old cancel address goes on to the not-found page with the words for a booking that cannot be found.
app.use((req, res, next) => {
  if (req.method !== "GET" && req.method !== "HEAD") return next();
  const answer = oldAddressAnswer(req.path, new URLSearchParams(req.url.split("?")[1] ?? ""), config.siteUrl);
  if (answer?.kind === "redirect") return res.redirect(answer.status, answer.location);
  if (answer?.kind === "booking not found") res.locals.notFound = answer.kind;
  next();
});

// Only the build's client files are served; nothing else of the repository is (S-01.03.06, B-20).
app.use("/assets", express.static(path.join(buildDir, "client", "assets"), { immutable: true, maxAge: "1y", index: false }));
app.use(express.static(path.join(buildDir, "client"), { maxAge: "1h", index: false }));

// The test-only routes exist only in test mode (APP_ENV=test on a loopback site address: A14, DR-15).
if (config.testMode) {
  app.use("/__test", testRoutes(services));
  log.warn("test mode: the test-only routes under /__test are on");
}

app.all(
  "/{*splat}",
  createRequestHandler({
    // React Router's own check of a post's Origin accepts the configured site address too, so that it holds behind a
    // proxy that changes the Host header; the request middleware then refuses any other origin (A10, DR-16).
    build: { ...build, allowedActionOrigins: [config.siteUrl.host] },
    getLoadContext(req, res) {
      const context = new RouterContextProvider();
      context.set(servicesContext, services);
      // The address Express resolved through the trusted proxy hops ("trust proxy" above).
      context.set(clientAddressContext, req.ip ?? "");
      if (res.locals.notFound) context.set(notFoundContext, res.locals.notFound);
      return context;
    },
  }),
);

// An error outside React Router (an address that cannot be decoded, say) ends here instead of in Express's default
// handler, which would show the error's text and write it, address and all, to the output (A15): an error status, a
// plain answer without the error, and one log line for a server error.
app.use((err: unknown, req: express.Request, res: express.Response, _next: express.NextFunction) => {
  const given = (err as { status?: unknown }).status;
  const status = typeof given === "number" && given >= 400 && given < 600 ? given : 500;
  if (status >= 500) log.error({ ...requestFields({ method: req.method, url: req.originalUrl }), error: errorFields(err) }, "request failed");
  if (res.headersSent) return;
  res.status(status).type("text/plain").send(status < 500 ? "Bad request" : "Something went wrong. Please try again later.");
});

// Express passes a failure to listen (a port already taken) to this callback instead of throwing: without the check the
// server would say it is listening and then end with a clean exit.
const server = app.listen(config.port, (error?: Error) => {
  if (error) {
    log.fatal({ port: config.port, error: errorFields(error) }, "cannot listen");
    void closeServices(services).finally(() => process.exit(1));
    return;
  }
  log.info({ port: config.port }, "listening");
});

async function stop(signal: string) {
  log.info({ signal }, "stopping");
  server.close();
  await closeServices(services);
  process.exit(0);
}
process.once("SIGTERM", () => void stop("SIGTERM"));
process.once("SIGINT", () => void stop("SIGINT"));
