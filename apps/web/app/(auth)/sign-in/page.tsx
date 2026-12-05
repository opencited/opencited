import { isTestModeVisible } from "@opencited/auth";
import { env } from "@opencited/auth/env";
import { redirect } from "next/navigation";
import { getServerSession } from "@/app/lib/server-session";
import { AuthForm } from "../_components/auth-form";
import { safeRedirectPath } from "../_lib/safe-redirect";

export default async function SignInPage({
	searchParams,
}: {
	searchParams: Promise<{ redirect?: string }>;
}) {
	const params = await searchParams;
	const redirectTo = safeRedirectPath(params.redirect);
	const session = await getServerSession();

	if (session) {
		redirect(redirectTo);
	}

	const testMode = isTestModeVisible({
		authTestMode: env.AUTH_TEST_MODE,
		vercelEnv: env.VERCEL_ENV,
		nodeEnv: env.NODE_ENV,
	});

	return (
		<AuthForm
			mode="sign-in"
			googleEnabled={Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET)}
			testMode={testMode}
			redirectTo={redirectTo}
		/>
	);
}
