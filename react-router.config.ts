import type { Config } from "@react-router/dev/config";

// Server-rendered documents only (DR-01): every page is rendered on the server and sent without client script.
export default {
  ssr: true,
} satisfies Config;
