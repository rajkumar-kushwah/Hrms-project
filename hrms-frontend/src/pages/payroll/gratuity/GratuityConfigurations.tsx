
import { useDeferredValue, useMemo, useState } from "react";
import {
    Plus,
    Search,
    Pencil,
    Power,
    MoreHorizontal,
    Loader2,
    ChevronLeft,
    ChevronRight,

} from "lucide-react";
import { toast } from "sonner";

import {
    useGratuityConfigurations,
    useSaveGratuityConfiguration,
    useSetGratuityConfigurationActive,
} from "@/services/gratuityConfiguration.service";

import type {
    GratuityConfiguration,
    GratuityConfigurationFilters,
} from "@/types/gratuityConfiguration.types";

import type {
    CreateGratuityConfigurationInput,
} from "@/validation/gratuityConfiguration.validation";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table";

import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";

import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

import {
    AlertDialog,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from "@/components/ui/alert-dialog";

import { GratuityConfigurationDialog } from "../gratuity/GratuityConfigurationDialog";
import { useNavigate } from "react-router-dom";


const PAGE_SIZE = 10;

const formatDate = (date: string | null) => {
    if (!date) return "—";

    return new Intl.DateTimeFormat("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
    }).format(new Date(date));
};

const getErrorMessage = (error: unknown, fallback: string) =>
    error instanceof Error ? error.message : fallback;

export default function GratuityConfigurations() {

    const navigate = useNavigate();


    const [search, setSearch] = useState("");
    const deferredSearch = useDeferredValue(search);

    const [status, setStatus] =
        useState<"ALL" | "ACTIVE" | "INACTIVE">("ALL");

    const [contractType, setContractType] =
        useState<"ALL" | "LIMITED" | "UNLIMITED">("ALL");

    const [page, setPage] = useState(1);

    const [selectedConfiguration, setSelectedConfiguration] =
        useState<GratuityConfiguration | null>(null);

    const [dialogOpen, setDialogOpen] = useState(false);

    const [statusConfiguration, setStatusConfiguration] =
        useState<GratuityConfiguration | null>(null);

    const [statusDialogOpen, setStatusDialogOpen] = useState(false);

    const filters = useMemo<GratuityConfigurationFilters>(
        () => ({
            search: deferredSearch.trim() || undefined,
            status,
            contractType:
                contractType === "ALL" ? undefined : contractType,
            page,
            limit: PAGE_SIZE,
            sortBy: "createdAt",
            sortOrder: "desc",
        }),
        [deferredSearch, status, contractType, page],
    );

    const {
        data,
        isLoading,
        isError,
        error,
        refetch,
        isFetching,
    } = useGratuityConfigurations(filters);

    const configurations = data?.data ?? [];
    const total = data?.total ?? 0;
    const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

    const saveMutation = useSaveGratuityConfiguration();
    const activeMutation = useSetGratuityConfigurationActive();

    const openCreateDialog = () => {
        setSelectedConfiguration(null);
        setDialogOpen(true);
    };

    const openEditDialog = (configuration: GratuityConfiguration) => {
        setSelectedConfiguration(configuration);
        setDialogOpen(true);
    };

    const closeConfigurationDialog = (open: boolean) => {
        setDialogOpen(open);

        if (!open) {
            setSelectedConfiguration(null);
        }
    };

    const handleSave = async (
        payload: CreateGratuityConfigurationInput,
    ) => {
        try {
            await saveMutation.mutateAsync({
                id: selectedConfiguration?.id,
                payload,
            });

            toast.success(
                selectedConfiguration
                    ? "Gratuity configuration updated successfully"
                    : "Gratuity configuration created successfully",
            );

            setDialogOpen(false);
            setSelectedConfiguration(null);
        } catch (error) {
            toast.error(
                getErrorMessage(
                    error,
                    "Unable to save gratuity configuration",
                ),
            );
        }
    };

    const openStatusDialog = (
        configuration: GratuityConfiguration,
    ) => {
        setStatusConfiguration(configuration);
        setStatusDialogOpen(true);
    };

    const closeStatusDialog = (open: boolean) => {
        setStatusDialogOpen(open);

        if (!open) {
            setStatusConfiguration(null);
        }
    };

    const handleStatusChange = async () => {
        if (!statusConfiguration) return;

        try {
            await activeMutation.mutateAsync({
                id: statusConfiguration.id,
                isActive: !statusConfiguration.isActive,
            });

            toast.success(
                statusConfiguration.isActive
                    ? "Gratuity configuration deactivated successfully"
                    : "Gratuity configuration activated successfully",
            );

            setStatusDialogOpen(false);
            setStatusConfiguration(null);
        } catch (error) {
            toast.error(
                getErrorMessage(
                    error,
                    "Unable to update configuration status",
                ),
            );
        }
    };

    // const resetFilters = () => {
    //     setSearch("");
    //     setStatus("ALL");
    //     setContractType("ALL");
    //     setPage(1);
    // };

    return (
        <div className="space-y-5">
            {/* Header */}
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                <div>
                    {/* <h1 className="text-2xl font-semibold tracking-tight">
                        Gratuity Configurations
                    </h1> */}

                    <p className="mt-1 text-sm text-muted-foreground">
                        Manage company gratuity policies and their
                        applicability periods.
                    </p>
                </div>

                <Button
                    variant="add"
                    className="cursor-pointer"
                    onClick={openCreateDialog}
                >
                    <Plus className="mr-2 h-4 w-4" />
                    Add Configuration
                </Button>
            </div>

            {/* Configurations */}
            <Card>
                <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                        <CardTitle className="text-base">
                            Configuration List
                        </CardTitle>

                        <p className="mt-1 text-xs text-muted-foreground">
                            {total} configuration{total !== 1 ? "s" : ""}
                            {" "}found
                        </p>
                    </div>

                    <div className="grid gap-2 sm:grid-cols-3">
                        <div className="relative">
                            <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />

                            <Input
                                value={search}
                                onChange={(event) => {
                                    setSearch(event.target.value);
                                    setPage(1);
                                }}
                                placeholder="Search configurations..."
                                className="pl-9"
                            />
                        </div>

                        <Select
                            value={contractType}
                            onValueChange={(value) => {
                                setContractType(
                                    value as typeof contractType,
                                );
                                setPage(1);
                            }}
                        >
                            <SelectTrigger>
                                <SelectValue placeholder="Contract type" />
                            </SelectTrigger>

                            <SelectContent>
                                <SelectItem value="ALL">
                                    All Contract Types
                                </SelectItem>
                                <SelectItem value="LIMITED">
                                    Limited
                                </SelectItem>
                                <SelectItem value="UNLIMITED">
                                    Unlimited
                                </SelectItem>
                            </SelectContent>
                        </Select>

                        <Select
                            value={status}
                            onValueChange={(value) => {
                                setStatus(value as typeof status);
                                setPage(1);
                            }}
                        >
                            <SelectTrigger>
                                <SelectValue placeholder="Status" />
                            </SelectTrigger>

                            <SelectContent>
                                <SelectItem value="ALL">
                                    All Status
                                </SelectItem>
                                <SelectItem value="ACTIVE">
                                    Active
                                </SelectItem>
                                <SelectItem value="INACTIVE">
                                    Inactive
                                </SelectItem>
                            </SelectContent>
                        </Select>
                    </div>
                </CardHeader>

                <CardContent>
                    {isError ? (
                        <div className="flex flex-col items-center gap-3 py-10 text-center">
                            <p className="text-sm text-destructive">
                                {getErrorMessage(
                                    error,
                                    "Unable to load gratuity configurations.",
                                )}
                            </p>

                            <Button
                                variant="outline"
                                size="sm"
                                onClick={() => refetch()}
                            >
                                Try again
                            </Button>
                        </div>
                    ) : (
                        <>
                            <div className="overflow-x-auto">
                                <Table>
                                    <TableHeader>
                                        <TableRow>
                                            <TableHead>
                                                Configuration Name
                                            </TableHead>

                                            <TableHead>
                                                Contract Type
                                            </TableHead>

                                            <TableHead>
                                                Start Date
                                            </TableHead>

                                            <TableHead>
                                                End Date
                                            </TableHead>

                                            <TableHead>
                                                Rules
                                            </TableHead>

                                            <TableHead>
                                                Status
                                            </TableHead>

                                            <TableHead className="text-right">
                                                Actions
                                            </TableHead>
                                        </TableRow>
                                    </TableHeader>

                                    <TableBody>
                                        {isLoading ? (
                                            <TableRow>
                                                <TableCell
                                                    colSpan={7}
                                                    className="h-28 text-center"
                                                >
                                                    <Loader2 className="mx-auto h-5 w-5 animate-spin text-muted-foreground" />

                                                    <span className="mt-2 block text-sm text-muted-foreground">
                                                        Loading configurations...
                                                    </span>
                                                </TableCell>
                                            </TableRow>
                                        ) : configurations.length === 0 ? (
                                            <TableRow>
                                                <TableCell
                                                    colSpan={7}
                                                    className="h-28 text-center text-muted-foreground"
                                                >
                                                    {search.trim() ||
                                                        status !== "ALL" ||
                                                        contractType !== "ALL"
                                                        ? "No matching configurations found."
                                                        : "No gratuity configurations created yet."}
                                                </TableCell>
                                            </TableRow>
                                        ) : (
                                            configurations.map((configuration) => (
                                                <TableRow key={configuration.id}>
                                                    <TableCell className="font-medium">
                                                        {configuration.name}
                                                    </TableCell>

                                                    <TableCell>
                                                        <Badge variant="outline">
                                                            {configuration.contractType === "LIMITED"
                                                                ? "Limited"
                                                                : "Unlimited"}
                                                        </Badge>
                                                    </TableCell>

                                                    <TableCell className="whitespace-nowrap">
                                                        {configuration.contractType === "LIMITED"
                                                            ? formatDate(configuration.startDate)
                                                            : "—"}
                                                    </TableCell>

                                                    <TableCell className="whitespace-nowrap">
                                                        {configuration.contractType === "LIMITED"
                                                            ? formatDate(configuration.endDate)
                                                            : "No End Date"}
                                                    </TableCell>

                                                    <TableCell>
                                                        {configuration._count?.rules ?? 0}
                                                    </TableCell>

                                                    <TableCell>
                                                        <Badge
                                                            variant={
                                                                configuration.isActive
                                                                    ? "green"
                                                                    : "destructive"
                                                            }
                                                        >
                                                            {configuration.isActive
                                                                ? "Active"
                                                                : "Inactive"}
                                                        </Badge>
                                                    </TableCell>

                                                    <TableCell>
                                                        <div className="flex justify-end">
                                                            <DropdownMenu>
                                                                <DropdownMenuTrigger asChild>
                                                                    <Button
                                                                        variant="ghost"
                                                                        size="icon"
                                                                        aria-label={`Actions for ${configuration.name}`}
                                                                    >
                                                                        <MoreHorizontal className="h-4 w-4" />
                                                                    </Button>
                                                                </DropdownMenuTrigger>

                                                                <DropdownMenuContent align="end">
                                                                    <DropdownMenuItem
                                                                        onClick={() =>
                                                                            openEditDialog(configuration)
                                                                        }
                                                                    >
                                                                        <Pencil className="mr-2 h-4 w-4" />
                                                                        Edit
                                                                    </DropdownMenuItem>

                                                                    <DropdownMenuItem
                                                                        onClick={() =>
                                                                            openStatusDialog(configuration)
                                                                        }
                                                                    >
                                                                        <Power className="mr-2 h-4 w-4" />
                                                                        {configuration.isActive
                                                                            ? "Deactivate"
                                                                            : "Activate"}
                                                                    </DropdownMenuItem>
                                                                    <DropdownMenuItem
                                                                        onClick={() => navigate(`/payroll/gratuity/${configuration.id}/rules`)}
                                                                        disabled={!configuration.isActive} >
                                                                        <MoreHorizontal className="mr-2 h-4 w-4" />
                                                                        Manage Rules
                                                                    </DropdownMenuItem>
                                                                </DropdownMenuContent>
                                                            </DropdownMenu>
                                                        </div>
                                                    </TableCell>
                                                </TableRow>
                                            ))
                                        )}
                                    </TableBody>
                                </Table>
                            </div>

                            {/* Pagination */}
                            <div className="mt-4 flex flex-col gap-3 border-t pt-4 sm:flex-row sm:items-center sm:justify-between">
                                <p className="text-sm text-muted-foreground">
                                    Showing{" "}
                                    {total === 0
                                        ? 0
                                        : (page - 1) * PAGE_SIZE + 1}
                                    {" "}to{" "}
                                    {Math.min(page * PAGE_SIZE, total)}
                                    {" "}of {total}
                                </p>

                                <div className="flex items-center justify-end gap-2">
                                    <Button
                                        variant="outline"
                                        size="sm"
                                        disabled={page <= 1 || isFetching}
                                        onClick={() =>
                                            setPage((current) => current - 1)
                                        }
                                    >
                                        <ChevronLeft className="mr-1 h-4 w-4" />
                                        Previous
                                    </Button>

                                    <span className="text-sm tabular-nums">
                                        {page} / {totalPages}
                                    </span>

                                    <Button
                                        variant="outline"
                                        size="sm"
                                        disabled={
                                            page >= totalPages || isFetching
                                        }
                                        onClick={() =>
                                            setPage((current) => current + 1)
                                        }
                                    >
                                        Next
                                        <ChevronRight className="ml-1 h-4 w-4" />
                                    </Button>
                                </div>
                            </div>
                        </>
                    )}
                </CardContent>
            </Card>

            {/* Create / Edit Dialog */}
            <GratuityConfigurationDialog
                open={dialogOpen}
                onOpenChange={closeConfigurationDialog}
                configuration={selectedConfiguration}
                onSave={handleSave}
                isSaving={saveMutation.isPending}
            />

            {/* Activate / Deactivate Confirmation */}
            <AlertDialog
                open={statusDialogOpen}
                onOpenChange={closeStatusDialog}
            >
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>
                            {statusConfiguration?.isActive
                                ? "Deactivate Configuration?"
                                : "Activate Configuration?"}
                        </AlertDialogTitle>

                        <AlertDialogDescription>
                            Are you sure you want to{" "}
                            {statusConfiguration?.isActive
                                ? "deactivate"
                                : "activate"}{" "}
                            <strong>
                                {statusConfiguration?.name}
                            </strong>
                            ?

                            {statusConfiguration?.isActive && (
                                <span className="mt-2 block">
                                    A configuration with active rules
                                    cannot be deactivated.
                                </span>
                            )}
                        </AlertDialogDescription>
                    </AlertDialogHeader>

                    <AlertDialogFooter>
                        <AlertDialogCancel
                            disabled={activeMutation.isPending}
                        >
                            Cancel
                        </AlertDialogCancel>

                        <Button
                            variant="add"
                            onClick={handleStatusChange}
                            disabled={activeMutation.isPending}
                        >
                            {activeMutation.isPending
                                ? "Please wait..."
                                : statusConfiguration?.isActive
                                    ? "Deactivate"
                                    : "Activate"}
                        </Button>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div >
    );
}
