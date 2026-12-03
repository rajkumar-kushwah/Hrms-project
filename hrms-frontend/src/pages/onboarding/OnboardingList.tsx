import React from "react";
import { useNavigate } from "react-router-dom";
import {
    flexRender,
    getCoreRowModel,
    getPaginationRowModel,
    getSortedRowModel,
    useReactTable,
    type ColumnDef,
    type SortingState,
} from "@tanstack/react-table";
import {
    ArrowUpDown,
    ChevronLeft,
    ChevronRight,
    ChevronsLeft,
    ChevronsRight,
    MoreVertical,
} from "lucide-react";
import { toast } from "sonner";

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
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import {
    AlertDialog,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from "@/components/ui/alert-dialog";

import { getOnboardingList, startOnboarding, resetOnboarding } from "@/services/onboarding.service";
import type { OnboardingEmployee, OnboardingStatus } from "@/types/onboardingList.types";
import { useAuthStore } from "@/store/auth.store";
import {
    getUserName,
    isSuperAdminRole,
    canViewModule,
    canCreateInModule,
    canDeleteInModule,
} from "@/utilis/roleUtils";
import { CompanySelector } from "../common/CompanySelector";
import UserAvatar from "../common/UserAvatar";

const MODULE_NAME = "onboarding";

const OnboardingList = () => {
    const navigate = useNavigate();
    const { user } = useAuthStore();

    const isSuperAdmin = isSuperAdminRole(user);

    const canViewOnboarding = canViewModule(user, MODULE_NAME);
    const canCreateOnboarding = canCreateInModule(user, MODULE_NAME);
    const canDeleteOnboarding = canDeleteInModule(user, MODULE_NAME);

    const [selectedCompanyId, setSelectedCompanyId] = React.useState("");
    const [onboardings, setOnboardings] = React.useState<OnboardingEmployee[]>([]);

    const [searchQuery, setSearchQuery] = React.useState("");
    const [statusFilter, setStatusFilter] = React.useState("all");
    const [loading, setLoading] = React.useState(false);

    const [sorting, setSorting] = React.useState<SortingState>([]);
    const [pageSize, setPageSize] = React.useState("10");

    const [resetDialogOpen, setResetDialogOpen] = React.useState(false);
    const [selectedOnboarding, setSelectedOnboarding] = React.useState<OnboardingEmployee | null>(
        null,
    );

    const loadOnboardings = React.useCallback(async () => {
        if (!canViewOnboarding) return;

        if (isSuperAdmin && !selectedCompanyId) {
            setOnboardings([]);
            setLoading(false);
            return;
        }

        try {
            setLoading(true);

            const res = await getOnboardingList(
                isSuperAdmin ? selectedCompanyId : undefined,
                statusFilter === "all" ? undefined : statusFilter,
            );

            setOnboardings(res.data ?? []);
        } catch (err: unknown) {
            const message =
                err instanceof Error ? err.message : "Failed to load onboarding records";

            toast.error(message);
            setOnboardings([]);
        } finally {
            setLoading(false);
        }
    }, [canViewOnboarding, isSuperAdmin, selectedCompanyId, statusFilter]);

    React.useEffect(() => {
        void loadOnboardings();
    }, [loadOnboardings]);

    const handleStatusFilter = (value: string) => {
        setStatusFilter(value);
    };

    const handleStartOnboarding = React.useCallback(
        async (userId: string) => {
            if (!canCreateOnboarding) {
                toast.error("You don't have permission to start onboarding");
                return;
            }

            try {
                await startOnboarding(userId, isSuperAdmin ? selectedCompanyId : undefined);

                toast.success("Onboarding started successfully");
                await loadOnboardings();
            } catch (err: unknown) {
                toast.error(err instanceof Error ? err.message : "Failed to start onboarding");
            }
        },
        [canCreateOnboarding, isSuperAdmin, selectedCompanyId, loadOnboardings],
    );

    const handleResetOnboarding = async () => {
        if (!canDeleteOnboarding) {
            toast.error("You don't have permission to reset onboarding");
            return;
        }

        if (!selectedOnboarding) return;

        try {
            await resetOnboarding(
                selectedOnboarding.userId,
                isSuperAdmin ? selectedCompanyId : undefined,
            );

            toast.success("Onboarding reset successfully");

            setResetDialogOpen(false);
            setSelectedOnboarding(null);

            await loadOnboardings();
        } catch (err: unknown) {
            toast.error(err instanceof Error ? err.message : "Failed to reset onboarding");
        }
    };

    const filteredOnboardings = React.useMemo(() => {
        const search = searchQuery.trim().toLowerCase();

        if (!search) return onboardings;

        return onboardings.filter(
            (item) =>
                getUserName(item.user).toLowerCase().includes(search) ||
                (item.user.employeeCode ?? "").toLowerCase().includes(search) ||
                (item.user.designation ?? "").toLowerCase().includes(search),
        );
    }, [onboardings, searchQuery]);

    const getStatusBadge = (status: OnboardingStatus) => {
        if (status === "COMPLETED") {
            return <Badge className="bg-green-100 text-green-700">Completed</Badge>;
        }

        if (status === "ON_HOLD") {
            return <Badge className="bg-yellow-100 text-yellow-700">On Hold</Badge>;
        }

        return <Badge className="bg-blue-100 text-blue-700">In Progress</Badge>;
    };

    const getStageBadge = (stage: string) => (
        <Badge variant="outline">{stage.replace(/_/g, " ")}</Badge>
    );

    const formatDate = (date?: string | null) => {
        if (!date) return "—";

        return new Date(date).toLocaleDateString("en-IN");
    };

    const hasActions = canCreateOnboarding || canViewOnboarding || canDeleteOnboarding;

    const columns = React.useMemo<ColumnDef<OnboardingEmployee>[]>(
        () => [
            {
                id: "serialNumber",
                header: "#",
                cell: ({ row }) => row.index + 1,
                enableSorting: false,
            },
            {
                id: "employee",
                accessorFn: (row) => getUserName(row.user),
                header: ({ column }) => (
                    <Button
                        variant="ghost"
                        className="h-8 px-1"
                        onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
                    >
                        Employee
                        <ArrowUpDown className="ml-2 h-4 w-4" />
                    </Button>
                ),
                cell: ({ row }) => (
                    <div className="flex min-w-[160px] items-center gap-3">
                        <UserAvatar user={row.original.user} size="sm" />
                        <span className="truncate font-medium">
                            {getUserName(row.original.user)}
                        </span>
                    </div>
                ),
            },
            {
                id: "employeeCode",
                accessorFn: (row) => row.user.employeeCode ?? "",
                header: ({ column }) => (
                    <Button
                        variant="ghost"
                        className="h-8 px-1"
                        onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
                    >
                        Code
                        <ArrowUpDown className="ml-2 h-4 w-4" />
                    </Button>
                ),
                cell: ({ row }) => row.original.user.employeeCode ?? "—",
            },
            {
                id: "designation",
                accessorFn: (row) => row.user.designation ?? "",
                header: ({ column }) => (
                    <Button
                        variant="ghost"
                        className="h-8 px-1"
                        onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
                    >
                        Designation
                        <ArrowUpDown className="ml-2 h-4 w-4" />
                    </Button>
                ),
                cell: ({ row }) => row.original.user.designation ?? "—",
            },
            {
                accessorKey: "currentStage",
                header: ({ column }) => (
                    <Button
                        variant="ghost"
                        className="h-8 px-1"
                        onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
                    >
                        Current Stage
                        <ArrowUpDown className="ml-2 h-4 w-4" />
                    </Button>
                ),
                cell: ({ row }) => getStageBadge(row.original.currentStage),
            },
            {
                accessorKey: "progressPercent",
                header: ({ column }) => (
                    <Button
                        variant="ghost"
                        className="h-8 px-1"
                        onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
                    >
                        Progress
                        <ArrowUpDown className="ml-2 h-4 w-4" />
                    </Button>
                ),
                cell: ({ row }) => (
                    <span className="font-medium">{row.original.progressPercent}%</span>
                ),
            },
            {
                accessorKey: "status",
                header: ({ column }) => (
                    <Button
                        variant="ghost"
                        className="h-8 px-1"
                        onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
                    >
                        Status
                        <ArrowUpDown className="ml-2 h-4 w-4" />
                    </Button>
                ),
                cell: ({ row }) => getStatusBadge(row.original.status),
            },
            {
                id: "startDate",
                accessorFn: (row) => (row.startDate ? new Date(row.startDate).getTime() : 0),
                header: ({ column }) => (
                    <Button
                        variant="ghost"
                        className="h-8 px-1"
                        onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
                    >
                        Start Date
                        <ArrowUpDown className="ml-2 h-4 w-4" />
                    </Button>
                ),
                cell: ({ row }) => formatDate(row.original.startDate),
            },
            {
                id: "targetDate",
                accessorFn: (row) => (row.targetDate ? new Date(row.targetDate).getTime() : 0),
                header: ({ column }) => (
                    <Button
                        variant="ghost"
                        className="h-8 px-1"
                        onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
                    >
                        Target Date
                        <ArrowUpDown className="ml-2 h-4 w-4" />
                    </Button>
                ),
                cell: ({ row }) => formatDate(row.original.targetDate),
            },
            ...(hasActions
                ? [
                      {
                          id: "actions",
                          header: () => "Actions",
                          enableSorting: false,
                          cell: ({ row }: { row: { original: OnboardingEmployee } }) => {
                              const item = row.original;

                              return (
                                  <DropdownMenu>
                                      <DropdownMenuTrigger asChild>
                                          <Button
                                              variant="ghost"
                                              size="icon"
                                              aria-label="Onboarding actions"
                                          >
                                              <MoreVertical className="h-4 w-4" />
                                          </Button>
                                      </DropdownMenuTrigger>

                                      <DropdownMenuContent align="end">
                                          {canViewOnboarding && (
                                              <DropdownMenuItem
                                                  onClick={() => {
                                                      const detailUrl = isSuperAdmin
                                                          ? `/onboarding/${item.userId}?companyId=${encodeURIComponent(selectedCompanyId)}`
                                                          : `/onboarding/${item.userId}`;

                                                      navigate(detailUrl);
                                                  }}
                                              >
                                                  Continue Onboarding
                                              </DropdownMenuItem>
                                          )}

                                          {canCreateOnboarding && item.status !== "COMPLETED" && (
                                              <DropdownMenuItem
                                                  onClick={() =>
                                                      void handleStartOnboarding(item.userId)
                                                  }
                                              >
                                                  Restart Onboarding
                                              </DropdownMenuItem>
                                          )}

                                          {canDeleteOnboarding && (
                                              <DropdownMenuItem
                                                  variant="destructive"
                                                  onClick={() => {
                                                      setSelectedOnboarding(item);
                                                      setResetDialogOpen(true);
                                                  }}
                                              >
                                                  Reset Onboarding
                                              </DropdownMenuItem>
                                          )}
                                      </DropdownMenuContent>
                                  </DropdownMenu>
                              );
                          },
                      } satisfies ColumnDef<OnboardingEmployee>,
                  ]
                : []),
        ],
        [
            hasActions,
            canViewOnboarding,
            canCreateOnboarding,
            canDeleteOnboarding,
            isSuperAdmin,
            selectedCompanyId,
            navigate,
            handleStartOnboarding,
        ],
    );

    // eslint-disable-next-line react-hooks/incompatible-library
    const table = useReactTable({
        data: filteredOnboardings,
        columns,
        state: {
            sorting,
            pagination: {
                pageIndex: 0,
                pageSize: Number(pageSize),
            },
        },
        onSortingChange: setSorting,
        getCoreRowModel: getCoreRowModel(),
        getSortedRowModel: getSortedRowModel(),
        getPaginationRowModel: getPaginationRowModel(),
    });

    React.useEffect(() => {
        table.setPageSize(Number(pageSize));
    }, [pageSize, table]);

    if (!canViewOnboarding) return null;

    return (
        <div className="flex flex-col gap-4">
            {/* Filters */}
            <div className="flex flex-col gap-2">
                <div className="flex flex-wrap items-center gap-3">
                    {isSuperAdmin && (
                        <div className="w-full max-w-60">
                            <CompanySelector
                                selectedCompanyId={selectedCompanyId}
                                onCompanyChange={(companyId) => {
                                    setSelectedCompanyId(companyId);
                                    setOnboardings([]);
                                }}
                            />
                        </div>
                    )}

                    <Input
                        type="search"
                        placeholder="Search name, code or designation..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        autoComplete="off"
                        className="h-9 w-full sm:w-72"
                    />

                    <Select value={statusFilter} onValueChange={handleStatusFilter}>
                        <SelectTrigger className="h-9 w-40">
                            <SelectValue placeholder="Status" />
                        </SelectTrigger>

                        <SelectContent position="popper">
                            <SelectItem value="all">All Status</SelectItem>
                            <SelectItem value="IN_PROGRESS">In Progress</SelectItem>
                            <SelectItem value="ON_HOLD">On Hold</SelectItem>
                            <SelectItem value="COMPLETED">Completed</SelectItem>
                        </SelectContent>
                    </Select>
                </div>

                {isSuperAdmin && !selectedCompanyId && (
                    <p className="text-sm text-muted-foreground">
                        Select a company to view and manage onboarding records.
                    </p>
                )}
            </div>

            {/* Reset Confirmation Dialog */}
            {canDeleteOnboarding && (
                <AlertDialog
                    open={resetDialogOpen}
                    onOpenChange={(open) => {
                        setResetDialogOpen(open);

                        if (!open) {
                            setSelectedOnboarding(null);
                        }
                    }}
                >
                    <AlertDialogContent>
                        <AlertDialogHeader>
                            <AlertDialogTitle>
                                Reset Onboarding? {getUserName(selectedOnboarding?.user)}
                            </AlertDialogTitle>

                            <AlertDialogDescription>
                                This will delete{" "}
                                <span className="font-bold">
                                    {getUserName(selectedOnboarding?.user)}
                                </span>
                                's current onboarding checklist and reset the onboarding process.
                                The employee can then be started again using the latest configured
                                checklist templates.
                            </AlertDialogDescription>
                        </AlertDialogHeader>

                        <AlertDialogFooter>
                            <AlertDialogCancel className="cursor-pointer">Cancel</AlertDialogCancel>

                            <Button
                                onClick={() => void handleResetOnboarding()}
                                className="cursor-pointer bg-[var(--logo-green)] text-black hover:bg-[var(--logo-green)]/80"
                            >
                                Reset Onboarding
                            </Button>
                        </AlertDialogFooter>
                    </AlertDialogContent>
                </AlertDialog>
            )}

            {/* Table */}
            <div className="grid w-full grid-cols-1 overflow-hidden rounded border bg-card">
                <div className="h-full overflow-auto">
                    <Table>
                        <TableHeader className="sticky top-0 z-10 bg-muted">
                            {table.getHeaderGroups().map((headerGroup) => (
                                <TableRow key={headerGroup.id}>
                                    {headerGroup.headers.map((header) => (
                                        <TableHead
                                            key={header.id}
                                            className={
                                                header.column.id === "actions"
                                                    ? "sticky right-0 min-w-25 bg-muted"
                                                    : header.column.id === "employee"
                                                      ? "min-w-37.5"
                                                      : header.column.id === "designation"
                                                        ? "min-w-35"
                                                        : "min-w-25"
                                            }
                                        >
                                            {header.isPlaceholder
                                                ? null
                                                : flexRender(
                                                      header.column.columnDef.header,
                                                      header.getContext(),
                                                  )}
                                        </TableHead>
                                    ))}
                                </TableRow>
                            ))}
                        </TableHeader>

                        <TableBody>
                            {loading && (
                                <TableRow>
                                    <TableCell
                                        colSpan={columns.length}
                                        className="py-8 text-center text-muted-foreground"
                                    >
                                        Loading onboarding records...
                                    </TableCell>
                                </TableRow>
                            )}

                            {!loading &&
                                table.getRowModel().rows.length > 0 &&
                                table.getRowModel().rows.map((row, index) => (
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
                                                {cell.column.id === "serialNumber"
                                                    ? table.getState().pagination.pageIndex *
                                                          table.getState().pagination.pageSize +
                                                      index +
                                                      1
                                                    : flexRender(
                                                          cell.column.columnDef.cell,
                                                          cell.getContext(),
                                                      )}
                                            </TableCell>
                                        ))}
                                    </TableRow>
                                ))}

                            {!loading && table.getRowModel().rows.length === 0 && (
                                <TableRow>
                                    <TableCell
                                        colSpan={columns.length}
                                        className="py-10 text-center"
                                    >
                                        <div className="flex flex-col items-center gap-1">
                                            <p className="font-medium">
                                                {isSuperAdmin && !selectedCompanyId
                                                    ? "Select a company first"
                                                    : "No onboarding records found"}
                                            </p>

                                            <p className="text-sm text-muted-foreground">
                                                {isSuperAdmin && !selectedCompanyId
                                                    ? "Choose a company to view its onboarding records."
                                                    : "Configure onboarding checklist templates and start onboarding for an employee."}
                                            </p>
                                        </div>
                                    </TableCell>
                                </TableRow>
                            )}
                        </TableBody>
                    </Table>
                </div>
            </div>

            {/* Pagination */}
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <span>Rows per page</span>

                    <Select
                        value={pageSize}
                        onValueChange={(value) => {
                            setPageSize(value);
                            table.setPageIndex(0);
                        }}
                    >
                        <SelectTrigger className="h-8 w-18">
                            <SelectValue />
                        </SelectTrigger>

                        <SelectContent position="popper">
                            <SelectItem value="10">10</SelectItem>
                            <SelectItem value="20">20</SelectItem>
                            <SelectItem value="50">50</SelectItem>
                        </SelectContent>
                    </Select>

                    <span>
                        {filteredOnboardings.length > 0
                            ? `${table.getState().pagination.pageIndex * table.getState().pagination.pageSize + 1}–${Math.min(
                                  (table.getState().pagination.pageIndex + 1) *
                                      table.getState().pagination.pageSize,
                                  filteredOnboardings.length,
                              )} of ${filteredOnboardings.length}`
                            : "0 records"}
                    </span>
                </div>

                <div className="flex items-center justify-end gap-1">
                    <Button
                        variant="outline"
                        size="icon"
                        className="h-8 w-8"
                        onClick={() => table.setPageIndex(0)}
                        disabled={!table.getCanPreviousPage()}
                        aria-label="First page"
                    >
                        <ChevronsLeft className="h-4 w-4" />
                    </Button>

                    <Button
                        variant="outline"
                        size="icon"
                        className="h-8 w-8"
                        onClick={() => table.previousPage()}
                        disabled={!table.getCanPreviousPage()}
                        aria-label="Previous page"
                    >
                        <ChevronLeft className="h-4 w-4" />
                    </Button>

                    <span className="px-2 text-sm">
                        Page {table.getState().pagination.pageIndex + 1} of{" "}
                        {Math.max(table.getPageCount(), 1)}
                    </span>

                    <Button
                        variant="outline"
                        size="icon"
                        className="h-8 w-8"
                        onClick={() => table.nextPage()}
                        disabled={!table.getCanNextPage()}
                        aria-label="Next page"
                    >
                        <ChevronRight className="h-4 w-4" />
                    </Button>

                    <Button
                        variant="outline"
                        size="icon"
                        className="h-8 w-8"
                        onClick={() => table.setPageIndex(Math.max(table.getPageCount() - 1, 0))}
                        disabled={!table.getCanNextPage()}
                        aria-label="Last page"
                    >
                        <ChevronsRight className="h-4 w-4" />
                    </Button>
                </div>
            </div>
        </div>
    );
};

export default OnboardingList;
