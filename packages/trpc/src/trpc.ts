import { baseActionContextSchema } from "@opencited/actions";
import {
	getSession as defaultGetSession,
	type SessionInfo,
} from "@opencited/auth";
import { type Db, domainProjectTable, getFreshDbInstance } from "@opencited/db";
import { initTRPC, TRPCError } from "@trpc/server";
import { eq } from "drizzle-orm";
import { ZodError } from "zod";

export type Context = {
	userId: string | null;
	orgId: string | null;
	isAuthenticated: boolean;
	db: Db;
	ip?: string;
};

export { baseActionContextSchema };

export const createTRPCContext = async (options: {
	headers: Headers;
	ip?: string;
	getSession?: (headers: Headers) => Promise<SessionInfo | null>;
}): Promise<Context> => {
	const readSession = options.getSession ?? defaultGetSession;
	const session = await readSession(options.headers);
	const db = getFreshDbInstance();
	// getSession verifies activeOrganizationId against the current member rows,
	// so a removed member or deleted organization produces orgId: null here.
	return {
		userId: session?.userId ?? null,
		orgId: session?.orgId ?? null,
		isAuthenticated: session != null,
		db,
		ip: options.ip,
	};
};

export type TRPCContext = Awaited<ReturnType<typeof createTRPCContext>>;

export const t = initTRPC.context<TRPCContext>().create({
	errorFormatter: ({ shape, error }) => {
		if (error.cause instanceof ZodError) {
			const message = error.cause.issues[0]?.message;
			if (message) {
				return { ...shape, message };
			}
		}
		return shape;
	},
});

export const createTRPCRouter = t.router;
export const mergeRouters = t.mergeRouters;
export const publicProcedure = t.procedure;

export const protectedProcedure = publicProcedure.use(({ ctx, next }) => {
	if (!ctx.userId) {
		throw new TRPCError({ code: "UNAUTHORIZED" });
	}
	return next({
		ctx: {
			userId: ctx.userId,
		} as const,
	});
});

// Signed-in org member, with or without a domain project. Used by onboarding
// before the first project row exists. Everything else stays on
// orgProtectedProcedure, which still requires the project.
export const orgOnlyProcedure = publicProcedure.use(({ ctx, next }) => {
	if (!ctx.userId) {
		throw new TRPCError({ code: "UNAUTHORIZED" });
	}

	if (!ctx.orgId) {
		throw new TRPCError({
			code: "UNAUTHORIZED",
			message: "Organization not found",
		});
	}

	return next({
		ctx: {
			orgId: ctx.orgId,
		} as const,
	});
});

export const orgProtectedProcedure = publicProcedure.use(
	async ({ ctx, next }) => {
		if (!ctx.orgId) {
			throw new TRPCError({
				code: "UNAUTHORIZED",
				message: "Organization not found",
			});
		}

		const domainProjectResult = await ctx.db
			.select()
			.from(domainProjectTable)
			.where(eq(domainProjectTable.organizationId, ctx.orgId))
			.limit(1);

		const domainProject = domainProjectResult[0];
		if (!domainProject) {
			throw new TRPCError({
				code: "NOT_FOUND",
				message: "Organization not set up",
			});
		}

		return next({
			ctx: {
				orgId: ctx.orgId,
				domainProject,
			} as const,
		});
	},
);
