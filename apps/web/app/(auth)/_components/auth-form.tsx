"use client";

import { authClient } from "@opencited/auth/client";
import {
	Alert,
	AlertDescription,
	Button,
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
	Input,
	Label,
	Separator,
} from "@opencited/ui";
import { Loader2 } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import {
	SIGN_IN_URL,
	SIGN_UP_URL,
} from "@/app/components/landing/landing-links";
import { requestMagicLink } from "../_lib/magic-link";

type Mode = "sign-in" | "sign-up";

const RESEND_COOLDOWN_SECONDS = 30;

export function AuthForm({
	mode,
	googleEnabled,
	testMode,
	redirectTo,
}: {
	mode: Mode;
	googleEnabled: boolean;
	testMode: boolean;
	redirectTo: string;
}) {
	const [email, setEmail] = useState("");
	const [pending, setPending] = useState(false);
	const [sent, setSent] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const [cooldown, setCooldown] = useState(0);

	const [testSecret, setTestSecret] = useState("");
	const [testPending, setTestPending] = useState(false);
	const [testError, setTestError] = useState<string | null>(null);

	useEffect(() => {
		if (cooldown <= 0) return;
		const timer = setInterval(() => {
			setCooldown((value) => Math.max(0, value - 1));
		}, 1000);
		return () => clearInterval(timer);
	}, [cooldown]);

	async function submitMagicLink() {
		setPending(true);
		setError(null);
		const result = await requestMagicLink(authClient, email, redirectTo);
		setPending(false);

		if (!result.ok) {
			setError(result.message);
			return;
		}

		setSent(true);
		setCooldown(RESEND_COOLDOWN_SECONDS);
	}

	async function signInWithGoogle() {
		setError(null);
		const { error: socialError } = await authClient.signIn.social({
			provider: "google",
			callbackURL: redirectTo,
		});
		if (socialError) {
			setError(socialError.message ?? "Google sign-in could not be started.");
		}
	}

	async function signInWithTestMode() {
		setTestPending(true);
		setTestError(null);
		const response = await fetch("/api/auth/test-sign-in", {
			method: "POST",
			headers: { "content-type": "application/json" },
			body: JSON.stringify({ email, secret: testSecret }),
		});
		if (!response.ok) {
			const body = (await response.json().catch(() => null)) as {
				message?: string;
			} | null;
			setTestPending(false);
			setTestError(body?.message ?? "Test sign-in failed.");
			return;
		}
		window.location.assign(redirectTo);
	}

	const title =
		mode === "sign-up"
			? "Create your OpenCited account"
			: "Sign in to OpenCited";
	const alternateHref = mode === "sign-up" ? SIGN_IN_URL : SIGN_UP_URL;
	const alternateLabel =
		mode === "sign-up" ? "Already have an account?" : "Need an account?";

	return (
		<div className="min-h-screen flex items-center justify-center p-6">
			<Card className="w-full max-w-sm">
				<CardHeader>
					<CardTitle className="text-xl">{title}</CardTitle>
					<CardDescription>
						We&apos;ll email you a one-time sign-in link. No password needed.
					</CardDescription>
				</CardHeader>
				<CardContent className="space-y-5">
					{googleEnabled ? (
						<>
							<Button
								type="button"
								variant="outline"
								className="w-full"
								onClick={signInWithGoogle}
							>
								Continue with Google
							</Button>
							<div className="flex items-center gap-3">
								<Separator className="flex-1" />
								<span className="text-xs text-muted-foreground">or</span>
								<Separator className="flex-1" />
							</div>
						</>
					) : null}

					<form
						className="space-y-3"
						onSubmit={(event) => {
							event.preventDefault();
							if (pending || cooldown > 0) return;
							void submitMagicLink();
						}}
					>
						<div className="space-y-1.5">
							<Label htmlFor="email">Email</Label>
							<Input
								id="email"
								name="email"
								type="email"
								autoComplete="email"
								required
								placeholder="you@example.com"
								value={email}
								onChange={(event) => setEmail(event.target.value)}
							/>
						</div>
						<Button
							type="submit"
							className="w-full"
							disabled={pending || (sent && cooldown > 0)}
						>
							{pending ? <Loader2 className="animate-spin" /> : null}
							{pending
								? "Sending link"
								: sent
									? cooldown > 0
										? `Resend in ${cooldown}s`
										: "Resend link"
									: "Email me a sign-in link"}
						</Button>
					</form>

					{sent ? (
						<Alert>
							<AlertDescription>
								Check your inbox for a link to {email}. It expires in 5 minutes.{" "}
								{cooldown > 0
									? `You can resend in ${cooldown}s.`
									: "You can request another link now."}
							</AlertDescription>
						</Alert>
					) : null}

					{error ? (
						<Alert variant="destructive">
							<AlertDescription>{error}</AlertDescription>
						</Alert>
					) : null}

					{testMode ? (
						<div className="space-y-3 border-t pt-5">
							<p className="text-xs text-muted-foreground">
								QA bypass. Only allowlisted QA addresses can sign in here.
							</p>
							<form
								className="space-y-3"
								onSubmit={(event) => {
									event.preventDefault();
									void signInWithTestMode();
								}}
							>
								<div className="space-y-1.5">
									<Label htmlFor="test-secret">Test secret</Label>
									<Input
										id="test-secret"
										type="password"
										autoComplete="off"
										required
										value={testSecret}
										onChange={(event) => setTestSecret(event.target.value)}
									/>
								</div>
								<Button
									type="submit"
									variant="secondary"
									className="w-full"
									disabled={testPending}
								>
									{testPending ? <Loader2 className="animate-spin" /> : null}
									{testPending ? "Signing in" : "Test sign in"}
								</Button>
							</form>
							{testError ? (
								<Alert variant="destructive">
									<AlertDescription>{testError}</AlertDescription>
								</Alert>
							) : null}
						</div>
					) : null}

					<p className="text-sm text-muted-foreground">
						{alternateLabel}{" "}
						<Link href={alternateHref} className="text-foreground underline">
							{mode === "sign-up" ? "Sign in" : "Sign up"}
						</Link>
					</p>
				</CardContent>
			</Card>
		</div>
	);
}
