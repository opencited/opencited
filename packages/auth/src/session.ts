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

export type SessionRecord = {
	user: SessionUser;
	session: {
		id: string;
		activeOrganizationId?: string | null;
	};
};

export type GetSessionDeps = {
	readSession?: (headers: Headers) => Promise<SessionRecord | null>;
	loadMemberships?: (userId: string) => Promise<Membership[]>;
	repairActiveOrganization?: (
		sessionId: string,
		organizationId: string | null,
	) => Promise<void>;
};

type SessionApi = {
	api: {
		getSession: (options: {
			headers: Headers;
			query: { disableCookieCache: boolean };
		}) => Promise<SessionRecord | null>;
	};
};

/**
 * Builds the default session reader. The cookie cache is disabled so a stale
 * cached `activeOrganizationId` cannot bypass the membership check below.
 */
export function createSessionReader(authApi: SessionApi) {
	return (headers: Headers): Promise<SessionRecord | null> =>
		authApi.api.getSession({
			headers,
			query: { disableCookieCache: true },
		});
}

const defaultReadSession = createSessionReader(auth);

async function defaultLoadMemberships(userId: string): Promise<Membership[]> {
	const { db } = getDbInstance();
	return db
		.select({
			organizationId: memberTable.organizationId,
			userId: memberTable.userId,
			createdAt: memberTable.createdAt,
		})
		.from(memberTable)
		.where(eq(memberTable.userId, userId))
		.orderBy(asc(memberTable.createdAt));
}

async function defaultRepairActiveOrganization(
	sessionId: string,
	organizationId: string | null,
): Promise<void> {
	const { db } = getDbInstance();
	await db
		.update(sessionTable)
		.set({ activeOrganizationId: organizationId })
		.where(eq(sessionTable.id, sessionId));
}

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
	deps: GetSessionDeps = {},
): Promise<SessionInfo | null> {
	const readSession = deps.readSession ?? defaultReadSession;
	const loadMemberships = deps.loadMemberships ?? defaultLoadMemberships;
	const repairActiveOrganization =
		deps.repairActiveOrganization ?? defaultRepairActiveOrganization;

	const session = await readSession(headers);
	if (!session) return null;

	const userId = session.user.id;
	const activeOrganizationId = session.session.activeOrganizationId ?? null;

	if (!activeOrganizationId) {
		return {
			userId,
			orgId: null,
			user: session.user,
		};
	}

	let memberships: Membership[] = [];
	try {
		memberships = await loadMemberships(userId);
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
			await repairActiveOrganization(
				session.session.id,
				verified.repairedActiveOrganizationId,
			);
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
