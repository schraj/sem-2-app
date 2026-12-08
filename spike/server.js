// Production server: Express 5 + helmet 8 + @react-router/express.
// Start with `npm run build && npm start`.
import { randomBytes } from "node:crypto";
import express from "express";
import helmet from "helmet";
import { createRequestHandler } from "@react-router/express";
import { RouterContextProvider } from "react-router";

const build = await import("./build/server/index.js");
// The context key must be the very object the bundled app uses, so the server takes it
// from the build (entry.server re-exports it) rather than importing app/context.ts.
const { nonceContext } = build.entry.module;
if (!nonceContext) throw new Error("entry.server must export nonceContext");

const app = express();
app.disable("x-powered-by");

// 1. A fresh nonce per request, before helmet reads it.
app.use((_req, res, next) => {
  res.locals.cspNonce = randomBytes(16).toString("base64");
  next();
});

// 2. Strict CSP. helmet 8's default style-src allows 'unsafe-inline' and https:; replaced here.
app.use(
  helmet({
    contentSecurityPolicy: {
      useDefaults: true,
      directives: {
        "default-src": ["'self'"],
        "script-src": ["'self'", (_req, res) => `'nonce-${res.locals.cspNonce}'`],
        "style-src": ["'self'"],
        "img-src": ["'self'"],
        "connect-src": ["'self'"],
        "form-action": ["'self'"],
        "frame-ancestors": ["'none'"],
        "upgrade-insecure-requests": process.env.COOKIE_SECURE === "true" ? [] : null,
      },
    },
    // helmet's default "no-referrer" makes browsers send `Origin: null` on a plain
    // (no-JS) form POST, and React Router 8's built-in origin check then refuses the
    // action with 400. "same-origin" keeps the referrer off cross-site requests only.
    referrerPolicy: { policy: "same-origin" },
  }),
);

// 3. Hashed client assets, then everything else.
app.use("/assets", express.static("build/client/assets", { immutable: true, maxAge: "1y" }));
app.use(express.static("build/client", { maxAge: "1h" }));

app.all(
  "/{*splat}",
  createRequestHandler({
    build,
    getLoadContext(_req, res) {
      const context = new RouterContextProvider();
      context.set(nonceContext, res.locals.cspNonce);
      return context;
    },
  }),
);

const port = Number(process.env.PORT ?? 3100);
app.listen(port, () => console.log(`spike listening on http://localhost:${port} pid ${process.pid}`));
