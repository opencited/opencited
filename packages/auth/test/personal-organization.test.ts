import { describe, expect, it } from "bun:test";
import {
	organizationNameForUser,
	organizationSlugForUser,
	pickActiveOrganizationId,
} from "../src/personal-organization";

const email = "owner@example.com";

describe("pickActiveOrganizationId", () => {
	it("returns null when the user has no organization", () => {
		expect(
			pickActiveOrganizationId({
				userId: "user_1",
				memberships: [],
			}),
		).toBeNull();
	});

	it("returns the only organization", () => {
		expect(
			pickActiveOrganizationId({
				userId: "user_1",
				memberships: [{ userId: "user_1", organizationId: "org_personal" }],
			}),
		).toBe("org_personal");
	});

	it("keeps the already-active organization when it is still a membership", () => {
		expect(
			pickActiveOrganizationId({
				userId: "user_1",
				activeOrganizationId: "org_second",
				memberships: [
					{ userId: "user_1", organizationId: "org_first" },
					{ userId: "user_1", organizationId: "org_second" },
				],
			}),
		).toBe("org_second");
	});

	it("falls back to the first membership when the active organization is not a membership", () => {
		expect(
			pickActiveOrganizationId({
				userId: "user_1",
				activeOrganizationId: "org_stolen",
				memberships: [
					{ userId: "user_1", organizationId: "org_first" },
					{ userId: "user_1", organizationId: "org_second" },
				],
			}),
		).toBe("org_first");
	});

	it("ignores memberships belonging to another user", () => {
		expect(
			pickActiveOrganizationId({
				userId: "user_1",
				activeOrganizationId: "org_other",
				memberships: [
					{ userId: "user_2", organizationId: "org_other" },
					{ userId: "user_1", organizationId: "org_mine" },
				],
			}),
		).toBe("org_mine");
	});
});

describe("personal organization naming", () => {
	it("uses the user's name when present", () => {
		expect(organizationNameForUser({ name: "Ada Lovelace", email })).toBe(
			"Ada Lovelace",
		);
	});

	it("falls back to the email local part", () => {
		expect(organizationNameForUser({ name: null, email })).toBe("owner");
	});

	it("uses a unique short suffix after the email local part", () => {
		const first = organizationSlugForUser(email);
		const second = organizationSlugForUser(email);
		expect(first).toMatch(/^owner-[a-z0-9]{6}$/);
		expect(second).toMatch(/^owner-[a-z0-9]{6}$/);
		expect(first).not.toBe(second);
	});

	it("normalizes non-alphanumeric characters in the local part", () => {
		expect(organizationSlugForUser("Owner+QA@example.com")).toMatch(
			/^owner-qa-[a-z0-9]{6}$/,
		);
	});
});
