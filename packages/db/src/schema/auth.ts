import { defineRelationsPart } from "drizzle-orm";
import {
	bigint,
	boolean,
	index,
	integer,
	pgTable,
	text,
	timestamp,
} from "drizzle-orm/pg-core";
import {
	createInsertSchema,
	createSelectSchema,
	createUpdateSchema,
} from "drizzle-orm/zod";
import { z } from "zod";
import { createdAt, id, updatedAt } from "./common-fields";

export const userTable = pgTable("user", {
	id: id,
	name: text("name").notNull(),
	email: text("email").notNull().unique(),
	emailVerified: boolean("email_verified").default(false).notNull(),
	image: text("image"),
	createdAt: createdAt,
	updatedAt: updatedAt,
});

export const sessionTable = pgTable(
	"session",
	{
		id: id,
		expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
		token: text("token").notNull().unique(),
		createdAt: createdAt,
		updatedAt: updatedAt,
		ipAddress: text("ip_address"),
		userAgent: text("user_agent"),
		userId: text("user_id")
			.notNull()
			.references(() => userTable.id, { onDelete: "cascade" }),
		activeOrganizationId: text("active_organization_id"),
	},
	(table) => [index("session_userId_idx").on(table.userId)],
);

export const accountTable = pgTable(
	"account",
	{
		id: id,
		accountId: text("account_id").notNull(),
		providerId: text("provider_id").notNull(),
		userId: text("user_id")
			.notNull()
			.references(() => userTable.id, { onDelete: "cascade" }),
		accessToken: text("access_token"),
		refreshToken: text("refresh_token"),
		idToken: text("id_token"),
		accessTokenExpiresAt: timestamp("access_token_expires_at", {
			withTimezone: true,
		}),
		refreshTokenExpiresAt: timestamp("refresh_token_expires_at", {
			withTimezone: true,
		}),
		scope: text("scope"),
		password: text("password"),
		createdAt: createdAt,
		updatedAt: updatedAt,
	},
	(table) => [index("account_userId_idx").on(table.userId)],
);

export const verificationTable = pgTable(
	"verification",
	{
		id: id,
		identifier: text("identifier").notNull(),
		value: text("value").notNull(),
		expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
		createdAt: createdAt,
		updatedAt: updatedAt,
	},
	(table) => [index("verification_identifier_idx").on(table.identifier)],
);

export const organizationTable = pgTable("organization", {
	id: id,
	name: text("name").notNull(),
	slug: text("slug").notNull().unique(),
	logo: text("logo"),
	createdAt: createdAt,
	metadata: text("metadata"),
});

export const memberTable = pgTable(
	"member",
	{
		id: id,
		organizationId: text("organization_id")
			.notNull()
			.references(() => organizationTable.id, { onDelete: "cascade" }),
		userId: text("user_id")
			.notNull()
			.references(() => userTable.id, { onDelete: "cascade" }),
		role: text("role").default("member").notNull(),
		createdAt: createdAt,
	},
	(table) => [
		index("member_organizationId_idx").on(table.organizationId),
		index("member_userId_idx").on(table.userId),
	],
);

export const invitationTable = pgTable(
	"invitation",
	{
		id: id,
		organizationId: text("organization_id")
			.notNull()
			.references(() => organizationTable.id, { onDelete: "cascade" }),
		email: text("email").notNull(),
		role: text("role"),
		status: text("status").default("pending").notNull(),
		expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
		createdAt: createdAt,
		inviterId: text("inviter_id")
			.notNull()
			.references(() => userTable.id, { onDelete: "cascade" }),
	},
	(table) => [
		index("invitation_organizationId_idx").on(table.organizationId),
		index("invitation_email_idx").on(table.email),
	],
);

/**
 * Better Auth database rate-limit storage (`rateLimit.storage: "database"`).
 * Kept in the auth bucket so limits survive serverless cold starts.
 */
export const rateLimitTable = pgTable("rate_limit", {
	id: id,
	key: text("key").notNull().unique(),
	count: integer("count").notNull(),
	lastRequest: bigint("last_request", { mode: "number" }).notNull(),
});

export const authRelations = defineRelationsPart(
	{
		user: userTable,
		session: sessionTable,
		account: accountTable,
		verification: verificationTable,
		organization: organizationTable,
		member: memberTable,
		invitation: invitationTable,
	},
	(r) => ({
		user: {
			sessions: r.many.session({
				from: r.user.id,
				to: r.session.userId,
			}),
			accounts: r.many.account({
				from: r.user.id,
				to: r.account.userId,
			}),
			members: r.many.member({
				from: r.user.id,
				to: r.member.userId,
			}),
			invitations: r.many.invitation({
				from: r.user.id,
				to: r.invitation.inviterId,
			}),
		},
		session: {
			user: r.one.user({
				from: r.session.userId,
				to: r.user.id,
			}),
		},
		account: {
			user: r.one.user({
				from: r.account.userId,
				to: r.user.id,
			}),
		},
		organization: {
			members: r.many.member({
				from: r.organization.id,
				to: r.member.organizationId,
			}),
			invitations: r.many.invitation({
				from: r.organization.id,
				to: r.invitation.organizationId,
			}),
		},
		member: {
			organization: r.one.organization({
				from: r.member.organizationId,
				to: r.organization.id,
			}),
			user: r.one.user({
				from: r.member.userId,
				to: r.user.id,
			}),
		},
		invitation: {
			organization: r.one.organization({
				from: r.invitation.organizationId,
				to: r.organization.id,
			}),
			inviter: r.one.user({
				from: r.invitation.inviterId,
				to: r.user.id,
				alias: "inviter",
			}),
		},
	}),
);

export const authSchemaTables = {
	user: userTable,
	session: sessionTable,
	account: accountTable,
	verification: verificationTable,
	organization: organizationTable,
	member: memberTable,
	invitation: invitationTable,
	rateLimit: rateLimitTable,
};

export const userSelectSchema = createSelectSchema(userTable);
export const userBaseInsertSchema = createInsertSchema(userTable);
export const userInsertSchema = userBaseInsertSchema.extend({
	name: z.string().min(1),
	email: z.string().email(),
});
export const userUpdateSchema = createUpdateSchema(userTable);

export const sessionSelectSchema = createSelectSchema(sessionTable);
export const sessionBaseInsertSchema = createInsertSchema(sessionTable);
export const sessionUpdateSchema = createUpdateSchema(sessionTable);

export const accountSelectSchema = createSelectSchema(accountTable);
export const accountBaseInsertSchema = createInsertSchema(accountTable);
export const accountUpdateSchema = createUpdateSchema(accountTable);

export const verificationSelectSchema = createSelectSchema(verificationTable);
export const verificationBaseInsertSchema =
	createInsertSchema(verificationTable);
export const verificationUpdateSchema = createUpdateSchema(verificationTable);

export const organizationSelectSchema = createSelectSchema(organizationTable);
export const organizationBaseInsertSchema =
	createInsertSchema(organizationTable);
export const organizationInsertSchema = organizationBaseInsertSchema.extend({
	name: z.string().min(1),
	slug: z.string().min(1),
});
export const organizationUpdateSchema = createUpdateSchema(organizationTable);

export const memberSelectSchema = createSelectSchema(memberTable);
export const memberBaseInsertSchema = createInsertSchema(memberTable);
export const memberUpdateSchema = createUpdateSchema(memberTable);

export const invitationSelectSchema = createSelectSchema(invitationTable);
export const invitationBaseInsertSchema = createInsertSchema(invitationTable);
export const invitationUpdateSchema = createUpdateSchema(invitationTable);

export const rateLimitSelectSchema = createSelectSchema(rateLimitTable);
export const rateLimitBaseInsertSchema = createInsertSchema(rateLimitTable);
export const rateLimitUpdateSchema = createUpdateSchema(rateLimitTable);
