import { describe, expect, it, mock } from "bun:test";
import type { TRPCError } from "@trpc/server";

mock.module("@opencited/auth", () => ({
	getSession: async (headers: Headers) => {
		if (headers.get("x-test-session") !== "valid") return null;
		return {
			userId: "user_test",
			orgId: "org_test",
			user: {
				id: "user_test",
				name: "Test User",
				email: "test@example.com",
			},
		};
	},
}));

import {
	createTRPCContext,
	createTRPCRouter,
	orgOnlyProcedure,
	orgProtectedProcedure,
	protectedProcedure,
} from "../src/trpc";

async function captureError(
	promise: Promise<unknown>,
): Promise<TRPCError | undefined> {
	try {
		await promise;
		return undefined;
	} catch (error) {
		return error as TRPCError;
	}
}

const router = createTRPCRouter({
	protected: protectedProcedure.query(({ ctx }) => ctx.userId),
	orgOnly: orgOnlyProcedure.query(({ ctx }) => ctx.orgId),
	orgProtected: orgProtectedProcedure.query(({ ctx }) => ({
		orgId: ctx.orgId,
		domainProjectId: ctx.domainProject.id,
	})),
});

function fakeDb(rows: Array<{ id: string; organizationId: string | null }>) {
	function chain(matched: typeof rows) {
		const promise = Promise.resolve(matched);
		return Object.assign(promise, {
			from() {
				return chain(matched);
			},
			where(condition: { queryChunks?: unknown[] }) {
				const organizationId = condition.queryChunks
					?.map((chunk) => {
						if (
							chunk &&
							typeof chunk === "object" &&
							chunk.constructor.name === "Param" &&
							"value" in chunk
						) {
							return (chunk as { value: unknown }).value;
						}
						return undefined;
					})
					.find((value): value is string => typeof value === "string");
				return chain(
					organizationId
						? matched.filter((row) => row.organizationId === organizationId)
						: matched,
				);
			},
			limit(count: number) {
				return chain(matched.slice(0, count));
			},
		});
	}

	return {
		select() {
			return chain(rows);
		},
	};
}

describe("createTRPCContext", () => {
	it("builds auth state from the session", async () => {
		const context = await createTRPCContext({
			headers: new Headers({ "x-test-session": "valid" }),
		});
		expect(context.userId).toBe("user_test");
		expect(context.orgId).toBe("org_test");
		expect(context.isAuthenticated).toBe(true);
	});

	it("builds an anonymous context without a session", async () => {
		const context = await createTRPCContext({ headers: new Headers() });
		expect(context.userId).toBeNull();
		expect(context.orgId).toBeNull();
		expect(context.isAuthenticated).toBe(false);
	});
});

describe("procedure error behaviour", () => {
	it("protectedProcedure rejects anonymous callers", async () => {
		const caller = router.createCaller({
			userId: null,
			orgId: null,
			isAuthenticated: false,
			db: fakeDb([]) as never,
		});
		const error = await captureError(caller.protected());
		expect(error?.code).toBe("UNAUTHORIZED");
	});

	it("orgOnlyProcedure rejects a signed-in user without an org", async () => {
		const caller = router.createCaller({
			userId: "user_test",
			orgId: null,
			isAuthenticated: true,
			db: fakeDb([]) as never,
		});
		const error = await captureError(caller.orgOnly());
		expect(error?.code).toBe("UNAUTHORIZED");
		expect(error?.message).toBe("Organization not found");
	});

	it("orgOnlyProcedure returns the context org", async () => {
		const caller = router.createCaller({
			userId: "user_test",
			orgId: "org_test",
			isAuthenticated: true,
			db: fakeDb([]) as never,
		});
		await expect(caller.orgOnly()).resolves.toBe("org_test");
	});

	it("orgProtectedProcedure rejects an org without a domain project", async () => {
		const caller = router.createCaller({
			userId: "user_test",
			orgId: "org_test",
			isAuthenticated: true,
			db: fakeDb([]) as never,
		});
		const error = await captureError(caller.orgProtected());
		expect(error?.code).toBe("NOT_FOUND");
		expect(error?.message).toBe("Organization not set up");
	});

	it("orgProtectedProcedure returns the domain project for the org", async () => {
		const caller = router.createCaller({
			userId: "user_test",
			orgId: "org_test",
			isAuthenticated: true,
			db: fakeDb([{ id: "project_test", organizationId: "org_test" }]) as never,
		});
		await expect(caller.orgProtected()).resolves.toEqual({
			orgId: "org_test",
			domainProjectId: "project_test",
		});
	});
});
