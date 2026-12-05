import { getSession } from "@opencited/auth";
import {
	SidebarInset,
	SidebarProvider,
	ThemeProvider,
	Toaster,
} from "@opencited/ui";
import { TRPCError } from "@trpc/server";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { TRPCReactProvider } from "../_trpc/client";
import { AppSidebar } from "../components/app-sidebar";
import { createServerCaller } from "../_trpc/server";
import { ActiveCrawlIndicatorWrapper } from "../components/active-crawl-indicator-wrapper";
import { DomainProjectProvider } from "../components/domain-project-provider";

export default async function ProtectedLayout({
	children,
}: {
	children: React.ReactNode;
}) {
	const session = await getSession(await headers());

	if (!session) {
		redirect("/sign-in");
	}

	if (!session.orgId) {
		redirect("/onboarding");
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

	if (!domainProject) {
		redirect("/onboarding");
	}

	const serializedDomainProject = {
		...domainProject,
		createdAt: domainProject.createdAt.toISOString(),
		updatedAt: domainProject.updatedAt.toISOString(),
	};

	return (
		<TRPCReactProvider>
			<ThemeProvider>
				<SidebarProvider>
					<div className="flex w-full h-screen flex-row">
						<AppSidebar user={session.user} />
						<SidebarInset>
							<main className="h-full grow overflow-auto px-3 lg:px-5 lg:py-5">
								<DomainProjectProvider domainProject={serializedDomainProject}>
									{children}
								</DomainProjectProvider>
							</main>
						</SidebarInset>
					</div>
					<ActiveCrawlIndicatorWrapper domainProjectId={domainProject.id} />
				</SidebarProvider>
				<Toaster />
			</ThemeProvider>
		</TRPCReactProvider>
	);
}
