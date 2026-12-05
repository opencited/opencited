import { describe, expect, it } from "bun:test";

process.env.AUTH_TEST_MODE = "";

const { POST } = await import("./route");

function request(init?: RequestInit) {
	return new Request("http://localhost:3000/api/auth/test-sign-in", {
		method: "POST",
		...init,
	});
}

describe("POST /api/auth/test-sign-in", () => {
	it("returns 404 when test mode is off", async () => {
		const response = await POST(
			request({
				headers: { "content-type": "application/json" },
				body: JSON.stringify({ email: "qa@example.com", secret: "secret" }),
			}),
		);

		expect(response.status).toBe(404);
	});

	it("does not reveal test mode to untrusted origins when it is off", async () => {
		const response = await POST(
			request({
				headers: {
					"content-type": "application/json",
					origin: "https://evil.vercel.app",
				},
				body: JSON.stringify({
					email: "opencited-qa+test@example.com",
					secret: "secret",
				}),
			}),
		);

		expect(response.status).toBe(404);
	});
});
