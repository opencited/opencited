import { afterEach, beforeEach, describe, expect, it, spyOn } from "bun:test";
import { Crawler, type CrawlResult } from "@opencited/browser-crawler";
import {
	answerEngineTable,
	type Db,
	publicScanTable,
	scanLeadTable,
} from "@opencited/db";
import type { Logger } from "@opencited/logger";
import * as workerDb from "../src/db";
import { handleScanMentionProbeJob } from "../src/handlers/scan-mention-probe";
import { resetAnswerEngineAvailabilityCache } from "../src/lib/answer-engine-availability";
import * as rateLimiter from "../src/lib/rate-limit";
import * as publicScanProxies from "../src/lib/resolve-public-scan-proxies";

type ScanMentionProbeJob = Parameters<typeof handleScanMentionProbeJob>[0];
type EngineRow = {
	key: string;
	displayName: string;
	status: string;
	disabledReason: string | null;
	sortOrder: number;
};

const SCAN_ID = "3f0e8f5e-6f0b-4c55-9a43-0d3a5a6f7b10";
const QUERIES = ["best crm for startups", "crm alternatives", "what is a crm"];

const enabledChatgpt: EngineRow = {
	key: "chatgpt",
	displayName: "ChatGPT",
	status: "enabled",
	disabledReason: null,
	sortOrder: 10,
};

const logger: Logger = {
	info: () => {},
	warn: () => {},
	error: () => {},
	debug: () => {},
	withContext: () => logger,
	flush: async () => {},
};

/** Serves the tables the probe touches and records what it stores on the scan. */
function createDb(engineRows: EngineRow[]) {
	const scan: Record<string, unknown> = { id: SCAN_ID, domain: "acme.com" };
	const stored: Array<Record<string, unknown>> = [];

	const db = {
		select: () => ({
			from: (table: unknown) => {
				if (table === answerEngineTable) {
					return { orderBy: async () => engineRows };
				}
				if (table === publicScanTable) {
					return { where: () => ({ limit: async () => [scan] }) };
				}
				if (table === scanLeadTable) {
					// No leads waiting for a report, so no email is sent.
					return { where: async () => [] };
				}
				throw new Error("unexpected table");
			},
		}),
		update: (table: unknown) => {
			if (table !== publicScanTable) throw new Error("unexpected table");
			return {
				set: (values: Record<string, unknown>) => ({
					where: () => ({
						returning: async () => {
							stored.push(values);
							return [Object.assign(scan, values)];
						},
					}),
				}),
			};
		},
	};

	return { db: db as unknown as Db, stored };
}

function crawlResult(query: string): CrawlResult {
	return {
		content: `Acme is a popular answer to "${query}".`,
		structured: {
			inlineLinks: [{ url: "https://acme.com/", text: "Acme" }],
			sourcePanelLinks: [],
		},
	} as unknown as CrawlResult;
}

const job = {
	data: {
		publicScanId: SCAN_ID,
		domain: "acme.com",
		brandName: "Acme",
		queries: QUERIES,
	},
} as ScanMentionProbeJob;

// Spies rather than mock.module: the root test run shares one process, and
// module mocks would leak into the rate limiter and crawler tests.
describe("handleScanMentionProbeJob", () => {
	let calls: string[];
	let crawl: ReturnType<typeof spyOn<Crawler, "crawl">>;
	let rateLimit: ReturnType<typeof spyOn<typeof rateLimiter, "rateLimit">>;
	let restore: Array<() => void>;

	function useDb(engineRows: EngineRow[]) {
		const { db, stored } = createDb(engineRows);
		const withDb = spyOn(workerDb, "withDb").mockImplementation((fn) => fn(db));
		restore.push(() => withDb.mockRestore());
		return stored;
	}

	beforeEach(() => {
		calls = [];
		resetAnswerEngineAvailabilityCache();

		crawl = spyOn(Crawler.prototype, "crawl").mockImplementation(
			async ({ query, provider }) => {
				calls.push(`crawl ${provider.name}: ${query}`);
				return crawlResult(query);
			},
		);
		rateLimit = spyOn(rateLimiter, "rateLimit").mockImplementation(
			async (provider) => {
				// Settle late, so a missing await lets the crawl overtake the limiter.
				await Bun.sleep(1);
				calls.push(`rateLimit ${provider}`);
			},
		);
		const proxies = spyOn(
			publicScanProxies,
			"resolveProxiesForPublicScan",
		).mockResolvedValue([]);

		restore = [
			() => crawl.mockRestore(),
			() => rateLimit.mockRestore(),
			() => proxies.mockRestore(),
		];
	});

	afterEach(() => {
		for (const undo of restore) undo();
		resetAnswerEngineAvailabilityCache();
	});

	it("asks ChatGPT and stores one answer per query", async () => {
		const stored = useDb([enabledChatgpt]);

		await handleScanMentionProbeJob(job, logger);

		expect(crawl.mock.calls.map(([options]) => options.provider.name)).toEqual([
			"chatgpt",
			"chatgpt",
			"chatgpt",
		]);
		expect(stored).toHaveLength(1);
		expect(stored[0]).toMatchObject({
			aiMentionProbe: {
				status: "ok",
				queries: QUERIES.map((query) => ({ query, visibility: "visible" })),
			},
			probeCompletedAt: expect.any(Date),
		});
	});

	it("waits for the ChatGPT rate limiter once before each query", async () => {
		useDb([enabledChatgpt]);

		await handleScanMentionProbeJob(job, logger);

		expect(rateLimit).toHaveBeenCalledTimes(QUERIES.length);
		expect(calls).toEqual(
			QUERIES.flatMap((query) => [
				"rateLimit chatgpt",
				`crawl chatgpt: ${query}`,
			]),
		);
	});

	const unavailableEngines: Array<[string, EngineRow[]]> = [
		[
			"disabled",
			[{ ...enabledChatgpt, status: "disabled", disabledReason: "Paused." }],
		],
		["missing", []],
	];

	for (const [state, engineRows] of unavailableEngines) {
		it(`stores "unavailable" without opening a browser when ChatGPT is ${state}`, async () => {
			const stored = useDb(engineRows);

			await handleScanMentionProbeJob(job, logger);

			expect(stored).toEqual([
				{
					aiMentionProbe: { status: "unavailable" },
					probeCompletedAt: expect.any(Date),
				},
			]);
			expect(crawl).not.toHaveBeenCalled();
			expect(rateLimit).not.toHaveBeenCalled();
		});
	}
});
