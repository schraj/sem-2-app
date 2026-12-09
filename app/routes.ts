import { type RouteConfig, index } from "@react-router/dev/routes";

// Every page's address (docs/system-design.md §6.1). No address carries a file extension.
export default [index("routes/list.tsx")] satisfies RouteConfig;
