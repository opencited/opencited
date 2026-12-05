import { describe, expect, it } from "bun:test";
import {
	buildFullReportEmail,
	buildMagicLinkEmail,
	buildOrganizationInvitationEmail,
	buildVerificationCodeEmail,
} from "../src/build-emails";

describe("scan email builders", () => {
	it("escapes HTML in user-controlled fields", async () => {
		const malicious = '<script>alert("x")</script>';
		const email = await buildFullReportEmail({
			domain: malicious,
			score: 50,
			readiness: "needs-work",
			issues: [
				{
					check: "test",
					issue: malicious,
					howToFix: malicious,
				},
			],
			probe: { status: "unavailable" },
		});
		expect(email.html).not.toContain("<script>");
		expect(email.html).toContain("&lt;script&gt;");
	});

	it("includes score, readiness badge, and structured issues in HTML", async () => {
		const email = await buildFullReportEmail({
			domain: "convoform.com",
			score: 75,
			readiness: "ready",
			issues: [
				{
					check: "json-ld",
					issue: "No valid JSON-LD found",
					howToFix: "Add Organization schema.",
				},
			],
			probe: { status: "unavailable" },
		});

		expect(email.subject).toContain("convoform.com");
		expect(email.html).toContain("75");
		expect(email.html).toContain("Ready");
		expect(email.html).toContain("json-ld");
		expect(email.html).toContain("How to fix:");
		expect(email.text).toContain("[json-ld]");
	});

	it("uses a distinct subject for visibility follow-up emails", async () => {
		const email = await buildFullReportEmail({
			domain: "oration.ai",
			score: 90,
			readiness: "ready",
			issues: [],
			probe: {
				status: "ok",
				queries: [
					{
						query: "voice AI tools",
						visibility: "visible",
						excerpt: "Oration is a voice AI platform.",
						citationUrls: ["https://oration.ai"],
					},
				],
			},
			visibilityUpdate: true,
		});
		expect(email.subject).toBe("AI visibility results for oration.ai");
	});

	it("renders a prominent verification code block", async () => {
		const email = await buildVerificationCodeEmail({
			domain: "example.com",
			code: "123456",
		});

		expect(email.html).toContain("123456");
		expect(email.html).toContain("Verify your email");
		expect(email.text).toContain("123456");
	});

	it("renders a magic sign-in link", async () => {
		const url =
			"https://opencited.com/api/auth/magic-link/verify?token=abc123&callbackURL=%2Fapp%2Fdashboard";
		const email = await buildMagicLinkEmail({
			email: "owner@example.com",
			url,
		});

		expect(email.subject).toBe("Sign in to OpenCited");
		expect(email.html).toContain("owner@example.com");
		expect(email.html).toContain(url.replaceAll("&", "&amp;"));
		expect(email.text).toContain(url);
		expect(email.html).not.toContain("waitlist");
	});

	it("renders an organization invitation with the accept link", async () => {
		const inviteLink =
			"https://opencited.com/accept-invitation/550e8400-e29b-41d4-a716-446655440000";
		const email = await buildOrganizationInvitationEmail({
			email: "teammate@example.com",
			organizationName: "Acme CRM",
			inviterName: "Ada Lovelace",
			inviterEmail: "ada@example.com",
			inviteLink,
		});

		expect(email.subject).toBe("You're invited to Acme CRM on OpenCited");
		expect(email.html).toContain("Ada Lovelace");
		expect(email.html).toContain("Acme CRM");
		expect(email.html).toContain(inviteLink);
		expect(email.text).toContain(inviteLink);
	});

	it("does not mention a waitlist in the full report footer", async () => {
		const email = await buildFullReportEmail({
			domain: "example.com",
			score: 80,
			readiness: "ready",
			issues: [],
			probe: { status: "unavailable" },
		});
		expect(email.html.toLowerCase()).not.toContain("waitlist");
		expect(email.text.toLowerCase()).not.toContain("waitlist");
	});

	it("includes the share URL when provided", async () => {
		const resultUrl =
			"https://opencited.com/scan/550e8400-e29b-41d4-a716-446655440000";
		const verification = await buildVerificationCodeEmail({
			domain: "example.com",
			code: "123456",
			resultUrl,
		});
		expect(verification.text).toContain(resultUrl);
		expect(verification.html).toContain(resultUrl);

		const report = await buildFullReportEmail({
			domain: "example.com",
			score: 80,
			readiness: "ready",
			issues: [
				{
					check: "robots",
					issue: "Missing rule",
					howToFix: "Fix robots.",
				},
			],
			probe: { status: "unavailable" },
			resultUrl,
		});
		expect(report.text).toContain(resultUrl);
		expect(report.html).toContain(resultUrl);
		expect(report.text).toContain("[robots]");
	});
});
