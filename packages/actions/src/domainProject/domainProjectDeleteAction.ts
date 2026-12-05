import { eq } from "drizzle-orm";
import { z } from "zod";
import { baseActionContextSchema } from "../context";
import { domainProjectSelectSchema, domainProjectTable } from "@opencited/db";

export const deleteDomainProjectInputSchema = z.object({});
export const deleteDomainProjectOutputSchema =
	domainProjectSelectSchema.nullable();
export const deleteDomainProjectContextSchema = baseActionContextSchema;

export const deleteDomainProjectAction = async (params: {
	ctx: z.infer<typeof deleteDomainProjectContextSchema>;
	organizationId: string;
}) => {
	const { ctx, organizationId } = params;

	const result = await ctx.db
		.delete(domainProjectTable)
		.where(eq(domainProjectTable.organizationId, organizationId))
		.returning();

	return result[0] || null;
};

export const deleteDomainProjectHandler = async (params: {
	ctx: z.infer<typeof deleteDomainProjectContextSchema>;
	organizationId: string;
}) => {
	return deleteDomainProjectAction(params);
};
