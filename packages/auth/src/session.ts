import { auth } from "./auth";

export type SessionUser = {
	id: string;
	name: string;
	email: string;
	image?: string | null;
};

export type SessionInfo = {
	userId: string;
	orgId: string | null;
	user: SessionUser;
};

export async function getSession(
	headers: Headers,
): Promise<SessionInfo | null> {
	const session = await auth.api.getSession({ headers });
	if (!session) return null;

	return {
		userId: session.user.id,
		orgId:
			(session.session as { activeOrganizationId?: string | null })
				.activeOrganizationId ?? null,
		user: session.user,
	};
}
