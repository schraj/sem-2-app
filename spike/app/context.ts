import { createContext } from "react-router";

/** Per-request CSP nonce, set by the Express server in getLoadContext. */
export const nonceContext = createContext<string>("");
