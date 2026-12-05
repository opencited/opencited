import { describe, expect, it } from "bun:test";
import {
	EMPTY_EMAIL_MESSAGE,
	MAGIC_LINK_FALLBACK_ERROR,
	requestMagicLink,
} from "./magic-link";

describe("requestMagicLink", () => {
	it("sends the trimmed email and callback URL", async () => {
		const calls: Array<{ email: string; callbackURL: string }> = [];
		const result = await requestMagicLink(
			{
				signIn: {
					magicLink: async (options) => {
						calls.push(options);
						return { error: null };
					},
				},
			},
			"  owner@example.com  ",
			"/app/dashboard",
		);

		expect(result).toEqual({ ok: true });
		expect(calls).toEqual([
			{ email: "owner@example.com", callbackURL: "/app/dashboard" },
		]);
	});

	it("rejects an empty email without calling the client", async () => {
		let called = false;
		const result = await requestMagicLink(
			{
				signIn: {
					magicLink: async () => {
						called = true;
						return { error: null };
					},
				},
			},
			"   ",
			"/app/dashboard",
		);

		expect(called).toBe(false);
		expect(result).toEqual({ ok: false, message: EMPTY_EMAIL_MESSAGE });
	});

	it("surfaces the client error message", async () => {
		const result = await requestMagicLink(
			{
				signIn: {
					magicLink: async () => ({
						error: { message: "Too many requests" },
					}),
				},
			},
			"owner@example.com",
			"/app/dashboard",
		);

		expect(result).toEqual({ ok: false, message: "Too many requests" });
	});

	it("falls back when the error has no message", async () => {
		const result = await requestMagicLink(
			{
				signIn: {
					magicLink: async () => ({ error: {} }),
				},
			},
			"owner@example.com",
			"/app/dashboard",
		);

		expect(result).toEqual({ ok: false, message: MAGIC_LINK_FALLBACK_ERROR });
	});
});
