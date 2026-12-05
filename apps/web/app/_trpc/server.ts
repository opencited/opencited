import { headers } from "next/headers";
import { appRouter, createTRPCContext, t } from "@opencited/trpc";

const createCaller = t.createCallerFactory(appRouter);

/**
 * Server-side tRPC caller. Reads the current request headers so Better Auth can
 * resolve the session (and its active organization).
 */
export async function createServerCaller() {
	return createCaller(await createTRPCContext({ headers: await headers() }));
}
