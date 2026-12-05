import { drizzleAdapter } from "@better-auth/drizzle-adapter/relations-v2";
import { defaultLogger } from "@opencited/logger";
import {
	authSchemaTables,
	getDbInstance,
	memberTable,
	userTable,
} from "@opencited/db";
import { betterAuth } from "better-auth";
import { nextCookies } from "better-auth/next-js";
import { magicLink, oAuthProxy, organization } from "better-auth/plugins";
import { eq } from "drizzle-orm";
import { env } from "./env";
import { sendMagicLinkEmail, sendOrganizationInvitationEmail } from "./email";
import {
	organizationNameForUser,
	organizationSlugForUser,
	pickActiveOrganizationId,
} from "./personal-organization";
import { assertTestModeAllowed, isTruthy } from "./test-mode";

const logger = defaultLogger.withContext({ component: "auth" });

const STAGING_ORIGIN = "https://staging.opencited.com";
const VERCEL_PREVIEW_ORIGIN_PATTERN = "https://*.vercel.app";

const { db } = getDbInstance();

const googleConfigured = Boolean(
	env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET,
);

function vercelOrigins(): string[] {
	return [
		env.VERCEL_URL,
		env.VERCEL_BRANCH_URL,
		env.VERCEL_PROJECT_PRODUCTION_URL,
	]
		.filter((host): host is string => Boolean(host))
		.map((host) => `https://${host}`);
}

const productionURL = env.VERCEL_PROJECT_PRODUCTION_URL
	? `https://${env.VERCEL_PROJECT_PRODUCTION_URL}`
	: env.BETTER_AUTH_URL;

const trustedOrigins = Array.from(
	new Set([
		env.BETTER_AUTH_URL,
		"http://localhost:3000",
		STAGING_ORIGIN,
		VERCEL_PREVIEW_ORIGIN_PATTERN,
		...vercelOrigins(),
	]),
);

assertTestModeAllowed({
	testMode: isTruthy(env.AUTH_TEST_MODE),
	vercelEnv: env.VERCEL_ENV,
	nodeEnv: env.NODE_ENV,
});

type AuthUser = {
	id: string;
	name?: string | null;
	email: string;
};

/**
 * Creates the personal organization for a user who has no membership yet.
 * Safe to call more than once: it becomes a no-op once a membership exists.
 */
export async function ensurePersonalOrganization(
	user: AuthUser,
): Promise<void> {
	const existing = await db
		.select({ organizationId: memberTable.organizationId })
		.from(memberTable)
		.where(eq(memberTable.userId, user.id))
		.limit(1);

	if (existing[0]) return;

	await auth.api.createOrganization({
		body: {
			name: organizationNameForUser(user),
			slug: organizationSlugForUser(user.email),
			userId: user.id,
		},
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
		})
		.from(memberTable)
		.where(eq(memberTable.userId, userId));

	return pickActiveOrganizationId({
		userId,
		activeOrganizationId: currentActiveOrganizationId,
		memberships,
	});
}

export const auth = betterAuth({
	appName: "OpenCited",
	baseURL: env.BETTER_AUTH_URL,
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
					inviteLink: `${env.BETTER_AUTH_URL}/accept-invitation/${data.id}`,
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
