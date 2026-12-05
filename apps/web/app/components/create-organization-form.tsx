"use client";

import { authClient } from "@opencited/auth/client";
import {
	Alert,
	AlertDescription,
	Button,
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
	Input,
	Label,
} from "@opencited/ui";
import { Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

function slugify(value: string): string {
	return value
		.toLowerCase()
		.trim()
		.replace(/[^a-z0-9]+/g, "-")
		.replace(/^-+|-+$/g, "");
}

function randomSuffix(): string {
	return crypto.randomUUID().replace(/-/g, "").slice(0, 4);
}

export function CreateOrganizationForm({
	onCreated,
	embedded = false,
}: {
	onCreated?: (organizationId: string) => void;
	embedded?: boolean;
}) {
	const router = useRouter();
	const [name, setName] = useState("");
	const [slug, setSlug] = useState(() => `workspace-${randomSuffix()}`);
	const [slugEdited, setSlugEdited] = useState(false);
	const [pending, setPending] = useState(false);
	const [error, setError] = useState<string | null>(null);

	async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
		event.preventDefault();
		setPending(true);
		setError(null);

		const created = await authClient.organization.create({ name, slug });
		if (created.error) {
			setPending(false);
			setError(
				created.error.message ??
					"Could not create the organization. Try a different slug.",
			);
			return;
		}

		const active = await authClient.organization.setActive({
			organizationId: created.data.id,
		});
		if (active.error) {
			setPending(false);
			setError(
				active.error.message ?? "Could not switch to the new organization.",
			);
			return;
		}

		if (onCreated) {
			onCreated(created.data.id);
			return;
		}

		router.push("/onboarding");
		router.refresh();
	}

	const form = (
		<form className="space-y-4" onSubmit={onSubmit}>
			<div className="space-y-1.5">
				<Label htmlFor="organization-name">Name</Label>
				<Input
					id="organization-name"
					required
					placeholder="Acme CRM"
					value={name}
					onChange={(event) => {
						const nextName = event.target.value;
						setName(nextName);
						if (!slugEdited) {
							const base = slugify(nextName);
							setSlug(
								base
									? `${base}-${randomSuffix()}`
									: `workspace-${randomSuffix()}`,
							);
						}
					}}
				/>
			</div>
			<div className="space-y-1.5">
				<Label htmlFor="organization-slug">Slug</Label>
				<Input
					id="organization-slug"
					required
					placeholder="acme-crm"
					value={slug}
					onChange={(event) => {
						setSlugEdited(true);
						setSlug(slugify(event.target.value));
					}}
				/>
				<p className="text-xs text-muted-foreground">
					Used in URLs. Letters, numbers, and dashes only.
				</p>
			</div>
			{error ? (
				<Alert variant="destructive">
					<AlertDescription>{error}</AlertDescription>
				</Alert>
			) : null}
			<Button type="submit" className="w-full" disabled={pending}>
				{pending ? <Loader2 className="animate-spin" /> : null}
				{pending ? "Creating organization" : "Create organization"}
			</Button>
		</form>
	);

	if (embedded) return form;

	return (
		<Card className="w-full max-w-md">
			<CardHeader>
				<CardTitle className="text-xl">Create your organization</CardTitle>
				<CardDescription>
					Organizations keep each brand, its prompts, and its crawls separate.
					You can create more later.
				</CardDescription>
			</CardHeader>
			<CardContent>{form}</CardContent>
		</Card>
	);
}
