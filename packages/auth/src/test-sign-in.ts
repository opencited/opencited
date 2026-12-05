import { makeSignature } from "better-auth/crypto";
import { auth, ensurePersonalOrganization } from "./auth";
import { env } from "./env";
import { isAllowedTestEmail, isTruthy, verifyTestSecret } from "./test-mode";

export type TestSignInResult =
	| { ok: true; setCookie: string }
	| { ok: false; status: 401 | 403 | 404; message: string };

export type RateLimiter = (key: string, now?: number) => boolean;

/**
 * Small fixed-window limiter for the QA route. Best effort only: serverless
 * instances each keep their own map, which is enough to stop accidental loops.
 */
export function createInMemoryRateLimiter(options: {
	limit: number;
	windowMs: number;
}): RateLimiter {
	const buckets = new Map<string, { count: number; resetAt: number }>();

	return (key, now = Date.now()) => {
		const bucket = buckets.get(key);
		if (!bucket || now >= bucket.resetAt) {
			buckets.set(key, { count: 1, resetAt: now + options.windowMs });
			return true;
		}
		if (bucket.count >= options.limit) return false;
		bucket.count += 1;
		return true;
	};
}

export const consumeTestSignInAttempt = createInMemoryRateLimiter({
	limit: 10,
	windowMs: 60_000,
});

function serializeCookie(
	name: string,
	value: string,
	attributes: {
		path?: string | undefined;
		domain?: string | undefined;
		maxAge?: number | undefined;
		expires?: Date | undefined;
		secure?: boolean | undefined;
		httpOnly?: boolean | undefined;
		sameSite?:
			| "lax"
			| "strict"
			| "none"
			| "Lax"
			| "Strict"
			| "None"
			| undefined;
	},
): string {
	const parts = [`${name}=${value}`];
	parts.push(`Path=${attributes.path ?? "/"}`);
	if (attributes.domain) parts.push(`Domain=${attributes.domain}`);
	if (attributes.maxAge !== undefined)
		parts.push(`Max-Age=${attributes.maxAge}`);
	if (attributes.expires)
		parts.push(`Expires=${attributes.expires.toUTCString()}`);
	if (attributes.httpOnly !== false) parts.push("HttpOnly");
	if (attributes.secure) parts.push("Secure");
	if (attributes.sameSite) {
		const sameSite =
			attributes.sameSite.charAt(0).toUpperCase() +
			attributes.sameSite.slice(1).toLowerCase();
		parts.push(`SameSite=${sameSite}`);
	}
	return parts.join("; ");
}

/**
 * QA-only sign-in used by the sign-in page when AUTH_TEST_MODE is on.
 * Production builds never expose this: the auth module refuses to start when
 * test mode is enabled on a production deployment.
 */
export async function createTestSignIn(params: {
	email: string;
	secret: string | undefined;
}): Promise<TestSignInResult> {
	if (!isTruthy(env.AUTH_TEST_MODE)) {
		return { ok: false, status: 404, message: "Not found" };
	}
	if (!verifyTestSecret(params.secret, env.AUTH_TEST_SECRET)) {
		return { ok: false, status: 401, message: "Invalid test secret." };
	}

	const email = params.email.trim().toLowerCase();
	if (!isAllowedTestEmail(email)) {
		return {
			ok: false,
			status: 403,
			message: "This email is not on the QA allowlist.",
		};
	}

	const context = await auth.$context;
	let foundUser = await context.internalAdapter.findUserByEmail(email);
	if (!foundUser) {
		const created = await context.internalAdapter.createUser(
			{
				email,
				name: email.split("@")[0] ?? "QA User",
				emailVerified: true,
			},
			{ method: "magic-link" },
		);
		foundUser = { user: created, accounts: [] };
	}

	await ensurePersonalOrganization(foundUser.user);

	const session = await context.internalAdapter.createSession(
		foundUser.user.id,
	);
	const signedToken = `${session.token}.${await makeSignature(
		session.token,
		context.secret,
	)}`;

	return {
		ok: true,
		setCookie: serializeCookie(
			context.authCookies.sessionToken.name,
			signedToken,
			context.authCookies.sessionToken.attributes,
		),
	};
}
