import { getSessionCookie } from "better-auth/cookies";
import { type NextRequest, NextResponse } from "next/server";

/**
 * Optimistic redirect only.
 *
 * `getSessionCookie` checks whether a session cookie exists; it does not
 * verify the signature, expiry, or active organization. Real auth checks stay
 * in the layouts and tRPC procedures. This exists so unauthenticated visitors
 * do not render the app shell before the layout redirects them.
 */
export function proxy(request: NextRequest) {
	const { pathname } = request.nextUrl;

	if (pathname.startsWith("/api/auth") || pathname.startsWith("/api/trpc")) {
		return NextResponse.next();
	}

	if (
		pathname === "/app" ||
		pathname.startsWith("/app/") ||
		pathname === "/onboarding"
	) {
		const sessionCookie = getSessionCookie(request);
		if (!sessionCookie) {
			return NextResponse.redirect(new URL("/sign-in", request.url));
		}
	}

	return NextResponse.next();
}

export const config = {
	matcher: [
		"/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)|.well-known/workflow/).*)",
		"/(api|trpc)(.*)",
	],
};
