import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import {
    flexRender,
    getCoreRowModel,
    getFilteredRowModel,
    getPaginationRowModel,
    useReactTable,
    type ColumnDef,
    type FilterFn,
} from "@tanstack/react-table";
import {
    AlertCircle,
    ChevronLeft,
    ChevronRight,
    CirclePlus,
    Clock3,
    Eye,
    FileText,
    HandCoins,
    Loader2,
    MoreHorizontal,
    Search,
    Trash2,
} from "lucide-react";

import { Card, CardDescription, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

import { useAuthStore } from "@/store/auth.store";
import { canViewModule } from "@/utilis/roleUtils";

import { exitReasonOptions } from "@/validation/gratuity.validation";
import { useFnfList, useFnfWorkflow } from "@/services/fnf.service";
import {
    FNF_PATH,
    fnfStatusOf,
    fnfStatusOptions,
    formatMoney,
    isWagesOverdue,
} from "@/validation/fnf.validation";
import { FnfExitFormDialog, selectClass } from "@/pages/payroll/FnfShared";
import type { FnfResult, FnfSettlement, FnfStatus } from "@/types/Fnf.types";
import dayjs from "dayjs";

const noFnf: FnfSettlement[] = []; // tanstack ko stable array chahiye

const employeeName = (f: FnfSettlement) => f.employee.name ?? f.employee.email;

const searchFilter: FilterFn<FnfSettlement> = (row, _columnId, value: string) => {
    const f = row.original;
    return [f.fnfCode, f.employee.name, f.employee.employeeCode]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(String(value).toLowerCase());
};


const formatDate = (value?: string | null) =>
    value ? dayjs(value).format("DD MMM YYYY") : "—";

const getLabel = <T extends string>(
    options: readonly { readonly label: string; readonly value: T }[],
    value?: T | null,
) => options.find((option) => option.value === value)?.label ?? "—";


const getColumns = (onOpen: (f: FnfSettlement) => void, onDelete: (f: FnfSettlement) => void): ColumnDef<FnfSettlement>[] => [
    {
        accessorKey: "fnfCode",
        header: "FNF",
        cell: ({ row }) => (
            <div>
                <p className="font-medium">{row.original.fnfCode}</p>
                <p className="text-xs text-muted-foreground">{formatDate(row.original.createdAt)}</p>
            </div>
        ),
    },
    {
        id: "employee",
        header: "Employee",
        cell: ({ row }) => (
            <div>
                <p className="font-medium">{employeeName(row.original)}</p>
                <p className="text-xs text-muted-foreground">
                    {row.original.employee.employeeCode ?? "—"} · {row.original.employee.branch?.name ?? "—"}
                </p>
            </div>
        ),
    },
    {
        id: "exit",
        header: "Last Working Day",
        cell: ({ row }) => (
            <div>
                <p>{formatDate(row.original.lastWorkingDate)}</p>
                <p className="text-xs text-muted-foreground">{getLabel(exitReasonOptions, row.original.exitReason)}</p>
            </div>
        ),
    },
    {
        id: "due",
        header: "Wages Due",
        cell: ({ row }) => (
            <div className="flex items-center gap-2">
                <span>{formatDate(row.original.wagesDueDate)}</span>
                {isWagesOverdue(row.original) && (
                    <Badge variant="outline" className="border-red-600/30 bg-red-500/10 text-red-700">
                        Overdue
                    </Badge>
                )}
            </div>
        ),
    },
    {
        id: "amount",
        header: "Net Payable",
        cell: ({ row }) => (
            <div>
                <p className="font-semibold">{formatMoney(row.original.netPayable)}</p>
                <p className="text-xs text-muted-foreground">
                    Wages {formatMoney(row.original.wagesNet)}
                    {row.original.gratuityAmount > 0 ? ` · Gratuity ${formatMoney(row.original.gratuityAmount)}` : ""}
                </p>
            </div>
        ),
    },
    {
        accessorKey: "status",
        header: "Status",
        filterFn: (row, columnId, value: FnfStatus) => row.getValue<FnfStatus>(columnId) === value,
        cell: ({ row }) => {
            const option = fnfStatusOf(row.original.status);
            return (
                <Badge variant="outline" className={option?.className}>
                    {option?.label ?? row.original.status}
                </Badge>
            );
        },
    },
    {
        id: "actions",
        header: "Actions",
        cell: ({ row }) => {
            const f = row.original;
            return (
                <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon" aria-label="FNF actions">
                            <MoreHorizontal className="h-4 w-4" />
                        </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                        <DropdownMenuItem onClick={() => onOpen(f)}>
                            <Eye className="mr-2 h-4 w-4" />
                            Open
                        </DropdownMenuItem>
                        {["DRAFT", "CANCELLED"].includes(f.status) && (
                            <DropdownMenuItem onClick={() => onDelete(f)}>
                                <Trash2 className="mr-2 h-4 w-4" />
                                Delete
                            </DropdownMenuItem>
                        )}
                    </DropdownMenuContent>
                </DropdownMenu>
            );
        },
    },
];


export default function FnfSettlements() {
    const navigate = useNavigate();
    const { user } = useAuthStore();
    const canView = canViewModule(user, "fnf_settlements");

    const { data: response, isLoading, isError, error, refetch } = useFnfList();
    const list = response?.data ?? noFnf;
    const flow = useFnfWorkflow();

    const [search, setSearch] = useState("");
    const [statusFilter, setStatusFilter] = useState<"ALL" | FnfStatus>("ALL");
    const [formOpen, setFormOpen] = useState(false);
    const [deleteTarget, setDeleteTarget] = useState<FnfSettlement | null>(null);

    const openDetail = (f: FnfSettlement, state?: { warnings: string[] }) =>
        navigate(`${FNF_PATH}/${f.id}`, state ? { state } : undefined);

    const columns = useMemo(
        () => getColumns((f) => openDetail(f), setDeleteTarget),
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [],
    );
    const columnFilters = useMemo(
        () => (statusFilter === "ALL" ? [] : [{ id: "status", value: statusFilter }]),
        [statusFilter],
    );

    const table = useReactTable({
        data: list,
        columns,
        state: { globalFilter: search.trim(), columnFilters },
        globalFilterFn: searchFilter,
        getCoreRowModel: getCoreRowModel(),
        getFilteredRowModel: getFilteredRowModel(),
        getPaginationRowModel: getPaginationRowModel(),
        initialState: { pagination: { pageSize: 10 } },
    });

    const { pageIndex, pageSize } = table.getState().pagination;
    const total = table.getFilteredRowModel().rows.length;
    const rows = table.getRowModel().rows;


    
    const stats = useMemo(() => {
        const approved = list.filter((f) => f.status === "APPROVED");
        return [
            { title: "Total FNF", value: String(list.length), note: "All records", icon: FileText, tone: "bg-primary/10 text-primary" },
            {
                title: "Pending Approval",
                value: String(list.filter((f) => f.status === "SUBMITTED").length),
                note: "Waiting for review",
                icon: Clock3,
                tone: "bg-amber-500/10 text-amber-600",
            },
            {
                title: "Wages Overdue",
                value: String(list.filter(isWagesOverdue).length),
                note: "Past the 2 working day deadline",
                icon: AlertCircle,
                tone: "bg-red-500/10 text-red-600",
            },
            {
                title: "Approved, Unpaid Wages",
                value: formatMoney(approved.reduce((sum, f) => sum + f.wagesNet, 0)),
                note: `${approved.length} settlement(s) to pay`,
                icon: HandCoins,
                tone: "bg-blue-500/10 text-blue-600",
            },
        ];
    }, [list]);

    const onSaved = ({ fnf, warnings }: FnfResult) => openDetail(fnf, { warnings });

    const confirmDelete = () => {
        if (!deleteTarget) return;
        flow.remove.mutate(deleteTarget.id, {
            onSuccess: () => toast.success("FNF settlement deleted"),
            onError: (err) => toast.error(err.message),
        });
    };

    if (!canView) return null;

    return (
        <div className="space-y-5 p-4 md:p-6">
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                <p className="text-sm text-muted-foreground">
                    Settle salary, leave, notice recovery and gratuity when an employee leaves.
                </p>
                <Button variant="add" className="cursor-pointer" onClick={() => setFormOpen(true)}>
                    <CirclePlus className="mr-2 h-4 w-4" />
                    New FNF
                </Button>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                {stats.map(({ title, value, note, icon: Icon, tone }) => (
                    <Card key={title} className="rounded-xl p-5">
                        <div className="flex items-center justify-between gap-3">
                            <div className="min-w-0">
                                <p className="text-sm text-muted-foreground">{title}</p>
                                <p className="mt-2 truncate text-2xl font-semibold tabular-nums">{value}</p>
                                <p className="mt-1 text-xs text-muted-foreground">{note}</p>
                            </div>
                            <div className={cn("shrink-0 rounded-lg p-3", tone)}>
                                <Icon className="h-5 w-5" />
                            </div>
                        </div>
                    </Card>
                ))}
            </div>

            {isError ? (
                <Card className="flex flex-col items-center gap-3 rounded-xl p-8 text-center">
                    <p className="text-sm text-destructive">{error?.message ?? "Unable to load FNF settlements."}</p>
                    <Button variant="outline" size="sm" onClick={() => refetch()}>
                        Try again
                    </Button>
                </Card>
            ) : (
                <Card className="overflow-hidden rounded-xl border">
                    <div className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center lg:justify-between">
                        <div>
                            <CardTitle className="text-base">FNF Directory</CardTitle>
                            <CardDescription className="mt-1">Full and final settlements of exiting employees</CardDescription>
                        </div>
                        <div className="flex flex-col gap-2 sm:flex-row">
                            <select
                                value={statusFilter}
                                onChange={(event) => setStatusFilter(event.target.value as "ALL" | FnfStatus)}
                                className={`${selectClass} sm:w-44`}
                            >
                                <option value="ALL">All Status</option>
                                {fnfStatusOptions.map((option) => (
                                    <option key={option.value} value={option.value}>
                                        {option.label}
                                    </option>
                                ))}
                            </select>
                            <div className="relative w-full sm:w-64">
                                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                                <Input
                                    value={search}
                                    onChange={(event) => setSearch(event.target.value)}
                                    placeholder="Search employee or code..."
                                    className="pl-9"
                                />
                            </div>
                        </div>
                    </div>

                    <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                            <thead className="bg-muted/40">
                                {table.getHeaderGroups().map((group) => (
                                    <tr key={group.id} className="border-y">
                                        {group.headers.map((header) => (
                                            <th key={header.id} className="whitespace-nowrap px-4 py-3 text-left font-medium">
                                                {flexRender(header.column.columnDef.header, header.getContext())}
                                            </th>
                                        ))}
                                    </tr>
                                ))}
                            </thead>
                            <tbody>
                                {isLoading ? (
                                    <tr>
                                        <td colSpan={columns.length} className="py-10 text-center">
                                            <Loader2 className="mx-auto h-5 w-5 animate-spin text-muted-foreground" />
                                        </td>
                                    </tr>
                                ) : rows.length ? (
                                    rows.map((row) => (
                                        <tr key={row.id} className="border-b last:border-0 hover:bg-muted/30">
                                            {row.getVisibleCells().map((cell) => (
                                                <td key={cell.id} className="whitespace-nowrap px-4 py-3">
                                                    {flexRender(cell.column.columnDef.cell, cell.getContext())}
                                                </td>
                                            ))}
                                        </tr>
                                    ))
                                ) : (
                                    <tr>
                                        <td colSpan={columns.length} className="py-10 text-center text-muted-foreground">
                                            <HandCoins className="mx-auto mb-2 h-8 w-8 opacity-40" />
                                            No FNF settlements found.
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>

                    <div className="flex flex-col gap-3 border-t p-4 sm:flex-row sm:items-center sm:justify-between">
                        <p className="text-xs text-muted-foreground">
                            Showing {total ? pageIndex * pageSize + 1 : 0} - {Math.min((pageIndex + 1) * pageSize, total)} of{" "}
                            {total} settlements
                        </p>
                        <div className="flex items-center gap-2">
                            <Button variant="outline" size="sm" onClick={() => table.previousPage()} disabled={!table.getCanPreviousPage()}>
                                <ChevronLeft className="mr-1 h-4 w-4" />
                                Previous
                            </Button>
                            <span className="text-xs tabular-nums text-muted-foreground">
                                Page {pageIndex + 1} of {Math.max(table.getPageCount(), 1)}
                            </span>
                            <Button variant="outline" size="sm" onClick={() => table.nextPage()} disabled={!table.getCanNextPage()}>
                                Next
                                <ChevronRight className="ml-1 h-4 w-4" />
                            </Button>
                        </div>
                    </div>
                </Card>
            )}

            <FnfExitFormDialog open={formOpen} fnf={null} onClose={() => setFormOpen(false)} onSaved={onSaved} />

            <AlertDialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Delete FNF settlement?</AlertDialogTitle>
                        <AlertDialogDescription>
                            {deleteTarget?.fnfCode} will be permanently deleted.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction onClick={confirmDelete}>Delete</AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    );
}