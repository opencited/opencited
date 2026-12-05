export const sampleScanReport = {
	domain: "convoform.com",
	score: 75,
	readiness: "ready" as const,
	issues: [
		{
			check: "json-ld",
			issue: "No valid schema.org JSON-LD found on the homepage",
			howToFix:
				'Add a script type="application/ld+json" block to your homepage with Organization and WebSite schema describing your brand.',
		},
		{
			check: "llms-txt",
			issue: "No llms.txt found at /llms.txt",
			howToFix:
				"Add an /llms.txt file in markdown that summarises your key pages, products, and docs so language models can understand what you offer.",
		},
	],
	probe: { status: "unavailable" as const },
};

export const sampleVerification = {
	domain: "convoform.com",
	code: "482913",
};

export const sampleMagicLink = {
	email: "owner@example.com",
	url: "https://opencited.com/api/auth/magic-link/verify?token=sample-token",
};

export const sampleOrganizationInvitation = {
	email: "teammate@example.com",
	organizationName: "Acme CRM",
	inviterName: "Ada Lovelace",
	inviterEmail: "ada@example.com",
	inviteLink: "https://opencited.com/accept-invitation/sample-invitation-id",
};
