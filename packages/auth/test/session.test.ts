import { describe, expect, it, spyOn } from "bun:test";
import { auth } from "../src/auth";
import { getSession, resolveVerifiedOrganization } from "../src/session";

const user = "user_1";

describe("resolveVerifiedOrganization", () => {
	it("keeps the active organization while the user is still a member", () => {
		expect(
			resolveVerifiedOrganization({
				userId: user,
				activeOrganizationId: "org_current",
				memberships: [
					{ userId: user, organizationId: "org_personal" },
					{ userId: user, organizationId: "org_current" },
				],
			}),
		).toEqual({ orgId: "org_current" });
	});

	it("denies a removed member even when another membership exists", () => {
		expect(
			resolveVerifiedOrganization({
				userId: user,
				activeOrganizationId: "org_removed",
				memberships: [{ userId: user, organizationId: "org_personal" }],
			}),
		).toEqual({
			orgId: null,
			repairedActiveOrganizationId: "org_personal",
		});
	});

	it("returns null when the organization was deleted and nothing remains", () => {
		expect(
			resolveVerifiedOrganization({
				userId: user,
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
				userId: user,
				activeOrganizationId: "org_removed",
				memberships: [
					{
						userId: user,
						organizationId: "org_newer",
						createdAt: new Date("2026-02-01"),
					},
					{
						userId: user,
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
				userId: user,
				activeOrganizationId: null,
				memberships: [{ userId: user, organizationId: "org_personal" }],
			}),
		).toEqual({ orgId: null });
	});
});

describe("getSession", () => {
	it("reads the session with the cookie cache disabled", async () => {
		const spy = spyOn(auth.api, "getSession").mockResolvedValue({
			user: {
				id: user,
				name: "Owner",
				email: "owner@example.com",
			},
			session: {
				id: "session_1",
				activeOrganizationId: null,
			},
		} as never);

		try {
			const session = await getSession(new Headers());

			expect(spy).toHaveBeenCalledWith(
				expect.objectContaining({
					query: { disableCookieCache: true },
				}),
			);
			expect(session).toEqual({
				userId: user,
				orgId: null,
				user: {
					id: user,
					name: "Owner",
					email: "owner@example.com",
				},
			});
		} finally {
			spy.mockRestore();
		}
	});
});
