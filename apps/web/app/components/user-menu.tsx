"use client";

import { authClient } from "@opencited/auth/client";
import {
	Avatar,
	AvatarFallback,
	AvatarImage,
	Button,
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuLabel,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from "@opencited/ui";
import { LogOut } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

type User = {
	id: string;
	name: string;
	email: string;
	image?: string | null;
};

function initials(name: string, email: string): string {
	const fromName = name
		.split(/\s+/)
		.filter(Boolean)
		.slice(0, 2)
		.map((part) => part[0]?.toUpperCase() ?? "")
		.join("");
	if (fromName) return fromName;
	return email.slice(0, 2).toUpperCase();
}

export function UserMenu({ user }: { user: User }) {
	const router = useRouter();
	const [signingOut, setSigningOut] = useState(false);

	async function signOut() {
		setSigningOut(true);
		await authClient.signOut();
		setSigningOut(false);
		router.push("/");
		router.refresh();
	}

	return (
		<DropdownMenu>
			<DropdownMenuTrigger asChild>
				<Button
					type="button"
					variant="ghost"
					size="icon"
					className="h-8 w-8 shrink-0"
					aria-label="Open user menu"
				>
					<Avatar className="h-6 w-6">
						{user.image ? (
							<AvatarImage src={user.image} alt={user.name} />
						) : null}
						<AvatarFallback className="text-[10px]">
							{initials(user.name, user.email)}
						</AvatarFallback>
					</Avatar>
				</Button>
			</DropdownMenuTrigger>
			<DropdownMenuContent align="end" className="w-56">
				<DropdownMenuLabel className="font-normal">
					<p className="truncate text-sm font-medium">{user.name}</p>
					<p className="truncate text-xs text-muted-foreground">{user.email}</p>
				</DropdownMenuLabel>
				<DropdownMenuSeparator />
				<DropdownMenuItem disabled={signingOut} onSelect={() => void signOut()}>
					<LogOut />
					{signingOut ? "Signing out" : "Sign out"}
				</DropdownMenuItem>
			</DropdownMenuContent>
		</DropdownMenu>
	);
}
