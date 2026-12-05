import { eq } from "drizzle-orm";
import { z } from "zod";
import { baseActionContextSchema } from "../context";
import { domainProjectSelectSchema, domainProjectTable } from "@opencited/db";

export const getDomainProjectInputSchema = z.object({}).optional();
export const getDomainProjectOutputSchema =
	domainProjectSelectSchema.nullable();
export const getDomainProjectContextSchema = baseActionContextSchema;

export const getDomainProjectAction = async (params: {
	ctx: z.infer<typeof getDomainProjectContextSchema>;
	organizationId: string;
}) => {
	const { ctx, organizationId } = params;

	const result = await ctx.db
		.select()
		.from(domainProjectTable)
		.where(eq(domainProjectTable.organizationId, organizationId))
		.limit(1);

	return result[0] || null;
};

export const getDomainProjectHandler = async (params: {
	ctx: z.infer<typeof getDomainProjectContextSchema>;
	organizationId: string;
}) => {
	return getDomainProjectAction(params);
};
