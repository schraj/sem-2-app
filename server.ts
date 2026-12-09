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
const { servicesContext, clientAddressContext, readConfig, ConfigError, createServices, closeServices, testRoutes } = build.entry.module as unknown as typeof import("./app/entry.server.tsx");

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

// The framework's data addresses serve client navigation, which pages without script never use: closed (A21).
app.use((req, res, next) => {
  if (req.path.endsWith(".data") || req.path === "/__manifest") {
    res.status(404).type("text/plain").send("Not found");
    return;
  }
  next();
});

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
    getLoadContext(req) {
      const context = new RouterContextProvider();
      context.set(servicesContext, services);
      // The address Express resolved through the trusted proxy hops ("trust proxy" above).
      context.set(clientAddressContext, req.ip ?? "");
      return context;
    },
  }),
);

const server = app.listen(config.port, () => {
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
