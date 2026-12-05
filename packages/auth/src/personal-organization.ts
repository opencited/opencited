export type Membership = {
	organizationId: string;
	userId: string;
	createdAt?: Date | string | null;
};

function createdAtTime(value: Date | string | null | undefined): number | null {
	if (!value) return null;
	const time = value instanceof Date ? value.getTime() : Date.parse(value);
	return Number.isFinite(time) ? time : null;
}

function oldestFirst(memberships: Membership[]): Membership[] {
	return memberships
		.map((membership, index) => ({
			membership,
			index,
			time: createdAtTime(membership.createdAt),
		}))
		.sort((a, b) => {
			if (a.time === null && b.time === null) return a.index - b.index;
			if (a.time === null) return 1;
			if (b.time === null) return -1;
			return a.time - b.time || a.index - b.index;
		})
		.map(({ membership }) => membership);
}

/**
 * Picks the organization a new session should start in.
 *
 * The session may already carry an active organization (for example when a
 * test session is created with an override). Keep it only when the user is
 * still a member; otherwise fall back to the user's oldest membership.
 * Memberships are ordered by `member.createdAt` when the timestamp is
 * available, so the personal organization wins over later invitations.
 */
export function pickActiveOrganizationId(params: {
	userId: string;
	activeOrganizationId?: string | null;
	memberships: Membership[];
}): string | null {
	const memberships = oldestFirst(
		params.memberships.filter(
			(membership) => membership.userId === params.userId,
		),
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

/**
 * True when organization creation failed because the random slug already
 * exists. Better Auth checks the slug first (`ORGANIZATION_ALREADY_EXISTS`),
 * but a concurrent request can still surface the Postgres unique violation.
 */
export function isOrganizationSlugConflict(error: unknown): boolean {
	if (error && typeof error === "object") {
		const code = (error as { code?: unknown }).code;
		if (code === "23505") return true;
		const bodyCode = (error as { body?: { code?: unknown } }).body?.code;
		if (bodyCode === "ORGANIZATION_ALREADY_EXISTS") return true;
	}

	const message = error instanceof Error ? error.message : String(error);
	return /ORGANIZATION_ALREADY_EXISTS|duplicate key value violates unique constraint|organization_slug/i.test(
		message,
	);
}
