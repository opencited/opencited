import { defaultLogger } from "@opencited/logger";
import {
	buildMagicLinkEmail,
	buildOrganizationInvitationEmail,
} from "@opencited/transactional-email";
import { Resend } from "resend";
import { env } from "./env";

const logger = defaultLogger.withContext({ component: "auth-email" });

export function getAuthFromEmail(): string {
	const from = env.AUTH_FROM_EMAIL ?? env.SCAN_FROM_EMAIL;
	if (!from) {
		throw new Error(
			"Set AUTH_FROM_EMAIL (or SCAN_FROM_EMAIL as a fallback) to send authentication email.",
		);
	}
	return from;
}

function assertFromAddress(from: string): void {
	if (
		env.VERCEL_ENV === "production" &&
		from.toLowerCase().endsWith("@resend.dev")
	) {
		logger.error(
			"Auth email is using an @resend.dev from-address in production. Verify a sending domain in Resend and set AUTH_FROM_EMAIL or SCAN_FROM_EMAIL.",
		);
		throw new Error(
			"Auth email is misconfigured: production cannot send from an @resend.dev address.",
		);
	}
}

function assertResendSent(
	result: Awaited<ReturnType<Resend["emails"]["send"]>>,
): void {
	if (result.error) {
		throw new Error(
			result.error.message || "Failed to send authentication email.",
		);
	}
	if (!result.data?.id) {
		throw new Error("Failed to send authentication email.");
	}
}

export async function sendMagicLinkEmail(params: {
	email: string;
	url: string;
}): Promise<void> {
	const from = getAuthFromEmail();
	assertFromAddress(from);
	const email = await buildMagicLinkEmail(params);
	const resend = new Resend(env.RESEND_API_KEY);
	assertResendSent(
		await resend.emails.send({
			from,
			to: params.email,
			subject: email.subject,
			text: email.text,
			html: email.html,
		}),
	);
}

export async function sendOrganizationInvitationEmail(params: {
	email: string;
	organizationName: string;
	inviterName: string;
	inviterEmail: string;
	inviteLink: string;
}): Promise<void> {
	const from = getAuthFromEmail();
	assertFromAddress(from);
	const email = await buildOrganizationInvitationEmail(params);
	const resend = new Resend(env.RESEND_API_KEY);
	assertResendSent(
		await resend.emails.send({
			from,
			to: params.email,
			subject: email.subject,
			text: email.text,
			html: email.html,
		}),
	);
}
