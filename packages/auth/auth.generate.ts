// Temporary Better Auth config used only to generate the Drizzle schema.
// It mirrors the production plugin list and uses an in-memory database so the
// CLI never needs a real DATABASE_URL.
import { betterAuth } from "better-auth";
import { memoryAdapter } from "better-auth/adapters/memory";
import { magicLink, oAuthProxy, organization } from "better-auth/plugins";

export const auth = betterAuth({
	secret: "schema-generation-only-secret-1234567890",
	database: memoryAdapter({}),
	plugins: [
		organization(),
		magicLink({
			sendMagicLink: async () => {},
		}),
		oAuthProxy(),
	],
});
