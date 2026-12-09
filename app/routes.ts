import { type RouteConfig, index, route } from "@react-router/dev/routes";

// Every page's address (docs/system-design.md §6.1). No address carries a file extension. A page that needs an
// account is also named in PAGES_NEEDING_ACCOUNT (app/middleware.ts).
export default [
  index("routes/list.tsx"),
  route("sign-in", "routes/sign-in.tsx"),
  route("sign-out", "routes/sign-out.tsx"),
  route("seminars/:id/book", "routes/book.tsx"),
  route("bookings/:key/cancel", "routes/cancel.tsx"),
  // Last: every address that names no page, including legacy's (app/old-addresses.ts), gets the not-found page.
  route("*", "routes/not-found.tsx"),
] satisfies RouteConfig;
