export type Membership = {
	organizationId: string;
	userId: string;
};

/**
 * Picks the organization a new session should start in.
 *
 * The session may already carry an active organization (for example when a
 * test session is created with an override). Keep it only when the user is
 * still a member; otherwise fall back to the user's first membership. Never
 * switch to a different organization when a valid active one is present.
 */
export function pickActiveOrganizationId(params: {
	userId: string;
	activeOrganizationId?: string | null;
	memberships: Membership[];
}): string | null {
	const memberships = params.memberships.filter(
		(membership) => membership.userId === params.userId,
	);

	if (params.activeOrganizationId) {
		const activeMembership = memberships.find(
			(membership) => membership.organizationId === params.activeOrganizationId,
		);
		if (activeMembership) return params.activeOrganizationId;
	}

	return memberships[0]?.organizationId ?? null;
}

export function organizationNameForUser(user: {
	name?: string | null;
	email: string;
}): string {
	const name = user.name?.trim();
	if (name) return name;
	const localPart = user.email.split("@")[0]?.trim();
	return localPart ? localPart : "Personal";
}

const SLUG_SUFFIX_LENGTH = 6;

export function organizationSlugForUser(email: string): string {
	const localPart =
		email
			.split("@")[0]
			?.toLowerCase()
			.replace(/[^a-z0-9]+/g, "-")
			.replace(/^-+|-+$/g, "") || "user";
	const suffix = crypto
		.randomUUID()
		.replace(/-/g, "")
		.slice(0, SLUG_SUFFIX_LENGTH);
	return `${localPart}-${suffix}`;
}
