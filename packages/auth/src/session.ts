import { getDbInstance, memberTable, sessionTable } from "@opencited/db";
import { defaultLogger } from "@opencited/logger";
import { asc, eq } from "drizzle-orm";
import { auth } from "./auth";
import {
	type Membership,
	pickActiveOrganizationId,
} from "./personal-organization";

const logger = defaultLogger.withContext({ component: "auth-session" });

export type SessionUser = {
	id: string;
	name: string;
	email: string;
	image?: string | null;
};

export type SessionInfo = {
	userId: string;
	orgId: string | null;
	user: SessionUser;
};

export type VerifiedOrganization = {
	orgId: string | null;
	/**
	 * Set when the session's active organization is no longer a membership.
	 * The caller repairs the session row, but this request stays denied so a
	 * just-removed member cannot use the stale org for even one request.
	 */
	repairedActiveOrganizationId?: string | null;
};

/**
 * Verifies the session's active organization against the current membership
 * list. A missing membership (removed member, deleted organization, or a
 * stale cookie) denies the org for this request.
 */
export function resolveVerifiedOrganization(params: {
	userId: string;
	activeOrganizationId?: string | null;
	memberships: Membership[];
}): VerifiedOrganization {
	if (!params.activeOrganizationId) {
		return { orgId: null };
	}

	const memberships = params.memberships.filter(
		(membership) => membership.userId === params.userId,
	);
	const isStillMember = memberships.some(
		(membership) => membership.organizationId === params.activeOrganizationId,
	);

	if (isStillMember) {
		return { orgId: params.activeOrganizationId };
	}

	const fallback = pickActiveOrganizationId({
		userId: params.userId,
		activeOrganizationId: null,
		memberships,
	});

	return {
		orgId: null,
		repairedActiveOrganizationId: fallback,
	};
}

export async function getSession(
	headers: Headers,
): Promise<SessionInfo | null> {
	const session = await auth.api.getSession({
		headers,
		query: { disableCookieCache: true },
	});
	if (!session) return null;

	const userId = session.user.id;
	const activeOrganizationId =
		(session.session as { activeOrganizationId?: string | null })
			.activeOrganizationId ?? null;

	if (!activeOrganizationId) {
		return {
			userId,
			orgId: null,
			user: session.user,
		};
	}

	let memberships: Membership[] = [];
	try {
		const { db } = getDbInstance();
		memberships = await db
			.select({
				organizationId: memberTable.organizationId,
				userId: memberTable.userId,
				createdAt: memberTable.createdAt,
			})
			.from(memberTable)
			.where(eq(memberTable.userId, userId))
			.orderBy(asc(memberTable.createdAt));
	} catch (error) {
		logger.error("Failed to verify organization membership", {
			error: error instanceof Error ? error.message : String(error),
		});
		return {
			userId,
			orgId: null,
			user: session.user,
		};
	}

	const verified = resolveVerifiedOrganization({
		userId,
		activeOrganizationId,
		memberships,
	});

	if (verified.repairedActiveOrganizationId !== undefined) {
		try {
			const { db } = getDbInstance();
			await db
				.update(sessionTable)
				.set({
					activeOrganizationId: verified.repairedActiveOrganizationId,
				})
				.where(eq(sessionTable.id, session.session.id));
		} catch (error) {
			// Repair is best effort. Denying this request is the security
			// boundary; a failed repair only affects the next request.
			logger.error("Failed to repair active organization", {
				error: error instanceof Error ? error.message : String(error),
			});
		}
	}

	return {
		userId,
		orgId: verified.orgId,
		user: session.user,
	};
}
