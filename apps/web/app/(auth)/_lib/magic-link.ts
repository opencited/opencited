type MagicLinkClient = {
	signIn: {
		magicLink: (options: {
			email: string;
			callbackURL: string;
		}) => Promise<{ error: { message?: string } | null }>;
	};
};

export type MagicLinkRequestResult =
	| { ok: true }
	| { ok: false; message: string };

export const EMPTY_EMAIL_MESSAGE = "Enter an email address.";
export const MAGIC_LINK_FALLBACK_ERROR =
	"Could not send a sign-in link. Check the address and try again.";

export async function requestMagicLink(
	client: MagicLinkClient,
	email: string,
	callbackURL: string,
): Promise<MagicLinkRequestResult> {
	const trimmed = email.trim();
	if (!trimmed) {
		return { ok: false, message: EMPTY_EMAIL_MESSAGE };
	}

	const { error } = await client.signIn.magicLink({
		email: trimmed,
		callbackURL,
	});

	if (error) {
		return {
			ok: false,
			message: error.message || MAGIC_LINK_FALLBACK_ERROR,
		};
	}

	return { ok: true };
}
