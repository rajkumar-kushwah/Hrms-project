import React from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import {
    type ColumnDef,
    type PaginationState,
    type SortingState,
    flexRender,
    getCoreRowModel,
    getPaginationRowModel,
    getSortedRowModel,
    useReactTable,
} from "@tanstack/react-table";

import {
    Table,
    TableHeader,
    TableBody,
    TableHead,
    TableRow,
    TableCell,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";

import { MoreVertical, Eye, EyeOff, RefreshCw, ArrowUpDown } from "lucide-react";
import { toast } from "sonner";

import {
    getCompanyUsers,
    resetUserPassword,
    toggleUserStatus,
} from "@/services/companyUser.service";

import type { CompanyUser } from "@/types/companyuser.types";
import { useAuthStore } from "@/store/auth.store";

import {
    formatRole,
    getUserName,
    canViewModule,
    canEditInModule,
    canDeleteInModule,
    isSuperAdminRole,
} from "@/utilis/roleUtils";

import UserAvatar from "@/pages/common/UserAvatar";

const MODULE_NAME = "company-users";

// Reset password validation
const resetPasswordSchema = z.object({
    password: z.string().min(6, "Password must be at least 6 characters"),
});

type ResetPasswordValues = z.infer<typeof resetPasswordSchema>;

// Extract error message safely
const getErrorMessage = (error: unknown, fallback: string): string => {
    if (
        typeof error === "object" &&
        error !== null &&
        "message" in error &&
        typeof error.message === "string"
    ) {
        return error.message;
    }

    return fallback;
};

const Users = () => {
    const [users, setUsers] = React.useState<CompanyUser[]>([]);
    const [resetOpen, setResetOpen] = React.useState(false);
    const [selectedUser, setSelectedUser] = React.useState<CompanyUser | null>(null);

    const [showPassword, setShowPassword] = React.useState(false);
    const [isLoading, setIsLoading] = React.useState(true);
    const [isRefreshing, setIsRefreshing] = React.useState(false);
    const [searchQuery, setSearchQuery] = React.useState("");

    const [sorting, setSorting] = React.useState<SortingState>([]);
    const [pagination, setPagination] = React.useState<PaginationState>({
        pageIndex: 0,
        pageSize: 10,
    });

    const { user: currentUser } = useAuthStore();

    // PBAC permissions
    const isSuperAdmin = isSuperAdminRole(currentUser);

    const canViewUsers = canViewModule(currentUser, MODULE_NAME);
    const canEditUsers = canEditInModule(currentUser, MODULE_NAME);
    const canDeleteUsers = canDeleteInModule(currentUser, MODULE_NAME);

    const canToggleUserStatus = isSuperAdmin && canDeleteUsers;
    const canShowActions = canEditUsers || canToggleUserStatus;

    // Password form
    const {
        register,
        handleSubmit,
        reset,
        formState: { errors, isSubmitting },
    } = useForm<ResetPasswordValues>({
        resolver: zodResolver(resetPasswordSchema),
        defaultValues: {
            password: "",
        },
    });

    // Fetch users
    const fetchUsers = React.useCallback(async () => {
        try {
            const res = await getCompanyUsers();
            setUsers(res.data.data);
        } catch (error: unknown) {
            toast.error(getErrorMessage(error, "Failed to load users"));
        }
    }, []);

    // Initial loading
    React.useEffect(() => {
        if (!canViewUsers) {
            setIsLoading(false);
            return;
        }

        let isMounted = true;

        const loadUsers = async () => {
            try {
                const res = await getCompanyUsers();

                if (isMounted) {
                    setUsers(res.data.data);
                }
            } catch (error: unknown) {
                if (isMounted) {
                    toast.error(getErrorMessage(error, "Failed to load users"));
                }
            } finally {
                if (isMounted) {
                    setIsLoading(false);
                }
            }
        };

        void loadUsers();

        return () => {
            isMounted = false;
        };
    }, [canViewUsers]);

    // Refresh users
    const handleRefresh = async () => {
        setIsRefreshing(true);

        try {
            await fetchUsers();
        } finally {
            setIsRefreshing(false);
        }
    };

    // Search users
    const filteredUsers = React.useMemo(() => {
        const query = searchQuery.trim().toLowerCase();

        if (!query) return users;

        return users.filter(
            (user) =>
                getUserName(user).toLowerCase().includes(query) ||
                user.email.toLowerCase().includes(query) ||
                (user.company?.name ?? "").toLowerCase().includes(query),
        );
    }, [users, searchQuery]);

    // Toggle active / inactive
    const handleToggleStatus = React.useCallback(
        async (user: CompanyUser) => {
            if (!canToggleUserStatus) {
                toast.error("You don't have permission to modify users");
                return;
            }

            if (user.id === currentUser?.id) return;

            try {
                const res = await toggleUserStatus(user.id);

                toast.success(res.data.message);

                setUsers((prev) =>
                    prev.map((item) =>
                        item.id === user.id ? { ...item, isActive: !item.isActive } : item,
                    ),
                );
            } catch (error: unknown) {
                toast.error(getErrorMessage(error, "Failed to toggle status"));
            }
        },
        [canToggleUserStatus, currentUser?.id],
    );

    // Reset password
    const handleResetPassword = async (data: ResetPasswordValues) => {
        if (!canEditUsers || !selectedUser) return;

        try {
            await resetUserPassword(selectedUser.id, data.password);

            toast.success("Password reset successfully!");

            setResetOpen(false);
            setSelectedUser(null);
            setShowPassword(false);
            reset();
        } catch (error: unknown) {
            toast.error(getErrorMessage(error, "Failed to reset password"));
        }
    };

    // Close reset dialog
    const handleDialogChange = (open: boolean) => {
        setResetOpen(open);

        if (!open) {
            setSelectedUser(null);
            setShowPassword(false);
            reset();
        }
    };

    // Table columns
    const columns = React.useMemo<ColumnDef<CompanyUser>[]>(() => {
        const tableColumns: ColumnDef<CompanyUser>[] = [
            {
                id: "serial",
                header: "#",
                cell: ({ row }) => pagination.pageIndex * pagination.pageSize + row.index + 1,
                enableSorting: false,
            },
            {
                id: "name",
                accessorFn: (row) => getUserName(row),
                header: "Name",
                cell: ({ row }) => (
                    <div className="flex min-w-[160px] items-center gap-3">
                        <UserAvatar user={row.original} size="sm" />
                        <span className="truncate font-medium">{getUserName(row.original)}</span>
                    </div>
                ),
            },
            {
                accessorKey: "email",
                header: "Email",
                cell: ({ row }) => row.original.email,
            },
            {
                id: "company",
                accessorFn: (row) => row.company?.name ?? "",
                header: "Company",
                cell: ({ row }) => row.original.company?.name ?? "—",
            },
            {
                id: "role",
                accessorFn: (row) => formatRole(row.role),
                header: "Role",
                cell: ({ row }) => <Badge variant="outline">{formatRole(row.original.role)}</Badge>,
            },
            {
                id: "status",
                accessorFn: (row) => (row.isActive ? "Active" : "Inactive"),
                header: "Status",
                cell: ({ row }) => (
                    <Badge
                        className={
                            row.original.isActive
                                ? "bg-green-100 text-green-700"
                                : "bg-red-100 text-red-700"
                        }
                    >
                        {row.original.isActive ? "Active" : "Inactive"}
                    </Badge>
                ),
            },
            {
                id: "createdAt",
                accessorFn: (row) => new Date(row.createdAt).getTime(),
                header: "Created At",
                cell: ({ row }) => new Date(row.original.createdAt).toLocaleDateString(),
            },
        ];

        if (canShowActions) {
            tableColumns.push({
                id: "actions",
                header: "Actions",
                enableSorting: false,
                cell: ({ row }) => {
                    const user = row.original;

                    return (
                        <div className="sticky right-0 bg-card">
                            <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                    <Button variant="ghost" className="p-2">
                                        <MoreVertical className="h-4 w-4" />
                                    </Button>
                                </DropdownMenuTrigger>

                                <DropdownMenuContent align="end">
                                    {canToggleUserStatus && (
                                        <DropdownMenuItem
                                            className="cursor-pointer"
                                            variant="destructive"
                                            onClick={() => void handleToggleStatus(user)}
                                            disabled={user.id === currentUser?.id}
                                        >
                                            {user.isActive ? "Deactivate" : "Activate"}
                                        </DropdownMenuItem>
                                    )}

                                    {canEditUsers && (
                                        <DropdownMenuItem
                                            className="cursor-pointer"
                                            onClick={() => {
                                                setSelectedUser(user);
                                                setResetOpen(true);
                                            }}
                                        >
                                            Reset Password
                                        </DropdownMenuItem>
                                    )}
                                </DropdownMenuContent>
                            </DropdownMenu>
                        </div>
                    );
                },
            });
        }

        return tableColumns;
    }, [
        canShowActions,
        canToggleUserStatus,
        canEditUsers,
        currentUser?.id,
        pagination.pageIndex,
        pagination.pageSize,
        handleToggleStatus,
    ]);

    // TanStack Table
    // eslint-disable-next-line react-hooks/incompatible-library
    const table = useReactTable({
        data: filteredUsers,
        columns,
        state: {
            sorting,
            pagination,
        },
        onSortingChange: setSorting,
        onPaginationChange: setPagination,
        getCoreRowModel: getCoreRowModel(),
        getSortedRowModel: getSortedRowModel(),
        getPaginationRowModel: getPaginationRowModel(),
    });

    // Reset pagination when search changes
    React.useEffect(() => {
        setPagination((prev) => ({
            ...prev,
            pageIndex: 0,
        }));
    }, [searchQuery]);

    // Hide page without view permission
    if (!canViewUsers) return null;

    return (
        <div className="flex flex-col gap-4">
            {/* Reset Password Dialog */}
            <Dialog open={resetOpen} onOpenChange={handleDialogChange}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Reset Password — {selectedUser?.name}</DialogTitle>

                        <DialogDescription>
                            Reset password for {selectedUser?.name}
                        </DialogDescription>
                    </DialogHeader>

                    <form
                        onSubmit={handleSubmit(handleResetPassword)}
                        className="flex flex-col gap-3"
                    >
                        <Label htmlFor="newPassword">New Password</Label>

                        <div className="relative">
                            <Input
                                id="newPassword"
                                type={showPassword ? "text" : "password"}
                                placeholder="Min 6 characters"
                                autoComplete="new-password"
                                className="pr-10"
                                {...register("password")}
                            />

                            <button
                                type="button"
                                onClick={() => setShowPassword((prev) => !prev)}
                                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground transition hover:text-foreground"
                                aria-label={showPassword ? "Hide password" : "Show password"}
                            >
                                {showPassword ? (
                                    <EyeOff className="h-4 w-4" />
                                ) : (
                                    <Eye className="h-4 w-4" />
                                )}
                            </button>
                        </div>

                        {errors.password && (
                            <p className="text-sm text-destructive">{errors.password.message}</p>
                        )}

                        <Button
                            type="submit"
                            variant="add"
                            className="cursor-pointer"
                            disabled={isSubmitting}
                        >
                            {isSubmitting ? "Resetting..." : "Reset Password"}
                        </Button>
                    </form>
                </DialogContent>
            </Dialog>

            {/* Search and Refresh */}
            <div className="mb-2 flex items-center justify-between">
                <Input
                    type="search"
                    name="company-users-search"
                    autoComplete="off"
                    placeholder="Search user name..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-64"
                />

                <Button
                    className="cursor-pointer gap-2"
                    variant="add"
                    size="sm"
                    onClick={handleRefresh}
                    disabled={isLoading || isRefreshing}
                    title="Refresh users"
                >
                    <RefreshCw className={isRefreshing ? "animate-spin" : ""} />
                    <span>Refresh</span>
                </Button>
            </div>

            {/* Users Table */}
            <div className="grid w-full grid-cols-1 overflow-x-auto rounded border bg-card p-2">
                <Table>
                    <TableHeader className="bg-muted">
                        {table.getHeaderGroups().map((headerGroup) => (
                            <TableRow key={headerGroup.id}>
                                {headerGroup.headers.map((header) => (
                                    <TableHead
                                        key={header.id}
                                        className={
                                            header.column.id === "actions"
                                                ? "sticky right-0 z-10 bg-muted"
                                                : ""
                                        }
                                    >
                                        {header.isPlaceholder ? null : header.column.getCanSort() ? (
                                            <Button
                                                variant="ghost"
                                                className="-ml-3 h-8 cursor-pointer"
                                                onClick={header.column.getToggleSortingHandler()}
                                            >
                                                {flexRender(
                                                    header.column.columnDef.header,
                                                    header.getContext(),
                                                )}
                                                <ArrowUpDown className="ml-2 h-4 w-4" />
                                            </Button>
                                        ) : (
                                            flexRender(
                                                header.column.columnDef.header,
                                                header.getContext(),
                                            )
                                        )}
                                    </TableHead>
                                ))}
                            </TableRow>
                        ))}
                    </TableHeader>

                    <TableBody>
                        {isLoading ? (
                            <TableRow>
                                <TableCell
                                    colSpan={table.getVisibleLeafColumns().length}
                                    className="py-8 text-center"
                                >
                                    <div className="flex items-center justify-center gap-2 text-muted-foreground">
                                        <RefreshCw className="h-4 w-4 animate-spin" />
                                        Loading users...
                                    </div>
                                </TableCell>
                            </TableRow>
                        ) : table.getRowModel().rows.length > 0 ? (
                            table.getRowModel().rows.map((row) => (
                                <TableRow key={row.id}>
                                    {row.getVisibleCells().map((cell) => (
                                        <TableCell
                                            key={cell.id}
                                            className={
                                                cell.column.id === "actions"
                                                    ? "sticky right-0 bg-card"
                                                    : ""
                                            }
                                        >
                                            {flexRender(
                                                cell.column.columnDef.cell,
                                                cell.getContext(),
                                            )}
                                        </TableCell>
                                    ))}
                                </TableRow>
                            ))
                        ) : (
                            <TableRow>
                                <TableCell
                                    colSpan={table.getVisibleLeafColumns().length}
                                    className="py-8 text-center text-muted-foreground"
                                >
                                    No users found
                                </TableCell>
                            </TableRow>
                        )}
                    </TableBody>
                </Table>
            </div>

            {/* Pagination */}
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <span>Rows per page</span>

                    <Select
                        value={String(pagination.pageSize)}
                        onValueChange={(value) => table.setPageSize(Number(value))}
                    >
                        <SelectTrigger className="h-8 w-[75px]">
                            <SelectValue />
                        </SelectTrigger>

                        <SelectContent position="popper">
                            <SelectItem value="10">10</SelectItem>
                            <SelectItem value="20">20</SelectItem>
                            <SelectItem value="50">50</SelectItem>
                        </SelectContent>
                    </Select>

                    <span>
                        Showing{" "}
                        {filteredUsers.length === 0
                            ? 0
                            : pagination.pageIndex * pagination.pageSize + 1}{" "}
                        to{" "}
                        {Math.min(
                            (pagination.pageIndex + 1) * pagination.pageSize,
                            filteredUsers.length,
                        )}{" "}
                        of {filteredUsers.length}
                    </span>
                </div>

                <div className="flex items-center gap-2">
                    <Button
                        variant="outline"
                        size="sm"
                        className="cursor-pointer"
                        onClick={() => table.previousPage()}
                        disabled={!table.getCanPreviousPage()}
                    >
                        Previous
                    </Button>

                    <span className="text-sm text-muted-foreground">
                        Page {pagination.pageIndex + 1} of {Math.max(table.getPageCount(), 1)}
                    </span>

                    <Button
                        variant="outline"
                        size="sm"
                        className="cursor-pointer"
                        onClick={() => table.nextPage()}
                        disabled={!table.getCanNextPage()}
                    >
                        Next
                    </Button>
                </div>
            </div>
        </div>
    );
};

export default Users;
