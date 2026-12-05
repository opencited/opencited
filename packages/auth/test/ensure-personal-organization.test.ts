import { describe, expect, it } from "bun:test";
import { ensurePersonalOrganization } from "../src/auth";

type MembershipRow = {
	organizationId: string;
	userId: string;
	createdAt: Date;
};

function createFakeTransactionDb() {
	const memberships: MembershipRow[] = [];
	let queue: Promise<unknown> = Promise.resolve();

	const db = {
		transaction: async <T>(
			callback: (tx: {
				execute: () => Promise<void>;
				select: () => {
					from: () => {
						where: () => {
							limit: () => Promise<MembershipRow[]>;
						};
					};
				};
			}) => Promise<T>,
		): Promise<T> => {
			const previous = queue;
			let release: () => void = () => {};
			queue = new Promise<void>((resolve) => {
				release = resolve;
			});
			await previous;

			try {
				return await callback({
					execute: async () => {},
					select: () => ({
						from: () => ({
							where: () => ({
								limit: async () => memberships.slice(0, 1),
							}),
						}),
					}),
				});
			} finally {
				release();
			}
		},
	};

	return { db, memberships };
}

const user = {
	id: "user_1",
	name: "Owner",
	email: "owner@example.com",
};

describe("ensurePersonalOrganization", () => {
	it("creates exactly one organization when called twice in parallel", async () => {
		const { db, memberships } = createFakeTransactionDb();
		let createCalls = 0;

		const createOrganization = async (input: {
			userId: string;
			name: string;
			slug: string;
		}) => {
			// Yield so an unlocked implementation would race between the
			// membership check and the insert.
			await Promise.resolve();
			createCalls += 1;
			memberships.push({
				organizationId: `org_${createCalls}`,
				userId: input.userId,
				createdAt: new Date(),
			});
		};

		await Promise.all([
			ensurePersonalOrganization(user, {
				db: db as never,
				createOrganization,
			}),
			ensurePersonalOrganization(user, {
				db: db as never,
				createOrganization,
			}),
		]);

		expect(createCalls).toBe(1);
		expect(memberships).toHaveLength(1);
	});

	it("does nothing when a membership already exists", async () => {
		const { db, memberships } = createFakeTransactionDb();
		memberships.push({
			organizationId: "org_existing",
			userId: user.id,
			createdAt: new Date(),
		});
		let createCalls = 0;

		await ensurePersonalOrganization(user, {
			db: db as never,
			createOrganization: async () => {
				createCalls += 1;
			},
		});

		expect(createCalls).toBe(0);
	});

	it("retries a slug collision with a new suffix", async () => {
		const { db, memberships } = createFakeTransactionDb();
		const attemptedSlugs: string[] = [];

		await ensurePersonalOrganization(user, {
			db: db as never,
			createOrganization: async (input) => {
				attemptedSlugs.push(input.slug);
				if (attemptedSlugs.length < 3) {
					throw Object.assign(
						new Error("duplicate key value violates unique constraint"),
						{ code: "23505" },
					);
				}
				memberships.push({
					organizationId: "org_created",
					userId: input.userId,
					createdAt: new Date(),
				});
			},
		});

		expect(attemptedSlugs).toHaveLength(3);
		expect(new Set(attemptedSlugs).size).toBe(3);
		expect(memberships).toHaveLength(1);
	});

	it("gives up after three slug collisions", async () => {
		const { db } = createFakeTransactionDb();
		let createCalls = 0;

		await expect(
			ensurePersonalOrganization(user, {
				db: db as never,
				createOrganization: async () => {
					createCalls += 1;
					throw Object.assign(new Error("duplicate key"), { code: "23505" });
				},
			}),
		).rejects.toThrow();

		expect(createCalls).toBe(3);
	});
});
