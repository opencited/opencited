import { Button, Section, Text } from "@react-email/components";
import { EmailLayout } from "./_components/email-layout";
import { sampleOrganizationInvitation } from "../src/sample-data";

export interface OrganizationInvitationEmailProps {
	email: string;
	organizationName: string;
	inviterName: string;
	inviterEmail: string;
	inviteLink: string;
}

const intro = {
	margin: "0 0 20px",
	fontSize: "15px",
	lineHeight: "1.6",
	color: "#3f3f46",
};

const buttonWrap = {
	margin: "0 0 20px",
};

const button = {
	backgroundColor: "#18181b",
	borderRadius: "6px",
	color: "#fafafa",
	display: "inline-block",
	fontSize: "14px",
	fontWeight: "600",
	padding: "10px 18px",
	textDecoration: "none",
};

const hint = {
	margin: "0",
	fontSize: "13px",
	lineHeight: "1.5",
	color: "#71717a",
};

export function OrganizationInvitationEmail({
	email,
	organizationName,
	inviterName,
	inviterEmail,
	inviteLink,
}: OrganizationInvitationEmailProps) {
	return (
		<EmailLayout
			preview={`${inviterName} invited you to ${organizationName} on OpenCited`}
			title="You're invited to an organization"
			footerNote="You received this because someone invited this email address to an organization on OpenCited. If it wasn't you, you can safely ignore it."
		>
			<Text style={intro}>
				<strong style={{ color: "#18181b" }}>{inviterName}</strong> (
				{inviterEmail}) invited you to join{" "}
				<strong style={{ color: "#18181b" }}>{organizationName}</strong> on
				OpenCited as {email}.
			</Text>
			<Section style={buttonWrap}>
				<Button href={inviteLink} style={button}>
					Review invitation
				</Button>
			</Section>
			<Text style={hint}>
				Sign in with this email address to accept or decline. The invitation
				expires in 48 hours.
			</Text>
		</EmailLayout>
	);
}

OrganizationInvitationEmail.PreviewProps =
	sampleOrganizationInvitation satisfies OrganizationInvitationEmailProps;

export default OrganizationInvitationEmail;
