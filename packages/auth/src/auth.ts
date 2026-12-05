import { drizzleAdapter } from "@better-auth/drizzle-adapter/relations-v2";
import {
	authSchemaTables,
	type Db,
	getDbInstance,
	memberTable,
	userTable,
} from "@opencited/db";
import { defaultLogger } from "@opencited/logger";
import { betterAuth } from "better-auth";
import { nextCookies } from "better-auth/next-js";
import { magicLink, oAuthProxy, organization } from "better-auth/plugins";
import { asc, eq, sql } from "drizzle-orm";
import { resolveBaseUrl, resolveProductionUrl } from "./base-url";
import { sendMagicLinkEmail, sendOrganizationInvitationEmail } from "./email";
import { env } from "./env";
import {
	isOrganizationSlugConflict,
	organizationNameForUser,
	organizationSlugForUser,
	pickActiveOrganizationId,
} from "./personal-organization";
import { authRateLimitOptions } from "./rate-limit";
import { assertTestModeAllowed, isTruthy } from "./test-mode";
import { buildTrustedOrigins } from "./trusted-origins";

const logger = defaultLogger.withContext({ component: "auth" });

const baseURL = resolveBaseUrl(env);
const productionURL = resolveProductionUrl(env);

export const trustedOrigins = buildTrustedOrigins(env);

const { db } = getDbInstance();

const googleConfigured = Boolean(
	env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET,
);

assertTestModeAllowed({
	testMode: isTruthy(env.AUTH_TEST_MODE),
	vercelEnv: env.VERCEL_ENV,
	nodeEnv: env.NODE_ENV,
	testSecret: env.AUTH_TEST_SECRET,
});

type AuthUser = {
	id: string;
	name?: string | null;
	email: string;
};

type EnsurePersonalOrganizationDeps = {
	db?: Pick<Db, "transaction">;
	createOrganization?: (input: {
		name: string;
		slug: string;
		userId: string;
	}) => Promise<unknown>;
};

const MAX_PERSONAL_ORGANIZATION_ATTEMPTS = 3;

/**
 * Creates the personal organization for a user who has no membership yet.
 *
 * Safe to call more than once and concurrently: the check and create run under
 * a per-user transaction advisory lock, so two parallel sign-ins cannot create
 * two personal organizations. A slug collision retries with a new random
 * suffix a couple of times.
 */
export async function ensurePersonalOrganization(
	user: AuthUser,
	deps: EnsurePersonalOrganizationDeps = {},
): Promise<void> {
	const database = deps.db ?? db;
	const createOrganization =
		deps.createOrganization ??
		(async (input) => {
			await auth.api.createOrganization({ body: input });
		});

	await database.transaction(async (tx) => {
		await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${user.id}))`);

		const existing = await tx
			.select({ organizationId: memberTable.organizationId })
			.from(memberTable)
			.where(eq(memberTable.userId, user.id))
			.limit(1);

		if (existing[0]) return;

		for (
			let attempt = 1;
			attempt <= MAX_PERSONAL_ORGANIZATION_ATTEMPTS;
			attempt++
		) {
			try {
				await createOrganization({
					name: organizationNameForUser(user),
					slug: organizationSlugForUser(user.email),
					userId: user.id,
				});
				return;
			} catch (error) {
				const isLastAttempt = attempt === MAX_PERSONAL_ORGANIZATION_ATTEMPTS;
				if (isLastAttempt || !isOrganizationSlugConflict(error)) {
					throw error;
				}
			}
		}
	});
}

async function resolveSessionActiveOrganization(
	userId: string,
	currentActiveOrganizationId?: string | null,
): Promise<string | null> {
	const userRows = await db
		.select({ name: userTable.name, email: userTable.email })
		.from(userTable)
		.where(eq(userTable.id, userId))
		.limit(1);
	const user = userRows[0];

	if (user) {
		try {
			await ensurePersonalOrganization({ id: userId, ...user });
		} catch (error) {
			logger.error("Failed to ensure personal organization", {
				error: error instanceof Error ? error.message : String(error),
			});
		}
	}

	const memberships = await db
		.select({
			organizationId: memberTable.organizationId,
			userId: memberTable.userId,
			createdAt: memberTable.createdAt,
		})
		.from(memberTable)
		.where(eq(memberTable.userId, userId))
		.orderBy(asc(memberTable.createdAt));

	return pickActiveOrganizationId({
		userId,
		activeOrganizationId: currentActiveOrganizationId,
		memberships,
	});
}

export const auth = betterAuth({
	appName: "OpenCited",
	baseURL,
	secret: env.BETTER_AUTH_SECRET,
	database: drizzleAdapter(db, {
		provider: "pg",
		schema: authSchemaTables,
	}),
	socialProviders: googleConfigured
		? {
				google: {
					clientId: env.GOOGLE_CLIENT_ID as string,
					clientSecret: env.GOOGLE_CLIENT_SECRET as string,
				},
			}
		: undefined,
	session: {
		cookieCache: {
			enabled: true,
			maxAge: 300,
		},
	},
	rateLimit: authRateLimitOptions,
	trustedOrigins,
	databaseHooks: {
		user: {
			create: {
				after: async (user) => {
					try {
						await ensurePersonalOrganization(user);
					} catch (error) {
						// The session hook retries this on the next sign-in so a
						// transient failure does not strand the user without an org.
						logger.error("Failed to create personal organization", {
							error: error instanceof Error ? error.message : String(error),
						});
					}
				},
			},
		},
		session: {
			create: {
				before: async (session) => {
					const activeOrganizationId = await resolveSessionActiveOrganization(
						session.userId,
						(session as { activeOrganizationId?: string | null })
							.activeOrganizationId,
					);
					return {
						data: {
							...session,
							activeOrganizationId,
						},
					};
				},
			},
		},
	},
	plugins: [
		organization({
			async sendInvitationEmail(data) {
				await sendOrganizationInvitationEmail({
					email: data.email,
					organizationName: data.organization.name,
					inviterName: data.inviter.user.name,
					inviterEmail: data.inviter.user.email,
					inviteLink: `${baseURL}/accept-invitation/${data.id}`,
				});
			},
		}),
		magicLink({
			async sendMagicLink(data) {
				await sendMagicLinkEmail({
					email: data.email,
					url: data.url,
				});
			},
		}),
		...(env.OAUTH_PROXY_SECRET
			? [
					oAuthProxy({
						productionURL,
						secret: env.OAUTH_PROXY_SECRET,
					}),
				]
			: []),
		nextCookies(),
	],
});
