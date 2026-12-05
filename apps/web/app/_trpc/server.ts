import { appRouter, createTRPCContext, t } from "@opencited/trpc";
import { getServerSession } from "@/app/lib/server-session";

const createCaller = t.createCallerFactory(appRouter);

/**
 * Server-side tRPC caller. Reuses the request-scoped session so a page render
 * does not read the session twice.
 */
export async function createServerCaller() {
	const session = await getServerSession();
	return createCaller(
		await createTRPCContext({
			headers: new Headers(),
			getSession: async () => session,
		}),
	);
}
