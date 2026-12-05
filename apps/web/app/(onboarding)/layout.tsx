import { TRPCReactProvider } from "../_trpc/client";

export default function OnboardingLayout({
	children,
}: {
	children: React.ReactNode;
}) {
	return <TRPCReactProvider>{children}</TRPCReactProvider>;
}
