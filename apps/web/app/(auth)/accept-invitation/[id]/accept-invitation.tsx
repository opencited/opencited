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
	Separator,
	Skeleton,
} from "@opencited/ui";
import { Loader2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

type InvitationDetails = {
	id: string;
	email: string;
	role: string | null;
	organizationId: string;
	organizationName: string;
	organizationSlug: string;
	inviterEmail: string;
	status: string;
	expiresAt: string | Date;
};

export function AcceptInvitation({ invitationId }: { invitationId: string }) {
	const router = useRouter();
	const { data: session, isPending: sessionPending } = authClient.useSession();
	const [invitation, setInvitation] = useState<InvitationDetails | null>(null);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState<string | null>(null);
	const [pending, setPending] = useState(false);
	const [declined, setDeclined] = useState(false);

	const signInHref = `/sign-in?redirect=${encodeURIComponent(
		`/accept-invitation/${invitationId}`,
	)}`;

	useEffect(() => {
		if (sessionPending) return;

		if (!session) {
			setLoading(false);
			return;
		}

		let cancelled = false;
		setLoading(true);
		setError(null);
		setInvitation(null);

		async function load() {
			const result = await authClient.organization.getInvitation({
				query: { id: invitationId },
			});
			if (cancelled) return;
			if (result.error) {
				setError(result.error.message ?? "This invitation could not be found.");
			} else {
				setInvitation((result.data as InvitationDetails | null) ?? null);
			}
			setLoading(false);
		}

		void load();
		return () => {
			cancelled = true;
		};
	}, [invitationId, session, sessionPending]);

	async function accept() {
		if (!invitation) return;
		setPending(true);
		setError(null);
		const { error: acceptError } =
			await authClient.organization.acceptInvitation({
				invitationId: invitation.id,
			});
		if (acceptError) {
			setPending(false);
			setError(acceptError.message ?? "Could not accept the invitation.");
			return;
		}
		await authClient.organization.setActive({
			organizationId: invitation.organizationId,
		});
		router.push("/app/dashboard");
		router.refresh();
	}

	async function decline() {
		if (!invitation) return;
		setPending(true);
		setError(null);
		const { error: declineError } =
			await authClient.organization.rejectInvitation({
				invitationId: invitation.id,
			});
		setPending(false);
		if (declineError) {
			setError(declineError.message ?? "Could not decline the invitation.");
			return;
		}
		setDeclined(true);
	}

	return (
		<div className="min-h-screen flex items-center justify-center p-6">
			<Card className="w-full max-w-md">
				<CardHeader>
					<CardTitle className="text-xl">Organization invitation</CardTitle>
					<CardDescription>
						Review the invitation before joining the organization.
					</CardDescription>
				</CardHeader>
				<CardContent className="space-y-4">
					{sessionPending || loading || (session && !invitation && !error) ? (
						<div className="space-y-2">
							<Skeleton className="h-5 w-3/4" />
							<Skeleton className="h-4 w-1/2" />
							<Skeleton className="h-9 w-full" />
						</div>
					) : !session ? (
						<>
							<p className="text-sm text-muted-foreground">
								Sign in with the email address that received the invitation to
								respond.
							</p>
							<Button asChild className="w-full">
								<Link href={signInHref}>Sign in to respond</Link>
							</Button>
						</>
					) : declined ? (
						<Alert>
							<AlertDescription>
								You declined this invitation. You can close this page.
							</AlertDescription>
						</Alert>
					) : invitation ? (
						<>
							<div className="space-y-1">
								<p className="text-sm">
									You were invited to join{" "}
									<strong>{invitation.organizationName}</strong> as{" "}
									{invitation.role ?? "member"}.
								</p>
								<p className="text-xs text-muted-foreground">
									Invited by {invitation.inviterEmail} · for {invitation.email}
								</p>
							</div>
							{error ? (
								<Alert variant="destructive">
									<AlertDescription>{error}</AlertDescription>
								</Alert>
							) : null}
							<Separator />
							<div className="flex flex-col gap-2 sm:flex-row">
								<Button
									className="flex-1"
									disabled={pending}
									onClick={() => void accept()}
								>
									{pending ? <Loader2 className="animate-spin" /> : null}
									Accept invitation
								</Button>
								<Button
									variant="outline"
									className="flex-1"
									disabled={pending}
									onClick={() => void decline()}
								>
									Decline
								</Button>
							</div>
						</>
					) : (
						<Alert variant="destructive">
							<AlertDescription>
								{error ?? "This invitation could not be found."}
							</AlertDescription>
						</Alert>
					)}
				</CardContent>
			</Card>
		</div>
	);
}
