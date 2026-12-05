import { TRPCError } from "@trpc/server";
import { cache } from "react";
import { notFound } from "next/navigation";
import { createServerCaller } from "@/app/_trpc/server";

export const loadPublicScanResult = cache(async (scanId: string) => {
	try {
		const caller = await createServerCaller();
		return await caller.scan.publicResult(scanId);
	} catch (error) {
		if (
			error instanceof TRPCError &&
			(error.code === "NOT_FOUND" || error.code === "BAD_REQUEST")
		) {
			notFound();
		}
		throw error;
	}
});
