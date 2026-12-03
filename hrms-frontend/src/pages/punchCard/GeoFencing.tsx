import React from "react";
import {
    flexRender,
    getCoreRowModel,
    getPaginationRowModel,
    getSortedRowModel,
    useReactTable,
    type Column,
    type ColumnDef,
    type PaginationState,
    type SortingState,
} from "@tanstack/react-table";
import {
    MapPin,
    Users,
    CheckCircle,
    XCircle,
    Search,
    RefreshCw,
    Loader2,
    ChevronDown,
    ChevronUp,
    ChevronsUpDown,
} from "lucide-react";
import { toast } from "sonner";

import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table";

import { getGeoFencingOverview } from "@/services/branch.service";
import { useAuthStore } from "@/store/auth.store";
import { isSuperAdminRole, canViewModule } from "@/utilis/roleUtils";
import { CompanySelector } from "@/pages/common/CompanySelector";
import UserAvatar from "../common/UserAvatar";

interface GeoFenceEmployee {
    id: string;
    name: string;
    profilePhoto?: string | null;
    profilePhotoId?: string | null;
    employeeCode?: string;
    isWithinGeoFence: boolean;
    punchInTime: string;
}

interface GeoFenceBranch {
    id: string;
    name: string;
    city?: string;
    latitude?: number;
    longitude?: number;
    geoRadius?: number;
    locationName?: string;
    totalEmployees: number;
    insideFence: number;
    outsideFence: number;
    totalPunchedInToday: number;
    employees: GeoFenceEmployee[];
}

const MODULE_NAME = "geo_fencing";

const SortableHeader = ({
    column,
    children,
}: {
    column: Column<GeoFenceBranch, unknown>;
    children: React.ReactNode;
}) => {
    const sorted = column.getIsSorted();

    return (
        <Button
            variant="ghost"
            size="sm"
            className="h-8 px-0"
            onClick={() => column.toggleSorting(sorted === "asc")}
        >
            {children}
            {sorted === "asc" ? (
                <ChevronUp className="ml-2 h-4 w-4" />
            ) : sorted === "desc" ? (
                <ChevronDown className="ml-2 h-4 w-4" />
            ) : (
                <ChevronsUpDown className="ml-2 h-4 w-4" />
            )}
        </Button>
    );
};

const GeoFencing = () => {
    const { user } = useAuthStore();

    const canViewGeoFencing = canViewModule(user, MODULE_NAME);
    const isSuperAdmin = isSuperAdminRole(user);

    const [branches, setBranches] = React.useState<GeoFenceBranch[]>([]);
    const [loading, setLoading] = React.useState(false);
    const [selectedCompanyId, setSelectedCompanyId] = React.useState("");
    const [search, setSearch] = React.useState("");

    const [sorting, setSorting] = React.useState<SortingState>([]);
    const [pagination, setPagination] = React.useState<PaginationState>({
        pageIndex: 0,
        pageSize: 10,
    });

    const loadData = React.useCallback(async () => {
        if (!canViewGeoFencing) return;
        if (isSuperAdmin && !selectedCompanyId) return;

        setLoading(true);

        try {
            const res = await getGeoFencingOverview(isSuperAdmin ? selectedCompanyId : undefined);

            setBranches(res.data.data ?? []);
        } catch (error: unknown) {
            const message =
                error instanceof Error ? error.message : "Failed to load geo fencing data";

            toast.error(message);
            setBranches([]);
        } finally {
            setLoading(false);
        }
    }, [canViewGeoFencing, isSuperAdmin, selectedCompanyId]);

    React.useEffect(() => {
        if (!canViewGeoFencing) return;
        if (isSuperAdmin && !selectedCompanyId) return;

        void loadData();
    }, [canViewGeoFencing, isSuperAdmin, selectedCompanyId, loadData]);

    const filteredBranches = React.useMemo(() => {
        const query = search.trim().toLowerCase();

        if (!query) return branches;

        return branches.filter((branch) =>
            [branch.name, branch.city, branch.locationName].some((value) =>
                value?.toLowerCase().includes(query),
            ),
        );
    }, [branches, search]);

    const totalEmployees = branches.reduce((total, branch) => total + branch.totalEmployees, 0);

    const totalInside = branches.reduce((total, branch) => total + branch.insideFence, 0);

    const totalOutside = branches.reduce((total, branch) => total + branch.outsideFence, 0);

    const totalPunchedIn = branches.reduce(
        (total, branch) => total + branch.totalPunchedInToday,
        0,
    );

    const columns = React.useMemo<ColumnDef<GeoFenceBranch>[]>(
        () => [
            {
                accessorKey: "name",
                header: ({ column }) => <SortableHeader column={column}>Branch</SortableHeader>,
                cell: ({ row }) => (
                    <div>
                        <p className="text-sm font-medium">{row.original.name}</p>
                        <p className="text-xs text-muted-foreground">{row.original.city ?? "—"}</p>
                    </div>
                ),
            },
            {
                accessorFn: (row) =>
                    row.locationName ??
                    (row.latitude != null && row.longitude != null
                        ? `${row.latitude}, ${row.longitude}`
                        : "Not configured"),
                id: "location",
                header: "Location",
                cell: ({ row }) => {
                    const branch = row.original;
                    const hasLocation = branch.latitude != null && branch.longitude != null;

                    return (
                        <div className="flex max-w-52 items-center gap-1.5">
                            <MapPin className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                            <span className="truncate text-xs">
                                {hasLocation
                                    ? (branch.locationName ??
                                      `${branch.latitude!.toFixed(4)}, ${branch.longitude!.toFixed(4)}`)
                                    : "Not configured"}
                            </span>
                        </div>
                    );
                },
                enableSorting: true,
            },
            {
                accessorFn: (row) =>
                    row.latitude != null && row.longitude != null ? (row.geoRadius ?? 0) : -1,
                id: "radius",
                header: ({ column }) => <SortableHeader column={column}>Radius</SortableHeader>,
                cell: ({ row }) => {
                    const branch = row.original;
                    const hasLocation = branch.latitude != null && branch.longitude != null;

                    return hasLocation ? (
                        <Badge variant="outline">{branch.geoRadius ?? 0}m</Badge>
                    ) : (
                        <Badge variant="destructive">Disabled</Badge>
                    );
                },
            },
            {
                accessorKey: "totalEmployees",
                header: ({ column }) => <SortableHeader column={column}>Employees</SortableHeader>,
                cell: ({ row }) => (
                    <span className="font-medium">{row.original.totalEmployees}</span>
                ),
            },
            {
                accessorKey: "insideFence",
                header: ({ column }) => <SortableHeader column={column}>Inside</SortableHeader>,
                cell: ({ row }) => (
                    <span className="font-medium text-green-600">{row.original.insideFence}</span>
                ),
            },
            {
                accessorKey: "outsideFence",
                header: ({ column }) => <SortableHeader column={column}>Outside</SortableHeader>,
                cell: ({ row }) => (
                    <span className="font-medium text-red-600">{row.original.outsideFence}</span>
                ),
            },
            {
                accessorKey: "totalPunchedInToday",
                header: ({ column }) => <SortableHeader column={column}>Punched In</SortableHeader>,
                cell: ({ row }) => (
                    <span className="font-medium">{row.original.totalPunchedInToday}</span>
                ),
            },
        ],
        [],
    );

    // eslint-disable-next-line react-hooks/incompatible-library
    const table = useReactTable({
        data: filteredBranches,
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

    if (!canViewGeoFencing) {
        return null;
    }

    return (
        <div className="flex flex-col gap-4">
            {isSuperAdmin && (
                <CompanySelector
                    selectedCompanyId={selectedCompanyId || null}
                    onCompanyChange={(companyId) => {
                        setSelectedCompanyId(companyId);
                        setBranches([]);
                        setPagination((prev) => ({
                            ...prev,
                            pageIndex: 0,
                        }));
                    }}
                />
            )}

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                    <h2 className="text-lg font-semibold">Geo Fencing Overview</h2>
                    <p className="text-xs text-muted-foreground">
                        Branch-wise location settings and today's attendance validation
                    </p>
                </div>

                <Button
                    variant="add"
                    type="button"
                    onClick={() => void loadData()}
                    disabled={loading || (isSuperAdmin && !selectedCompanyId)}
                    className="cursor-pointer"
                >
                    <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
                    Refresh
                </Button>
            </div>

            {isSuperAdmin && !selectedCompanyId ? (
                <Card className="p-8 text-center text-sm text-muted-foreground">
                    Please select a company to view geo fencing details.
                </Card>
            ) : (
                <>
                    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                        <Card className="p-3">
                            <div className="flex items-center justify-between">
                                <p className="text-xs text-muted-foreground">Total Employees</p>
                                <Users className="h-4 w-4 text-muted-foreground" />
                            </div>
                            <p className="mt-2 text-xl font-semibold">{totalEmployees}</p>
                        </Card>

                        <Card className="p-3">
                            <div className="flex items-center justify-between">
                                <p className="text-xs text-muted-foreground">Inside Fence</p>
                                <CheckCircle className="h-4 w-4 text-green-600" />
                            </div>
                            <p className="mt-2 text-xl font-semibold text-green-600">
                                {totalInside}
                            </p>
                        </Card>

                        <Card className="p-3">
                            <div className="flex items-center justify-between">
                                <p className="text-xs text-muted-foreground">Outside Fence</p>
                                <XCircle className="h-4 w-4 text-red-600" />
                            </div>
                            <p className="mt-2 text-xl font-semibold text-red-600">
                                {totalOutside}
                            </p>
                        </Card>

                        <Card className="p-3">
                            <div className="flex items-center justify-between">
                                <p className="text-xs text-muted-foreground">Punched In Today</p>
                                <MapPin className="h-4 w-4 text-muted-foreground" />
                            </div>
                            <p className="mt-2 text-xl font-semibold">{totalPunchedIn}</p>
                        </Card>
                    </div>

                    <div className="flex items-center justify-between gap-3">
                        <div className="relative w-full max-w-sm">
                            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                            <Input
                                type="search"
                                placeholder="Search branch, city or location..."
                                value={search}
                                onChange={(event) => {
                                    setSearch(event.target.value);
                                    setPagination((prev) => ({
                                        ...prev,
                                        pageIndex: 0,
                                    }));
                                }}
                                className="h-9 pl-9"
                            />
                        </div>

                        <p className="whitespace-nowrap text-xs text-muted-foreground">
                            {filteredBranches.length} branches
                        </p>
                    </div>

                    <Card className="overflow-hidden">
                        <Table>
                            <TableHeader>
                                {table.getHeaderGroups().map((headerGroup) => (
                                    <TableRow key={headerGroup.id}>
                                        {headerGroup.headers.map((header) => (
                                            <TableHead
                                                key={header.id}
                                                className={
                                                    header.id === "totalEmployees" ||
                                                    header.id === "insideFence" ||
                                                    header.id === "outsideFence" ||
                                                    header.id === "totalPunchedInToday"
                                                        ? "text-center"
                                                        : ""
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
                                {loading ? (
                                    <TableRow>
                                        <TableCell
                                            colSpan={columns.length}
                                            className="h-32 text-center"
                                        >
                                            <Loader2 className="mx-auto mb-2 h-5 w-5 animate-spin text-muted-foreground" />
                                            <span className="text-sm text-muted-foreground">
                                                Loading geo fencing data...
                                            </span>
                                        </TableCell>
                                    </TableRow>
                                ) : table.getRowModel().rows.length === 0 ? (
                                    <TableRow>
                                        <TableCell
                                            colSpan={columns.length}
                                            className="h-32 text-center text-sm text-muted-foreground"
                                        >
                                            {branches.length === 0
                                                ? "No branches with location set."
                                                : "No matching branches found."}
                                        </TableCell>
                                    </TableRow>
                                ) : (
                                    table.getRowModel().rows.map((row) => (
                                        <React.Fragment key={row.id}>
                                            <TableRow>
                                                {row.getVisibleCells().map((cell) => (
                                                    <TableCell
                                                        key={cell.id}
                                                        className={
                                                            [
                                                                "totalEmployees",
                                                                "insideFence",
                                                                "outsideFence",
                                                                "totalPunchedInToday",
                                                            ].includes(cell.column.id)
                                                                ? "text-center"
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

                                            {row.original.employees.length > 0 && (
                                                <TableRow className="bg-muted/30 hover:bg-muted/30">
                                                    <TableCell
                                                        colSpan={columns.length}
                                                        className="py-3"
                                                    >
                                                        <div className="flex flex-col gap-2 pl-2">
                                                            <p className="text-xs font-semibold text-muted-foreground">
                                                                PUNCHED-IN EMPLOYEES
                                                            </p>

                                                            <div className="flex flex-wrap gap-2">
                                                                {row.original.employees.map(
                                                                    (emp) => (
                                                                        <div
                                                                            key={emp.id}
                                                                            className="flex items-center gap-2 rounded-md border bg-background px-2.5 py-1.5"
                                                                        >
                                                                            <UserAvatar
                                                                                user={{
                                                                                    id: emp.id,
                                                                                    name: emp.name,
                                                                                    profilePhoto:
                                                                                        emp.profilePhoto,
                                                                                    profilePhotoId:
                                                                                        emp.profilePhotoId,
                                                                                }}
                                                                                size="sm"
                                                                            />

                                                                            <div>
                                                                                <p className="text-xs font-medium">
                                                                                    {emp.name}
                                                                                </p>
                                                                                <p className="text-[10px] text-muted-foreground">
                                                                                    {emp.employeeCode ??
                                                                                        "—"}
                                                                                </p>
                                                                            </div>

                                                                            <Badge
                                                                                className={
                                                                                    emp.isWithinGeoFence
                                                                                        ? "bg-green-100 text-green-700 hover:bg-green-100"
                                                                                        : "bg-red-100 text-red-700 hover:bg-red-100"
                                                                                }
                                                                            >
                                                                                {emp.isWithinGeoFence
                                                                                    ? "Inside"
                                                                                    : "Outside"}
                                                                            </Badge>
                                                                        </div>
                                                                    ),
                                                                )}
                                                            </div>
                                                        </div>
                                                    </TableCell>
                                                </TableRow>
                                            )}
                                        </React.Fragment>
                                    ))
                                )}
                            </TableBody>
                        </Table>

                        <div className="flex flex-wrap items-center justify-between gap-3 border-t p-4">
                            <div className="flex items-center gap-2 text-sm text-muted-foreground">
                                <span>Rows per page</span>
                                <Select
                                    value={String(pagination.pageSize)}
                                    onValueChange={(value) => table.setPageSize(Number(value))}
                                >
                                    <SelectTrigger className="h-8 w-20">
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent position="popper">
                                        {[10, 20, 50].map((size) => (
                                            <SelectItem key={size} value={String(size)}>
                                                {size}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>

                            <div className="flex items-center gap-3">
                                <span className="text-sm text-muted-foreground">
                                    {filteredBranches.length === 0
                                        ? "0 records"
                                        : `${pagination.pageIndex * pagination.pageSize + 1}-${Math.min(
                                              (pagination.pageIndex + 1) * pagination.pageSize,
                                              filteredBranches.length,
                                          )} of ${filteredBranches.length}`}
                                </span>

                                <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() => table.previousPage()}
                                    disabled={!table.getCanPreviousPage()}
                                >
                                    Previous
                                </Button>

                                <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() => table.nextPage()}
                                    disabled={!table.getCanNextPage()}
                                >
                                    Next
                                </Button>
                            </div>
                        </div>
                    </Card>
                </>
            )}
        </div>
    );
};

export default GeoFencing;
