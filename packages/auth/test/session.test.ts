import { describe, expect, it } from "bun:test";
import {
	createSessionReader,
	type GetSessionDeps,
	getSession,
	resolveVerifiedOrganization,
	type SessionRecord,
} from "../src/session";

const user = {
	id: "user_1",
	name: "Owner",
	email: "owner@example.com",
};

const sessionRecord: SessionRecord = {
	user,
	session: {
		id: "session_1",
		activeOrganizationId: "org_current",
	},
};

function deps(overrides: GetSessionDeps): GetSessionDeps {
	return overrides;
}

describe("resolveVerifiedOrganization", () => {
	it("keeps the active organization while the user is still a member", () => {
		expect(
			resolveVerifiedOrganization({
				userId: user.id,
				activeOrganizationId: "org_current",
				memberships: [
					{ userId: user.id, organizationId: "org_personal" },
					{ userId: user.id, organizationId: "org_current" },
				],
			}),
		).toEqual({ orgId: "org_current" });
	});

	it("denies a removed member even when another membership exists", () => {
		expect(
			resolveVerifiedOrganization({
				userId: user.id,
				activeOrganizationId: "org_removed",
				memberships: [{ userId: user.id, organizationId: "org_personal" }],
			}),
		).toEqual({
			orgId: null,
			repairedActiveOrganizationId: "org_personal",
		});
	});

	it("returns null when the organization was deleted and nothing remains", () => {
		expect(
			resolveVerifiedOrganization({
				userId: user.id,
				activeOrganizationId: "org_deleted",
				memberships: [],
			}),
		).toEqual({
			orgId: null,
			repairedActiveOrganizationId: null,
		});
	});

	it("repairs to the oldest remaining membership", () => {
		expect(
			resolveVerifiedOrganization({
				userId: user.id,
				activeOrganizationId: "org_removed",
				memberships: [
					{
						userId: user.id,
						organizationId: "org_newer",
						createdAt: new Date("2026-02-01"),
					},
					{
						userId: user.id,
						organizationId: "org_oldest",
						createdAt: new Date("2026-01-01"),
					},
				],
			}),
		).toEqual({
			orgId: null,
			repairedActiveOrganizationId: "org_oldest",
		});
	});

	it("returns null when the session has no active organization", () => {
		expect(
			resolveVerifiedOrganization({
				userId: user.id,
				activeOrganizationId: null,
				memberships: [{ userId: user.id, organizationId: "org_personal" }],
			}),
		).toEqual({ orgId: null });
	});
});

describe("createSessionReader", () => {
	it("reads the session with the cookie cache disabled", async () => {
		const calls: Array<{
			headers: Headers;
			query: { disableCookieCache: boolean };
		}> = [];
		const headers = new Headers({ cookie: "better-auth.session_token=signed" });
		const reader = createSessionReader({
			api: {
				getSession: async (options) => {
					calls.push(options);
					return sessionRecord;
				},
			},
		});

		await expect(reader(headers)).resolves.toBe(sessionRecord);
		expect(calls).toEqual([{ headers, query: { disableCookieCache: true } }]);
	});
});

describe("getSession", () => {
	it("returns the active organization while the user is still a member", async () => {
		await expect(
			getSession(
				new Headers(),
				deps({
					readSession: async () => sessionRecord,
					loadMemberships: async () => [
						{ userId: user.id, organizationId: "org_current" },
					],
				}),
			),
		).resolves.toEqual({
			userId: user.id,
			orgId: "org_current",
			user,
		});
	});

	it("denies a removed member and repairs to the oldest membership", async () => {
		const repairs: Array<{
			sessionId: string;
			organizationId: string | null;
		}> = [];

		const result = await getSession(
			new Headers(),
			deps({
				readSession: async () => ({
					...sessionRecord,
					session: {
						id: "session_1",
						activeOrganizationId: "org_removed",
					},
				}),
				loadMemberships: async () => [
					{
						userId: user.id,
						organizationId: "org_newer",
						createdAt: new Date("2026-02-01"),
					},
					{
						userId: user.id,
						organizationId: "org_oldest",
						createdAt: new Date("2026-01-01"),
					},
				],
				repairActiveOrganization: async (sessionId, organizationId) => {
					repairs.push({ sessionId, organizationId });
				},
			}),
		);

		expect(result).toEqual({
			userId: user.id,
			orgId: null,
			user,
		});
		expect(repairs).toEqual([
			{ sessionId: "session_1", organizationId: "org_oldest" },
		]);
	});

	it("returns a null org without throwing when the membership query fails", async () => {
		const result = await getSession(
			new Headers(),
			deps({
				readSession: async () => sessionRecord,
				loadMemberships: async () => {
					throw new Error("database unavailable");
				},
			}),
		);

		expect(result).toEqual({
			userId: user.id,
			orgId: null,
			user,
		});
	});
});
