import { describe, expect, it } from "bun:test";
import { answerEngineTable } from "@opencited/db";
import {
	assertEngineEnabled,
	ENGINE_TEMPORARILY_UNAVAILABLE_REASON,
	ENGINE_UNAVAILABLE_REASON,
	EngineDisabledError,
	getAnswerEnginesAction,
	resolveAnswerEngines,
	selectEnginesForScore,
} from "../src/answerEngine";

const enabledChatgpt = {
	key: "chatgpt",
	displayName: "ChatGPT",
	status: "enabled",
	disabledReason: null,
	sortOrder: 10,
};

const disabledChatgpt = {
	...enabledChatgpt,
	status: "disabled",
	disabledReason: "ChatGPT is temporarily unavailable while we fix an issue.",
};

const unknownEngine = {
	key: "gemini",
	displayName: "Gemini",
	status: "enabled",
	disabledReason: null,
	sortOrder: 0,
};

function dbWithRows(rows: Array<Record<string, unknown>>) {
	const query = {
		orderBy: () => query,
		// biome-ignore lint/suspicious/noThenProperty: the action awaits the query builder
		then: (
			resolve: (value: typeof rows) => unknown,
			reject?: (reason: unknown) => unknown,
		) => Promise.resolve(rows).then(resolve, reject),
	};
	return {
		select: () => ({
			from: (table: unknown) => {
				if (table !== answerEngineTable) {
					throw new Error("unexpected table");
				}
				return query;
			},
		}),
	};
}

describe("resolveAnswerEngines", () => {
	it("returns an enabled row", () => {
		expect(resolveAnswerEngines([enabledChatgpt])).toEqual([
			{
				key: "chatgpt",
				displayName: "ChatGPT",
				enabled: true,
				disabledReason: null,
				sortOrder: 10,
			},
		]);
	});

	it("returns a disabled row with its reason", () => {
		expect(resolveAnswerEngines([disabledChatgpt])).toEqual([
			{
				key: "chatgpt",
				displayName: "ChatGPT",
				enabled: false,
				disabledReason: disabledChatgpt.disabledReason,
				sortOrder: 10,
			},
		]);
	});

	it("uses generic text when a disabled row has an empty reason", () => {
		const engines = resolveAnswerEngines([
			{ ...disabledChatgpt, disabledReason: "   " },
		]);

		expect(engines[0]).toMatchObject({
			enabled: false,
			disabledReason: ENGINE_TEMPORARILY_UNAVAILABLE_REASON,
		});
	});

	it("treats a missing row as disabled", () => {
		const engines = resolveAnswerEngines([]);

		expect(engines[0]).toMatchObject({
			key: "chatgpt",
			enabled: false,
			disabledReason: ENGINE_UNAVAILABLE_REASON,
			displayName: "ChatGPT",
		});
	});

	it("ignores a row whose key is not a known engine", () => {
		const engines = resolveAnswerEngines([enabledChatgpt, unknownEngine]);

		expect(engines.map((engine) => engine.key)).toEqual(["chatgpt"]);
	});
});

describe("getAnswerEnginesAction", () => {
	it("reads rows from the database and resolves them", async () => {
		const engines = await getAnswerEnginesAction({
			input: {},
			ctx: {
				db: dbWithRows([enabledChatgpt, unknownEngine]),
				userId: "user-1",
				isAuthenticated: true,
			},
		});

		expect(engines).toHaveLength(1);
		expect(engines[0]?.key).toBe("chatgpt");
		expect(engines[0]?.enabled).toBe(true);
	});
});

describe("assertEngineEnabled", () => {
	it("throws EngineDisabledError with the user-facing reason", async () => {
		const ctx = {
			db: dbWithRows([disabledChatgpt]),
			userId: "user-1",
			isAuthenticated: true,
		};

		await expect(assertEngineEnabled(ctx, "chatgpt")).rejects.toBeInstanceOf(
			EngineDisabledError,
		);

		try {
			await assertEngineEnabled(ctx, "chatgpt");
		} catch (error) {
			expect(error).toBeInstanceOf(EngineDisabledError);
			if (error instanceof EngineDisabledError) {
				expect(error.key).toBe("chatgpt");
				expect(error.displayName).toBe("ChatGPT");
				expect(error.reason).toBe(disabledChatgpt.disabledReason);
				expect(error.message).toBe(disabledChatgpt.disabledReason);
			}
		}
	});
});

describe("selectEnginesForScore", () => {
	it("includes only enabled engines", () => {
		const engines = resolveAnswerEngines([enabledChatgpt, unknownEngine]);
		expect(selectEnginesForScore(engines)).toEqual({
			includedEngines: ["chatgpt"],
			scoreIncludesPausedEngines: false,
		});
	});

	it("falls back to every engine when all engines are disabled", () => {
		const engines = resolveAnswerEngines([disabledChatgpt]);
		expect(selectEnginesForScore(engines)).toEqual({
			includedEngines: undefined,
			scoreIncludesPausedEngines: true,
		});
	});
});
