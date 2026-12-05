import type { SessionUser } from "@opencited/auth";
import { TooltipProvider } from "@opencited/ui";
import { TRPCError } from "@trpc/server";
import { redirect } from "next/navigation";
import { createServerCaller } from "@/app/_trpc/server";
import { BrandNameLink } from "@/app/components/brand-name";
import { CreateOrganizationForm } from "@/app/components/create-organization-form";
import { OrgSwitcher } from "@/app/components/org-switcher";
import { UserMenu } from "@/app/components/user-menu";
import { getServerSession } from "@/app/lib/server-session";
import { OnboardingWizard } from "./_components/onboarding-wizard";

export default async function OnboardingPage() {
	const session = await getServerSession();

	if (!session) {
		redirect("/sign-in");
	}

	if (!session.orgId) {
		return (
			<OnboardingShell user={session.user} showOrgSwitcher={false}>
				<CreateOrganizationForm />
			</OnboardingShell>
		);
	}

	const caller = await createServerCaller();
	let domainProject: Awaited<ReturnType<typeof caller.domainProject.get>> =
		null;
	try {
		domainProject = await caller.domainProject.get();
	} catch (error) {
		if (!(error instanceof TRPCError) || error.code !== "NOT_FOUND") {
			throw error;
		}
	}

	if (domainProject) {
		redirect("/app/dashboard");
	}

	return (
		<OnboardingShell user={session.user} showOrgSwitcher>
			<TooltipProvider>
				<OnboardingWizard />
			</TooltipProvider>
		</OnboardingShell>
	);
}

function OnboardingShell({
	user,
	showOrgSwitcher,
	children,
}: {
	user: SessionUser;
	showOrgSwitcher: boolean;
	children: React.ReactNode;
}) {
	return (
		<main className="min-h-screen p-6 sm:p-8">
			<div className="mx-auto w-full max-w-3xl">
				<div className="mb-10 flex flex-col gap-3 border-b border-border/60 pb-4 sm:flex-row sm:items-center sm:justify-between">
					<BrandNameLink className="text-lg" />
					<div className="flex w-full items-center justify-end gap-2 sm:w-auto">
						{showOrgSwitcher ? (
							<div className="min-w-0 flex-1 sm:w-56 sm:flex-none">
								<OrgSwitcher collapsed={false} variant="outline" />
							</div>
						) : null}
						<UserMenu user={user} />
					</div>
				</div>
				<div className="flex items-start justify-center">{children}</div>
			</div>
		</main>
	);
}
