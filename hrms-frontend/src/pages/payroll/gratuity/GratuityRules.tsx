
import { useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
    Plus,
    Search,
    Pencil,
    Power,
    Trash2,
    MoreHorizontal,
    Loader2,
    ArrowLeft,
} from "lucide-react";
import { toast } from "sonner";

import {
    useGratuityRules,
    useSaveGratuityRule,
    useSetGratuityRuleActive,
    useDeleteGratuityRule,
} from "@/services/gratuity.service";

import type { GratuityRule } from "@/types/Gratuity.types";
import type { CreateGratuityRuleInput } from "@/validation/gratuity.validation";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";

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

import { GratuityRuleDialog } from "../gratuity/GratuityRuleDialog";

const formatAmount = (amount: number) =>
    new Intl.NumberFormat("en-IN", {
        style: "currency",
        currency: "INR",
        maximumFractionDigits: 2,
    }).format(amount);

const getErrorMessage = (error: unknown, fallback: string) =>
    error instanceof Error ? error.message : fallback;

export default function GratuityRules() {
    const { configurationId = "" } = useParams<{ configurationId: string; }>();
   
    const navigate = useNavigate();
    const [search, setSearch] = useState("");

    const [selectedRule, setSelectedRule] = useState<GratuityRule | null>(null);
    const [dialogOpen, setDialogOpen] = useState(false);

    const [statusRule, setStatusRule] = useState<GratuityRule | null>(null);
    const [statusDialogOpen, setStatusDialogOpen] = useState(false);

    const [deleteRule, setDeleteRule] = useState<GratuityRule | null>(null);
    const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);

    const {
        data: rules = [],
        isLoading,
        isError,
        error,
        refetch,
    } = useGratuityRules(configurationId);

    const saveMutation = useSaveGratuityRule();
    const activeMutation = useSetGratuityRuleActive();
    const deleteMutation = useDeleteGratuityRule();

    const filteredRules = useMemo(() => {
        const searchTerm = search.trim().toLowerCase();

        if (!searchTerm) return rules;

        return rules.filter((rule) =>
            [
                rule.name,
                rule.contractType.replaceAll("_", " "),
                rule.isActive ? "active" : "inactive",
            ]
                .join(" ")
                .toLowerCase()
                .includes(searchTerm),
        );
    }, [rules, search]);

    const openCreateDialog = () => {
        setSelectedRule(null);
        setDialogOpen(true);
    };

    const openEditDialog = (rule: GratuityRule) => {
        if (rule.configurationId !== configurationId) {
            toast.error("This rule belongs to another configuration.");
            return;
        }

        setSelectedRule(rule);
        setDialogOpen(true);
    };

    const closeRuleDialog = (open: boolean) => {
        setDialogOpen(open);

        if (!open) {
            setSelectedRule(null);
        }
    };

    const handleSave = async (payload: CreateGratuityRuleInput) => {
        try {
            await saveMutation.mutateAsync({
                id: selectedRule?.id,
                payload: {
                    ...payload,
                    configurationId,
                },
            });

            toast.success(
                selectedRule
                    ? "Gratuity rule updated successfully"
                    : "Gratuity rule created successfully",
            );

            setDialogOpen(false);
            setSelectedRule(null);
        } catch (error) {
            toast.error(
                getErrorMessage(error, "Unable to save gratuity rule"),
            );
        }
    };

    const openStatusDialog = (rule: GratuityRule) => {
        setStatusRule(rule);
        setStatusDialogOpen(true);
    };

    const closeStatusDialog = (open: boolean) => {
        setStatusDialogOpen(open);

        if (!open) {
            setStatusRule(null);
        }
    };

    const handleStatusChange = async () => {
        if (!statusRule) return;

        try {
            await activeMutation.mutateAsync({
                id: statusRule.id,
                isActive: !statusRule.isActive,
            });

            toast.success(
                statusRule.isActive
                    ? "Gratuity rule deactivated successfully"
                    : "Gratuity rule activated successfully",
            );

            setStatusDialogOpen(false);
            setStatusRule(null);
        } catch (error) {
            toast.error(
                getErrorMessage(error, "Unable to update gratuity rule status"),
            );
        }
    };

    const openDeleteDialog = (rule: GratuityRule) => {
        setDeleteRule(rule);
        setDeleteDialogOpen(true);
    };

    const closeDeleteDialog = (open: boolean) => {
        setDeleteDialogOpen(open);

        if (!open) {
            setDeleteRule(null);
        }
    };

    const confirmDelete = async () => {
        if (!deleteRule) return;

        try {
            await deleteMutation.mutateAsync(deleteRule.id);

            toast.success("Gratuity rule deleted successfully");

            setDeleteDialogOpen(false);
            setDeleteRule(null);
        } catch (error) {
            toast.error(
                getErrorMessage(error, "Unable to delete gratuity rule"),
            );
        }
    };

    if (!configurationId) {
        return (
            <div className="py-10 text-center text-sm text-destructive">
                Gratuity configuration not found.
            </div>
        );
    }

    return (
        <div className="space-y-5">
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                <div>
                    {/* <h2 className="text-xl font-semibold tracking-tight">
                        Gratuity Rules
                        </h2> */}

                    <div className="tracking-tight">
                        <Button className="cursor-pointer"
                            variant="outline"
                            size="sm"
                            onClick={() => navigate(-1)}
                        >
                            <ArrowLeft className="mr-2 h-4 w-4" />
                            Back
                        </Button>
                    </div>
                    <p className="mt-1 text-sm text-muted-foreground">
                        Manage eligibility and calculation rules for this configuration.
                    </p>
                </div>

                <Button
                    variant="add"
                    className="cursor-pointer"
                    onClick={openCreateDialog}
                >
                    <Plus className="mr-2 h-4 w-4" />
                    Add Rule
                </Button>
            </div>

            <Card>
                <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <CardTitle className="text-base">
                        Configuration Rules
                    </CardTitle>

                    <div className="relative w-full sm:max-w-xs">
                        <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />

                        <Input
                            value={search}
                            onChange={(event) => setSearch(event.target.value)}
                            placeholder="Search gratuity rules..."
                            className="pl-9"
                        />
                    </div>
                </CardHeader>

                <CardContent>
                    {isError ? (
                        <div className="flex flex-col items-center gap-3 py-10 text-center">
                            <p className="text-sm text-destructive">
                                {getErrorMessage(error, "Unable to load gratuity rules.")}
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
                        <div className="overflow-x-auto">
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>Name</TableHead>
                                        <TableHead>Contract Type</TableHead>
                                        <TableHead>Minimum Service</TableHead>
                                        <TableHead>Wage Days</TableHead>
                                        <TableHead>Month Days</TableHead>
                                        <TableHead>Percentage</TableHead>
                                        <TableHead>Ceiling Amount</TableHead>
                                        <TableHead>Status</TableHead>
                                        <TableHead className="text-right">
                                            Actions
                                        </TableHead>
                                    </TableRow>
                                </TableHeader>

                                <TableBody>
                                    {isLoading ? (
                                        <TableRow>
                                            <TableCell colSpan={9} className="h-28 text-center">
                                                <Loader2 className="mx-auto h-5 w-5 animate-spin text-muted-foreground" />
                                                <span className="mt-2 block text-sm text-muted-foreground">
                                                    Loading gratuity rules...
                                                </span>
                                            </TableCell>
                                        </TableRow>
                                    ) : filteredRules.length === 0 ? (
                                        <TableRow>
                                            <TableCell
                                                colSpan={9}
                                                className="h-28 text-center text-muted-foreground"
                                            >
                                                {search.trim()
                                                    ? "No matching gratuity rules found."
                                                    : "No gratuity rules configured yet."}
                                            </TableCell>
                                        </TableRow>
                                    ) : (
                                        filteredRules.map((rule) => (
                                            <TableRow key={rule.id}>
                                                <TableCell className="font-medium">
                                                    {rule.name}
                                                </TableCell>

                                                <TableCell>
                                                    {rule.contractType === "FIXED_TERM"
                                                        ? "Fixed Term"
                                                        : "Permanent"}
                                                </TableCell>

                                                <TableCell>
                                                    {rule.minServiceYears} years
                                                </TableCell>

                                                <TableCell>{rule.wageDays}</TableCell>
                                                <TableCell>{rule.monthDays}</TableCell>
                                                <TableCell>{rule.percent}%</TableCell>

                                                <TableCell className="whitespace-nowrap">
                                                    {formatAmount(rule.ceilingAmount)}
                                                </TableCell>

                                                <TableCell>
                                                    <Badge
                                                        variant={rule.isActive ? "green" : "destructive"}
                                                    >
                                                        {rule.isActive ? "Active" : "Inactive"}
                                                    </Badge>
                                                </TableCell>

                                                <TableCell>
                                                    <div className="flex justify-end">
                                                        <DropdownMenu>
                                                            <DropdownMenuTrigger asChild>
                                                                <Button
                                                                    variant="ghost"
                                                                    size="icon"
                                                                    aria-label={`Actions for ${rule.name}`}
                                                                >
                                                                    <MoreHorizontal className="h-4 w-4" />
                                                                </Button>
                                                            </DropdownMenuTrigger>

                                                            <DropdownMenuContent align="end">
                                                                <DropdownMenuItem
                                                                    onClick={() => openEditDialog(rule)}
                                                                >
                                                                    <Pencil className="mr-2 h-4 w-4" />
                                                                    Edit
                                                                </DropdownMenuItem>

                                                                <DropdownMenuItem
                                                                    onClick={() => openStatusDialog(rule)}
                                                                >
                                                                    <Power className="mr-2 h-4 w-4" />
                                                                    {rule.isActive ? "Deactivate" : "Activate"}
                                                                </DropdownMenuItem>

                                                                <DropdownMenuItem
                                                                    onClick={() => openDeleteDialog(rule)}
                                                                    className="text-destructive focus:text-destructive"
                                                                >
                                                                    <Trash2 className="mr-2 h-4 w-4" />
                                                                    Delete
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
                    )}
                </CardContent>
            </Card>

            <GratuityRuleDialog
                open={dialogOpen}
                onOpenChange={closeRuleDialog}
                configurationId={configurationId}
                rule={selectedRule}
                onSave={handleSave}
                isSaving={saveMutation.isPending}
            />

            <AlertDialog
                open={statusDialogOpen}
                onOpenChange={closeStatusDialog}
            >
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>
                            {statusRule?.isActive
                                ? "Deactivate Gratuity Rule?"
                                : "Activate Gratuity Rule?"}
                        </AlertDialogTitle>

                        <AlertDialogDescription>
                            Are you sure you want to{" "}
                            {statusRule?.isActive ? "deactivate" : "activate"}{" "}
                            <strong>{statusRule?.name}</strong>?
                        </AlertDialogDescription>
                    </AlertDialogHeader>

                    <AlertDialogFooter>
                        <AlertDialogCancel disabled={activeMutation.isPending}>
                            Cancel
                        </AlertDialogCancel>

                        <Button
                            variant="add"
                            className="cursor-pointer"
                            onClick={handleStatusChange}
                            disabled={activeMutation.isPending}
                        >
                            {activeMutation.isPending
                                ? "Please wait..."
                                : statusRule?.isActive
                                    ? "Deactivate"
                                    : "Activate"}
                        </Button>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>

            <AlertDialog
                open={deleteDialogOpen}
                onOpenChange={closeDeleteDialog}
            >
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>
                            Delete Gratuity Rule?
                        </AlertDialogTitle>

                        <AlertDialogDescription>
                            Are you sure you want to delete{" "}
                            <strong>{deleteRule?.name}</strong>? This action cannot be undone.
                        </AlertDialogDescription>
                    </AlertDialogHeader>

                    <AlertDialogFooter>
                        <AlertDialogCancel disabled={deleteMutation.isPending}>
                            Cancel
                        </AlertDialogCancel>

                        <Button
                            variant="destructive"
                            className="cursor-pointer"
                            onClick={confirmDelete}
                            disabled={deleteMutation.isPending}
                        >
                            {deleteMutation.isPending ? "Deleting..." : "Delete"}
                        </Button>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    );
}
