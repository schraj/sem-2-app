import { createContext } from "react-router";
import type { Services } from "./services/index.ts";

/**
 * What every route reaches through its `context`: the services, made once when the server starts (server.ts puts
 * them in each request's context). The server takes this key from the build, so that it is the same object the
 * routes use.
 */
export const servicesContext = createContext<Services>();
