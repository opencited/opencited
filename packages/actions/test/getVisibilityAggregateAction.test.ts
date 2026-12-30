import { describe, expect, it } from "bun:test";
import {
	answerEngineTable,
	competitorTable,
	crawlBrandMentionTable,
	crawlReferenceTable,
	crawlVisibilityScoreTable,
	promptQueryCrawlTable,
} from "@opencited/db";
import { getColumns, type SQL } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";
import { getVisibilityAggregateAction } from "../src/aiVisibility/getVisibilityAggregateAction";

const PROJECT_ID = "project-1";
const COMPLETED_AT = new Date("2026-01-01T00:00:00Z");

type Row = Record<string, unknown>;

function evaluateBooleans(expression: string): boolean {
	return expression
		.split(" or ")
		.some((part) =>
			part.split(" and ").every((term) => term.trim() === "true"),
		);
}

/**
 * Applies a rendered where clause to a row, so the test runs the action's real
 * filter. Supports only what these queries use and throws on anything else.
 */
function matchesWhere(condition: SQL, table: unknown, row: Row): boolean {
	const { sql, params } = new PgDialect().sqlToQuery(condition);
	const propertyByColumn = new Map(
		Object.entries(getColumns(table as typeof promptQueryCrawlTable)).map(
			([property, column]) => [column.name, property],
		),
	);
	const columnValue = (column: string) => {
		const property = propertyByColumn.get(column);
		if (!property) throw new Error(`unknown column ${column}`);
		return row[property] ?? null;
	};
	const param = (index: string) => params[Number(index) - 1];

	let expression = sql
		.replace(/"\w+"\."(\w+)" is null/g, (_, column) =>
			String(columnValue(column) === null),
		)
		.replace(/"\w+"\."(\w+)" in \(([^)]*)\)/g, (_, column, list: string) =>
			String(
				[...list.matchAll(/\$(\d+)/g)]
					.map(([, index]) => param(index as string))
					.includes(columnValue(column)),
			),
		)
		.replace(/"\w+"\."(\w+)" = \$(\d+)/g, (_, column, index) =>
			String(columnValue(column) === param(index)),
		);
	if (!/^(?:true|false|and|or|[()\s])+$/.test(expression)) {
		throw new Error(`unsupported where clause: ${sql}`);
	}

	const innermostGroup = /\(([^()]*)\)/;
	while (innermostGroup.test(expression)) {
		expression = expression.replace(innermostGroup, (_, group) =>
			String(evaluateBooleans(group)),
		);
	}
	return evaluateBooleans(expression);
}

function createDb(rowsByTable: Map<unknown, Row[]>) {
	const result = (rows: Row[]) =>
		Object.assign(Promise.resolve(rows), { orderBy: async () => rows });

	return {
		select: () => ({
			from: (table: unknown) => {
				const rows = rowsByTable.get(table);
				if (!rows) throw new Error("unexpected table");
				return Object.assign(result(rows), {
					where: (condition: SQL) =>
						result(rows.filter((row) => matchesWhere(condition, table, row))),
				});
			},
		}),
	};
}

function crawls(
	provider: string | null,
	count: number,
	overrides: Row = {},
): Row[] {
	return Array.from({ length: count }, (_, index) => ({
		id: `${provider}-${overrides.status ?? "completed"}-${index}`,
		domainProjectId: PROJECT_ID,
		status: "completed",
		provider,
		completedAt: COMPLETED_AT,
		createdAt: COMPLETED_AT,
		...overrides,
	}));
}

function aggregate(crawlRows: Row[]) {
	const scoreFor = (crawl: Row) => {
		// Retired-engine scores differ, so counting them would move the result.
		const value = crawl.provider === "perplexity" ? 0 : 100;
		return {
			crawlId: crawl.id,
			mentionScore: value,
			positionScore: value,
			citationScore: value,
			sentimentScore: value,
			coMentionScore: value,
		};
	};
	const db = createDb(
		new Map<unknown, Row[]>([
			[promptQueryCrawlTable, crawlRows],
			[crawlVisibilityScoreTable, crawlRows.map(scoreFor)],
			[crawlBrandMentionTable, []],
			[crawlReferenceTable, []],
			[
				competitorTable,
				[
					{
						id: "competitor-1",
						domainProjectId: PROJECT_ID,
						domain: "rival.com",
						active: true,
					},
				],
			],
			[
				answerEngineTable,
				[
					{
						key: "chatgpt",
						displayName: "ChatGPT",
						status: "enabled",
						disabledReason: null,
						sortOrder: 10,
					},
				],
			],
		]),
	);

	return getVisibilityAggregateAction({
		input: { domainProjectId: PROJECT_ID },
		ctx: { db, userId: null, isAuthenticated: false },
	});
}

describe("getVisibilityAggregateAction", () => {
	it("counts completed ChatGPT and null-provider crawls but not Perplexity ones", async () => {
		const result = await aggregate([
			...crawls("chatgpt", 3),
			...crawls("chatgpt", 1, { status: "failed" }),
			...crawls(null, 4),
			...crawls("perplexity", 5),
		]);

		expect(result.totalCompletedCrawls).toBe(7);
		expect(
			result.perBrandPerEngineScores.map((score) => score.engine).sort(),
		).toEqual(["chatgpt", "unknown"]);
		expect(result.maxCrawlsPerEngine).toBe(3);
	});

	it("returns the same scores with and without Perplexity history", async () => {
		const current = [...crawls("chatgpt", 3), ...crawls(null, 3)];

		const withHistory = await aggregate([
			...current,
			...crawls("perplexity", 5),
		]);

		expect(withHistory.crossEngineScore).not.toBeNull();
		expect(withHistory).toEqual(await aggregate(current));
	});

	it("reports no score when every completed crawl is from Perplexity", async () => {
		const result = await aggregate(crawls("perplexity", 5));

		expect(result).toMatchObject({
			perBrandPerEngineScores: [],
			crossEngineScore: null,
			totalCompletedCrawls: 0,
			maxCrawlsPerEngine: 0,
		});
	});
});
