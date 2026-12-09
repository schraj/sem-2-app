import express, { type Router } from "express";
import type { Services } from "./services/index.ts";
import { ensureBooking, TestDataError } from "./services/test-data.ts";

/**
 * The test-only routes (DR-15, A14), under /__test. server.ts mounts them only when the configuration's test mode is
 * on (APP_ENV=test, which the configuration accepts only with a loopback site address); otherwise they do not exist.
 * They are not React Router routes, so they are in no route list of the application. They create data and answer with
 * a status and no body: nothing a user would read.
 *
 *   POST /__test/bookings  {"seminarTitle": "...", "accountAddress": "...", "dietary"?: "..."}
 *     201 when a live booking was stored for the account, 200 when it already held one; no mail is sent.
 */
export function testRoutes(services: Services): Router {
  const router = express.Router();
  router.use(express.json({ limit: "10kb" }));

  router.post("/bookings", async (req, res, next) => {
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const stored = await ensureBooking(
        services.db,
        { seminarTitle: body.seminarTitle, accountAddress: body.accountAddress, dietary: body.dietary },
        Temporal.Now.instant(),
      );
      res.status(stored ? 201 : 200).end();
    } catch (e) {
      if (e instanceof TestDataError) {
        res.status(422).type("text/plain").send(e.message);
        return;
      }
      next(e);
    }
  });

  return router;
}
