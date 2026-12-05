import { getSession, type SessionInfo } from "@opencited/auth";
import { headers } from "next/headers";
import { cache } from "react";

/**
 * Request-scoped session reader for server components. React `cache()` makes
 * layouts, pages, and the server tRPC caller share one session read per render.
 */
export const getServerSession = cache(
	async (): Promise<SessionInfo | null> => getSession(await headers()),
);
