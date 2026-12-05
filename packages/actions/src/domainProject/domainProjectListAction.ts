import { eq } from "drizzle-orm";
import { z } from "zod";
import { baseActionContextSchema } from "../context";
import { domainProjectSelectSchema, domainProjectTable } from "@opencited/db";

export const listDomainProjectInputSchema = z.object({});
export const listDomainProjectOutputSchema = domainProjectSelectSchema.array();
export const listDomainProjectContextSchema = baseActionContextSchema;

export const listDomainProjectAction = async (params: {
	ctx: z.infer<typeof listDomainProjectContextSchema>;
	organizationId: string;
}) => {
	const { ctx, organizationId } = params;

	const result = await ctx.db
		.select()
		.from(domainProjectTable)
		.where(eq(domainProjectTable.organizationId, organizationId));

	return result;
};

export const listDomainProjectHandler = async (params: {
	ctx: z.infer<typeof listDomainProjectContextSchema>;
	organizationId: string;
}) => {
	return listDomainProjectAction(params);
};
