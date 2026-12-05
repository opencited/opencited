"use client";

import { authClient } from "@opencited/auth/client";
import {
	Alert,
	AlertDescription,
	Avatar,
	AvatarFallback,
	AvatarImage,
	Badge,
	Button,
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuLabel,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
	Input,
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
	Separator,
	Skeleton,
} from "@opencited/ui";
import {
	Building2,
	Check,
	ChevronsUpDown,
	Loader2,
	Mail,
	Plus,
	UserMinus,
	Users,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useConfirmation } from "@/app/hooks/use-confirmation";
import { CreateOrganizationForm } from "./create-organization-form";

type Invitation = {
	id: string;
	email: string;
	role: string | null;
	organizationId: string;
	organizationName?: string;
	status: string;
	expiresAt: string | Date;
};

type Member = {
	id: string;
	userId: string;
	role: string;
	user?: {
		id: string;
		name: string | null;
		email: string;
		image?: string | null;
	} | null;
};

function errorMessage(error: { message?: string } | null): string {
	return error?.message ?? "Something went wrong. Try again.";
}

function pendingInvitationsOnly(
	invitations: Invitation[] | null | undefined,
): Invitation[] {
	return (invitations ?? []).filter(
		(invitation) => invitation.status === "pending",
	);
}

type ManageableRole = "admin" | "member";

function initials(name: string | null | undefined, email: string): string {
	const source = name?.trim() || email;
	return source
		.split(/[\s@._-]+/)
		.filter(Boolean)
		.slice(0, 2)
		.map((part) => part[0]?.toUpperCase() ?? "")
		.join("");
}

function MemberListSkeleton() {
	return (
		<div className="space-y-1" aria-hidden="true">
			{["member-one", "member-two", "member-three"].map((key) => (
				<div key={key} className="flex items-center gap-3 py-2.5">
					<Skeleton className="h-8 w-8 shrink-0 rounded-full" />
					<div className="flex-1 space-y-2">
						<Skeleton className="h-3 w-32" />
						<Skeleton className="h-3 w-48 max-w-full" />
					</div>
					<Skeleton className="h-5 w-14 rounded-md" />
				</div>
			))}
		</div>
	);
}

export function OrgSwitcher({
	collapsed,
	variant = "ghost",
}: {
	collapsed: boolean;
	variant?: "ghost" | "outline";
}) {
	const router = useRouter();
	const { data: organizations, isPending } = authClient.useListOrganizations();
	const { data: activeOrganization } = authClient.useActiveOrganization();
	const [switching, setSwitching] = useState<string | null>(null);
	const [createOpen, setCreateOpen] = useState(false);
	const [manageOpen, setManageOpen] = useState(false);

	async function switchOrganization(organizationId: string) {
		if (organizationId === activeOrganization?.id) return;
		setSwitching(organizationId);
		const { error } = await authClient.organization.setActive({
			organizationId,
		});
		setSwitching(null);
		if (error) return;
		router.push("/app/dashboard");
		router.refresh();
	}

	if (isPending) {
		return (
			<div className={collapsed ? "flex justify-center" : "px-2"}>
				<Skeleton
					className={collapsed ? "h-8 w-8 rounded-md" : "h-8 w-full rounded-md"}
				/>
			</div>
		);
	}

	return (
		<>
			<DropdownMenu modal={false}>
				<DropdownMenuTrigger asChild>
					<Button
						type="button"
						variant={variant}
						size="sm"
						className={
							collapsed
								? "h-8 w-8 justify-center p-0"
								: "h-9 w-full justify-start gap-2 px-2.5"
						}
						aria-label="Switch organization"
					>
						<Building2 className="size-4 shrink-0" />
						{!collapsed ? (
							<>
								<span className="truncate">
									{activeOrganization?.name ?? "Select organization"}
								</span>
								<ChevronsUpDown className="ml-auto size-3.5 shrink-0 opacity-60" />
							</>
						) : null}
					</Button>
				</DropdownMenuTrigger>
				<DropdownMenuContent align="start" className="w-64">
					<DropdownMenuLabel>Organizations</DropdownMenuLabel>
					{organizations?.length ? (
						organizations.map((organization) => (
							<DropdownMenuItem
								key={organization.id}
								onSelect={() => void switchOrganization(organization.id)}
							>
								<span className="truncate">{organization.name}</span>
								{switching === organization.id ? (
									<Loader2 className="ml-auto animate-spin" />
								) : organization.id === activeOrganization?.id ? (
									<Check className="ml-auto" />
								) : null}
							</DropdownMenuItem>
						))
					) : (
						<DropdownMenuItem disabled>No organizations yet</DropdownMenuItem>
					)}
					<DropdownMenuSeparator />
					<DropdownMenuItem
						onSelect={() => {
							// Let the menu finish closing before mounting the dialog.
							// Opening both in the same event can leave body
							// pointer-events locked after the dialog closes.
							setTimeout(() => setCreateOpen(true), 0);
						}}
					>
						<Plus />
						Create organization
					</DropdownMenuItem>
					<DropdownMenuItem
						onSelect={() => {
							setTimeout(() => setManageOpen(true), 0);
						}}
						disabled={!activeOrganization}
					>
						<Users />
						Members &amp; invitations
					</DropdownMenuItem>
				</DropdownMenuContent>
			</DropdownMenu>

			<CreateOrganizationDialog
				open={createOpen}
				onOpenChange={setCreateOpen}
			/>
			<ManageOrganizationDialog
				open={manageOpen}
				onOpenChange={setManageOpen}
				organizationId={activeOrganization?.id ?? null}
				organizationName={activeOrganization?.name ?? null}
			/>
		</>
	);
}

function CreateOrganizationDialog({
	open,
	onOpenChange,
}: {
	open: boolean;
	onOpenChange: (open: boolean) => void;
}) {
	const router = useRouter();

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="sm:max-w-md">
				<DialogHeader>
					<DialogTitle>Create organization</DialogTitle>
					<DialogDescription>
						Each organization has its own brand, prompts, and crawl history.
					</DialogDescription>
				</DialogHeader>
				<CreateOrganizationForm
					embedded
					onCreated={() => {
						onOpenChange(false);
						router.push("/onboarding");
						router.refresh();
					}}
				/>
			</DialogContent>
		</Dialog>
	);
}

function ManageOrganizationDialog({
	open,
	onOpenChange,
	organizationId,
	organizationName,
}: {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	organizationId: string | null;
	organizationName: string | null;
}) {
	const router = useRouter();
	const { confirm, dialog: confirmationDialog } = useConfirmation();
	const { data: session } = authClient.useSession();
	const [members, setMembers] = useState<Member[]>([]);
	const [invitations, setInvitations] = useState<Invitation[]>([]);
	const [received, setReceived] = useState<Invitation[]>([]);
	const [loading, setLoading] = useState(false);
	const [inviteEmail, setInviteEmail] = useState("");
	const [invitePending, setInvitePending] = useState(false);
	const [inviteMessage, setInviteMessage] = useState<string | null>(null);
	const [inviteError, setInviteError] = useState<string | null>(null);
	const [memberActionId, setMemberActionId] = useState<string | null>(null);
	const [memberError, setMemberError] = useState<string | null>(null);

	const currentMember = members.find(
		(member) => member.userId === session?.user.id,
	);
	const canManageMembers =
		currentMember?.role === "owner" || currentMember?.role === "admin";

	useEffect(() => {
		if (!open) return;
		let cancelled = false;
		setLoading(true);
		setInviteMessage(null);
		setInviteError(null);
		setMemberError(null);

		async function load() {
			const receivedResult =
				await authClient.organization.listUserInvitations();
			if (cancelled) return;
			setReceived(
				pendingInvitationsOnly(
					receivedResult.data as Invitation[] | null | undefined,
				),
			);

			if (organizationId) {
				const [membersResult, invitationsResult] = await Promise.all([
					authClient.organization.listMembers({
						query: { organizationId, limit: 50 },
					}),
					authClient.organization.listInvitations({
						query: { organizationId },
					}),
				]);
				if (cancelled) return;
				setMembers((membersResult.data?.members as Member[] | undefined) ?? []);
				setInvitations(
					pendingInvitationsOnly(
						invitationsResult.data as Invitation[] | null | undefined,
					),
				);
			}
			if (!cancelled) setLoading(false);
		}

		void load();
		return () => {
			cancelled = true;
		};
	}, [open, organizationId]);

	async function inviteMember(event: React.FormEvent<HTMLFormElement>) {
		event.preventDefault();
		if (!organizationId) return;
		setInvitePending(true);
		setInviteError(null);
		setInviteMessage(null);

		const { error } = await authClient.organization.inviteMember({
			email: inviteEmail,
			role: "member",
			organizationId,
		});
		setInvitePending(false);

		if (error) {
			setInviteError(errorMessage(error));
			return;
		}

		setInviteEmail("");
		setInviteMessage("Invitation sent.");
		const invitationsResult = await authClient.organization.listInvitations({
			query: { organizationId },
		});
		setInvitations(
			pendingInvitationsOnly(
				invitationsResult.data as Invitation[] | null | undefined,
			),
		);
	}

	async function updateMemberRole(member: Member, role: ManageableRole) {
		if (!organizationId || member.role === role) return;
		setMemberActionId(member.id);
		setMemberError(null);

		const { error } = await authClient.organization.updateMemberRole({
			memberId: member.id,
			role,
			organizationId,
		});
		setMemberActionId(null);

		if (error) {
			setMemberError(errorMessage(error));
			return;
		}

		setMembers((current) =>
			current.map((item) => (item.id === member.id ? { ...item, role } : item)),
		);
	}

	async function removeMember(member: Member) {
		if (!organizationId) return;
		const name =
			member.user?.name?.trim() || member.user?.email || "this member";
		const confirmed = await confirm({
			title: "Remove member",
			description: `${name} will lose access to this organization and its projects. This cannot be undone.`,
			confirmLabel: "Remove member",
			variant: "destructive",
		});
		if (!confirmed) return;

		setMemberActionId(member.id);
		setMemberError(null);
		const { error } = await authClient.organization.removeMember({
			memberIdOrEmail: member.id,
			organizationId,
		});
		setMemberActionId(null);

		if (error) {
			setMemberError(errorMessage(error));
			return;
		}

		setMembers((current) => current.filter((item) => item.id !== member.id));
	}

	async function acceptInvitation(invitation: Invitation) {
		const { error } = await authClient.organization.acceptInvitation({
			invitationId: invitation.id,
		});
		if (error) {
			setInviteError(errorMessage(error));
			return;
		}
		await authClient.organization.setActive({
			organizationId: invitation.organizationId,
		});
		onOpenChange(false);
		router.push("/app/dashboard");
		router.refresh();
	}

	async function declineInvitation(invitation: Invitation) {
		const { error } = await authClient.organization.rejectInvitation({
			invitationId: invitation.id,
		});
		if (error) {
			setInviteError(errorMessage(error));
			return;
		}
		setReceived((current) =>
			current.filter((item) => item.id !== invitation.id),
		);
	}

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="sm:max-w-lg">
				<DialogHeader>
					<DialogTitle>Members &amp; invitations</DialogTitle>
					<DialogDescription>
						{organizationName
							? `Manage who can access ${organizationName}.`
							: "Manage organization membership."}
					</DialogDescription>
				</DialogHeader>

				<div className="space-y-5">
					{received.length > 0 ? (
						<section className="space-y-2">
							<h3 className="text-sm font-medium">Invitations for you</h3>
							{received.map((invitation) => (
								<div
									key={invitation.id}
									className="flex flex-col gap-2 rounded-md border p-3 text-sm sm:flex-row sm:items-center sm:justify-between"
								>
									<div>
										<p className="font-medium">
											{invitation.organizationName ?? "Organization"}
										</p>
										<p className="text-xs text-muted-foreground">
											Role: {invitation.role ?? "member"}
										</p>
									</div>
									<div className="flex gap-2">
										<Button
											type="button"
											size="sm"
											onClick={() => void acceptInvitation(invitation)}
										>
											Accept
										</Button>
										<Button
											type="button"
											size="sm"
											variant="outline"
											onClick={() => void declineInvitation(invitation)}
										>
											Decline
										</Button>
									</div>
								</div>
							))}
						</section>
					) : null}

					{organizationId ? (
						<>
							<section className="space-y-2">
								<h3 className="text-sm font-medium">Invite a member</h3>
								<form
									className="flex flex-col gap-2 sm:flex-row"
									onSubmit={(event) => void inviteMember(event)}
								>
									<Input
										type="email"
										required
										placeholder="teammate@example.com"
										aria-label="Member email"
										value={inviteEmail}
										onChange={(event) => setInviteEmail(event.target.value)}
									/>
									<Button type="submit" disabled={invitePending}>
										{invitePending ? (
											<Loader2 className="animate-spin" />
										) : (
											<Mail />
										)}
										{invitePending ? "Sending" : "Send invite"}
									</Button>
								</form>
								<p className="text-xs text-muted-foreground">
									{inviteMessage ??
										"They'll join as a member and receive an email invitation."}
								</p>
								{inviteError ? (
									<Alert variant="destructive">
										<AlertDescription>{inviteError}</AlertDescription>
									</Alert>
								) : null}
							</section>

							<Separator />

							<section className="space-y-2" aria-busy={loading}>
								<h3 className="text-sm font-medium">
									Members
									{!loading && members.length > 0 ? (
										<span className="ml-1.5 font-normal text-muted-foreground">
											{members.length}
										</span>
									) : null}
								</h3>
								{memberError ? (
									<Alert variant="destructive">
										<AlertDescription>{memberError}</AlertDescription>
									</Alert>
								) : null}
								{loading ? (
									<>
										<span className="sr-only">Loading members</span>
										<MemberListSkeleton />
									</>
								) : members.length ? (
									<ul className="divide-y divide-border/60">
										{members.map((member) => {
											const name = member.user?.name?.trim() || "Member";
											const email = member.user?.email ?? member.userId;
											const isSelf = member.userId === session?.user.id;
											const canChangeRole =
												canManageMembers &&
												!isSelf &&
												(member.role === "admin" || member.role === "member");
											const canRemove =
												canManageMembers && !isSelf && member.role !== "owner";
											const isPending = memberActionId === member.id;

											return (
												<li
													key={member.id}
													className="flex items-center gap-3 py-2.5"
												>
													<Avatar className="h-8 w-8 shrink-0">
														{member.user?.image ? (
															<AvatarImage src={member.user.image} alt={name} />
														) : null}
														<AvatarFallback className="text-[10px]">
															{initials(member.user?.name, email)}
														</AvatarFallback>
													</Avatar>
													<div className="min-w-0 flex-1">
														<div className="flex items-center gap-1.5">
															<p className="truncate text-sm font-medium">
																{name}
															</p>
															{isSelf ? (
																<span className="shrink-0 text-xs text-muted-foreground">
																	You
																</span>
															) : null}
														</div>
														<p className="truncate text-xs text-muted-foreground">
															{email}
														</p>
													</div>
													<div className="flex shrink-0 items-center gap-1">
														{canChangeRole ? (
															<Select
																value={member.role}
																onValueChange={(value) =>
																	void updateMemberRole(
																		member,
																		value as ManageableRole,
																	)
																}
																disabled={isPending}
															>
																<SelectTrigger
																	className="h-8 w-[104px] text-xs"
																	aria-label={`Role for ${name}`}
																>
																	<SelectValue />
																</SelectTrigger>
																<SelectContent>
																	<SelectItem value="member">Member</SelectItem>
																	<SelectItem value="admin">Admin</SelectItem>
																</SelectContent>
															</Select>
														) : (
															<Badge
																variant={
																	member.role === "owner"
																		? "default"
																		: "secondary"
																}
															>
																{member.role}
															</Badge>
														)}
														{canRemove ? (
															<Button
																type="button"
																variant="ghost"
																size="icon"
																className="h-8 w-8"
																aria-label={`Remove ${name}`}
																disabled={isPending}
																onClick={() => void removeMember(member)}
															>
																{isPending ? (
																	<Loader2 className="animate-spin" />
																) : (
																	<UserMinus />
																)}
															</Button>
														) : null}
													</div>
												</li>
											);
										})}
									</ul>
								) : (
									<p className="text-xs text-muted-foreground">
										No members yet.
									</p>
								)}
							</section>

							{loading || invitations.length > 0 ? (
								<>
									<Separator />
									<section className="space-y-2" aria-busy={loading}>
										<h3 className="text-sm font-medium">
											Pending invitations
											{!loading && invitations.length > 0 ? (
												<span className="ml-1.5 font-normal text-muted-foreground">
													{invitations.length}
												</span>
											) : null}
										</h3>
										{loading ? (
											<>
												<span className="sr-only">Loading invitations</span>
												<div className="space-y-2" aria-hidden="true">
													<Skeleton className="h-4 w-48" />
													<Skeleton className="h-4 w-40" />
												</div>
											</>
										) : (
											<ul className="divide-y divide-border/60">
												{invitations.map((invitation) => (
													<li
														key={invitation.id}
														className="flex items-center gap-3 py-2.5 text-sm"
													>
														<span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
															<Mail className="size-3.5" />
														</span>
														<span className="min-w-0 flex-1 truncate">
															{invitation.email}
														</span>
														<Badge variant="secondary">
															{invitation.role ?? "member"}
														</Badge>
													</li>
												))}
											</ul>
										)}
									</section>
								</>
							) : null}
						</>
					) : null}
				</div>
				{confirmationDialog}
			</DialogContent>
		</Dialog>
	);
}
