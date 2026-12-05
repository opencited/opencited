import { describe, expect, it } from "bun:test";
import type { SessionInfo } from "@opencited/auth";
import type { TRPCError } from "@trpc/server";
import {
	createTRPCContext,
	createTRPCRouter,
	orgOnlyProcedure,
	orgProtectedProcedure,
	protectedProcedure,
} from "../src/trpc";

async function fakeGetSession(headers: Headers): Promise<SessionInfo | null> {
	if (headers.get("x-test-session") === "removed-member") {
		return {
			userId: "user_removed",
			orgId: null,
			user: {
				id: "user_removed",
				name: "Removed User",
				email: "removed@example.com",
			},
		};
	}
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
}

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
	const queries = { count: 0 };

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
		queries,
		db: {
			select() {
				queries.count += 1;
				return chain(rows);
			},
		},
	};
}

describe("createTRPCContext", () => {
	it("builds auth state from the session", async () => {
		const context = await createTRPCContext({
			headers: new Headers({ "x-test-session": "valid" }),
			getSession: fakeGetSession,
		});
		expect(context.userId).toBe("user_test");
		expect(context.orgId).toBe("org_test");
		expect(context.isAuthenticated).toBe(true);
	});

	it("builds an anonymous context without a session", async () => {
		const context = await createTRPCContext({
			headers: new Headers(),
			getSession: fakeGetSession,
		});
		expect(context.userId).toBeNull();
		expect(context.orgId).toBeNull();
		expect(context.isAuthenticated).toBe(false);
	});

	it("does not expose an organization after membership is removed", async () => {
		const context = await createTRPCContext({
			headers: new Headers({ "x-test-session": "removed-member" }),
			getSession: fakeGetSession,
		});
		expect(context.userId).toBe("user_removed");
		expect(context.orgId).toBeNull();
		expect(context.isAuthenticated).toBe(true);
	});
});

describe("removed member procedure access", () => {
	it("orgOnlyProcedure returns UNAUTHORIZED", async () => {
		const context = await createTRPCContext({
			headers: new Headers({ "x-test-session": "removed-member" }),
			getSession: fakeGetSession,
		});
		const caller = router.createCaller(context);
		const error = await captureError(caller.orgOnly());
		expect(error?.code).toBe("UNAUTHORIZED");
	});

	it("orgProtectedProcedure returns UNAUTHORIZED without reading project data", async () => {
		const database = fakeDb([
			{ id: "project_secret", organizationId: "org_removed" },
		]);
		const context = await createTRPCContext({
			headers: new Headers({ "x-test-session": "removed-member" }),
			getSession: fakeGetSession,
		});
		const caller = router.createCaller({
			...context,
			db: database.db as never,
		});

		const error = await captureError(caller.orgProtected());
		expect(error?.code).toBe("UNAUTHORIZED");
		expect(database.queries.count).toBe(0);
	});
});

describe("procedure error behaviour", () => {
	it("protectedProcedure rejects anonymous callers", async () => {
		const caller = router.createCaller({
			userId: null,
			orgId: null,
			isAuthenticated: false,
			db: fakeDb([]).db as never,
		});
		const error = await captureError(caller.protected());
		expect(error?.code).toBe("UNAUTHORIZED");
	});

	it("orgOnlyProcedure rejects a signed-in user without an org", async () => {
		const caller = router.createCaller({
			userId: "user_test",
			orgId: null,
			isAuthenticated: true,
			db: fakeDb([]).db as never,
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
			db: fakeDb([]).db as never,
		});
		await expect(caller.orgOnly()).resolves.toBe("org_test");
	});

	it("orgProtectedProcedure rejects an org without a domain project", async () => {
		const caller = router.createCaller({
			userId: "user_test",
			orgId: "org_test",
			isAuthenticated: true,
			db: fakeDb([]).db as never,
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
			db: fakeDb([{ id: "project_test", organizationId: "org_test" }])
				.db as never,
		});
		await expect(caller.orgProtected()).resolves.toEqual({
			orgId: "org_test",
			domainProjectId: "project_test",
		});
	});
});
