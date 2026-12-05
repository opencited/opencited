import {
	getSession,
	isTestModeEnvironmentAllowed,
	isTruthy,
} from "@opencited/auth";
import { env } from "@opencited/auth/env";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { AuthForm } from "../_components/auth-form";
import { safeRedirectPath } from "../_lib/safe-redirect";

export default async function SignUpPage({
	searchParams,
}: {
	searchParams: Promise<{ redirect?: string }>;
}) {
	const params = await searchParams;
	const redirectTo = safeRedirectPath(params.redirect);
	const session = await getSession(await headers());

	if (session) {
		redirect(redirectTo);
	}

	const testMode =
		isTruthy(env.AUTH_TEST_MODE) &&
		isTestModeEnvironmentAllowed({
			vercelEnv: env.VERCEL_ENV,
			nodeEnv: env.NODE_ENV,
		});

	return (
		<AuthForm
			mode="sign-up"
			googleEnabled={Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET)}
			testMode={testMode}
			redirectTo={redirectTo}
		/>
	);
}
