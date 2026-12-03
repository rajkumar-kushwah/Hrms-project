import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuGroup,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
    SidebarMenu,
    SidebarMenuButton,
    SidebarMenuItem,
    useSidebar,
} from "@/components/ui/sidebar";
import {
    ChevronsUpDownIcon,
    SparklesIcon,
    BadgeCheckIcon,
    CreditCardIcon,
    BellIcon,
    LogOutIcon,
    Sun,
    Moon,
    BadgeCheck,
} from "lucide-react";
import { useAuthStore } from "@/store/auth.store";
import { LogoutUser } from "@/services/auth.service";
import { useNavigate } from "react-router-dom";
import { useTheme } from "@/providers/theme-context";
import { getUserName } from "@/utilis/roleUtils";

export function NavUser() {
    const { isMobile } = useSidebar();
    const navigate = useNavigate();
    const logout = useAuthStore((state) => state.logout);
    const user = useAuthStore((state) => state.user);

    // Hooks must run before conditional returns.
    const { dark, toggleTheme } = useTheme();

    const handleLogout = async () => {
        try {
            await LogoutUser();
            logout();
            navigate("/", { replace: true });
        } catch (error) {
            console.error(error);
        }
    };

    if (!user) return null;

    const getInitials = (name: string) => {
        return name
            .split(" ")
            .map((part) => part[0])
            .join("")
            .toUpperCase();
    };

    return (
        <SidebarMenu>
            <SidebarMenuItem>
                <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                        <SidebarMenuButton
                            size="lg"
                            className="data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground border border-transparent hover:border-[var(--logo-green)]"
                        >
                            <Avatar className="h-8 w-8 rounded-lg">
                                <AvatarImage
                                    src={user.profilePhoto ?? undefined}
                                    alt={getUserName(user)}
                                />
                                <AvatarFallback className="rounded-lg">
                                    {getInitials(getUserName(user))}
                                </AvatarFallback>
                            </Avatar>

                            <div className="grid flex-1 text-left text-sm leading-tight">
                                <span className="truncate font-medium">{getUserName(user)}</span>
                                <span className="truncate text-xs">{user.email}</span>
                            </div>

                            <ChevronsUpDownIcon className="ml-auto size-4" />
                        </SidebarMenuButton>
                    </DropdownMenuTrigger>

                    <DropdownMenuContent
                        className="w-fit border border-transparent [&_[data-slot=dropdown-menu-item]:hover]:bg-[var(--logo-green)] [&_[data-slot=dropdown-menu-item]:hover]:text-[#000]"
                        side={isMobile ? "bottom" : "right"}
                        align="end"
                        sideOffset={4}
                    >
                        <DropdownMenuLabel className="p-0 font-normal">
                            <div className="flex items-center gap-2 px-1 py-1.5 text-left text-sm">
                                <Avatar className="h-8 w-8 rounded-lg">
                                    <AvatarImage
                                        src={user.profilePhoto ?? undefined}
                                        alt={getUserName(user)}
                                    />
                                    <AvatarFallback className="rounded-lg">
                                        {getInitials(getUserName(user))}
                                    </AvatarFallback>
                                </Avatar>

                                <div className="grid flex-1 text-left text-sm leading-tight">
                                    <span className="truncate font-medium">
                                        {getUserName(user)}
                                    </span>
                                    <span className="truncate text-xs">{user.email}</span>
                                </div>
                            </div>
                        </DropdownMenuLabel>

                        <DropdownMenuSeparator />

                        <DropdownMenuItem onClick={() => navigate("/profile")}>
                            <BadgeCheck className="mr-2 h-4 w-4" />
                            Profile
                        </DropdownMenuItem>

                        <DropdownMenuGroup>
                            <DropdownMenuItem onClick={toggleTheme}>
                                {dark ? <Sun /> : <Moon />}
                                {dark ? "Light Mode" : "Dark Mode"}
                            </DropdownMenuItem>

                            <DropdownMenuItem>
                                <SparklesIcon />
                                Upgrade to Pro
                            </DropdownMenuItem>
                        </DropdownMenuGroup>

                        <DropdownMenuSeparator />

                        <DropdownMenuGroup>
                            <DropdownMenuItem>
                                <BadgeCheckIcon />
                                Account
                            </DropdownMenuItem>

                            <DropdownMenuItem>
                                <CreditCardIcon />
                                Billing
                            </DropdownMenuItem>

                            <DropdownMenuItem>
                                <BellIcon />
                                Notifications
                            </DropdownMenuItem>
                        </DropdownMenuGroup>

                        <DropdownMenuSeparator />

                        <DropdownMenuItem onClick={handleLogout}>
                            <LogOutIcon />
                            Log out
                        </DropdownMenuItem>
                    </DropdownMenuContent>
                </DropdownMenu>
            </SidebarMenuItem>
        </SidebarMenu>
    );
}
