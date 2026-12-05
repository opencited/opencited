import { Button, Link, Section, Text } from "@react-email/components";
import { EmailLayout } from "./_components/email-layout";
import { sampleMagicLink } from "../src/sample-data";

export interface MagicLinkEmailProps {
	email: string;
	url: string;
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

const fallback = {
	margin: "16px 0 0",
	fontSize: "12px",
	lineHeight: "1.5",
	color: "#71717a",
	wordBreak: "break-all" as const,
};

export function MagicLinkEmail({ email, url }: MagicLinkEmailProps) {
	return (
		<EmailLayout
			preview="Your OpenCited sign-in link"
			title="Sign in to OpenCited"
			footerNote="You received this because someone requested a sign-in link for this email address. If it wasn't you, you can safely ignore it."
		>
			<Text style={intro}>
				Click the button below to sign in to OpenCited as{" "}
				<strong style={{ color: "#18181b" }}>{email}</strong>.
			</Text>
			<Section style={buttonWrap}>
				<Button href={url} style={button}>
					Sign in to OpenCited
				</Button>
			</Section>
			<Text style={hint}>
				This link expires in 5 minutes and can only be used once. Do not share
				it.
			</Text>
			<Text style={fallback}>
				If the button does not work, paste this link into your browser:{" "}
				<Link href={url} style={{ color: "#18181b" }}>
					{url}
				</Link>
			</Text>
		</EmailLayout>
	);
}

MagicLinkEmail.PreviewProps = sampleMagicLink satisfies MagicLinkEmailProps;

export default MagicLinkEmail;
