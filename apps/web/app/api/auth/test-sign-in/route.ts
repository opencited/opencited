import { createTestSignIn } from "@opencited/auth/test-sign-in";

export const runtime = "nodejs";

/**
 * QA-only route used by the sign-in page when AUTH_TEST_MODE is enabled.
 * The auth module refuses to start if test mode is enabled on production, and
 * `createTestSignIn` returns 404 whenever test mode is off, so this is never a
 * reachable production sign-in path.
 */
export async function POST(request: Request) {
	const body = (await request.json().catch(() => null)) as {
		email?: unknown;
		secret?: unknown;
	} | null;

	if (typeof body?.email !== "string" || typeof body.secret !== "string") {
		return Response.json(
			{ message: "Email and test secret are required." },
			{ status: 400 },
		);
	}

	const result = await createTestSignIn({
		email: body.email,
		secret: body.secret,
	});

	if (!result.ok) {
		return Response.json(
			{ message: result.message },
			{ status: result.status },
		);
	}

	const response = Response.json({ ok: true });
	response.headers.append("set-cookie", result.setCookie);
	return response;
}
