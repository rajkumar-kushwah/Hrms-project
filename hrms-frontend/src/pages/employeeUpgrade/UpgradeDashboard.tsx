import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "sonner";

import {
    Ban,
    CheckCircle2,
    ClipboardList,
    Clock,
    Eye,
    History,
    MoreVertical,
    Pencil,
    Plus,
    RefreshCw,
    Search,
    X,
    XCircle,
} from "lucide-react";

import { getUpgradeRequests, revokeUpgradeApproval } from "@/services/employeeUpgrade.service";

import type { EmployeeUpgrade, EmployeeUpgradeStatus } from "@/types/employeeUpgrade.types";

import { useAuthStore } from "@/store/auth.store";

import {
    canViewModule,
    canCreateInModule,
    canEditInModule,
    isSuperAdminRole,
} from "@/utilis/roleUtils";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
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
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

// CONSTANTS

const MODULE_NAME = "upgrade_dashboard";
const APPROVAL_MODULE = "upgrade_approvals";

// HELPERS

const getStatusClass = (status: EmployeeUpgradeStatus) => {
    const styles: Record<EmployeeUpgradeStatus, string> = {
        DRAFT: "bg-gray-100 text-gray-700 border-gray-300",
        PENDING: "bg-yellow-100 text-yellow-800 border-yellow-300",
        APPROVED: "bg-green-100 text-green-800 border-green-300",
        APPLIED: "bg-emerald-100 text-emerald-800 border-emerald-300",
        REJECTED: "bg-red-100 text-red-800 border-red-300",
        SENT_BACK: "bg-orange-100 text-orange-800 border-orange-300",
        CANCELLED: "bg-slate-100 text-slate-700 border-slate-300",
        REVOKED: "bg-purple-100 text-purple-800 border-purple-300",
    };

    return styles[status] ?? "bg-gray-100 text-gray-700 border-gray-300";
};

const formatLabel = (value: string) =>
    value
        .toLowerCase()
        .replaceAll("_", " ")
        .replace(/\b\w/g, (char) => char.toUpperCase());

const formatDate = (value?: string | null) => {
    if (!value) return "—";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) return "—";

    return date.toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
    });
};

const getErrorMessage = (error: unknown, fallback: string) => {
    const responseError = error as {
        response?: {
            data?: {
                message?: string;
            };
        };
    };

    return responseError.response?.data?.message || fallback;
};

// PAGE

const UpgradeDashboard = () => {
    const { user } = useAuthStore();
    const navigate = useNavigate();

    // PERMISSIONS

    const isSuperAdmin = isSuperAdminRole(user);

    const canViewUpgrade = !isSuperAdmin && canViewModule(user, MODULE_NAME);

    const canCreateUpgrade = canViewUpgrade && canCreateInModule(user, MODULE_NAME);

    const canEditUpgrade = canViewUpgrade && canEditInModule(user, MODULE_NAME);

    const canRevokeApproval = canEditUpgrade && canEditInModule(user, APPROVAL_MODULE);

    // Action column only when user has Create/Edit permission
    const canShowActions = canEditUpgrade;

    // STATE

    const [requests, setRequests] = useState<EmployeeUpgrade[]>([]);
    const [search, setSearch] = useState("");
    const [loading, setLoading] = useState(true);

    const [viewRevokeReason, setViewRevokeReason] = useState<string | null>(null);

    const [revokeTarget, setRevokeTarget] = useState<EmployeeUpgrade | null>(null);

    const [revokeReason, setRevokeReason] = useState("");
    const [revokeLoading, setRevokeLoading] = useState(false);

    // LOAD REQUESTS

    const fetchRequests = useCallback(async () => {
        if (!canViewUpgrade || !user?.companyId) {
            setRequests([]);
            setLoading(false);
            return;
        }

        try {
            setLoading(true);

            const response = await getUpgradeRequests();

            setRequests(response.data.data ?? []);
        } catch (error: unknown) {
            toast.error(getErrorMessage(error, "Failed to load upgrade requests."));

            setRequests([]);
        } finally {
            setLoading(false);
        }
    }, [canViewUpgrade, user?.companyId]);

    useEffect(() => {
        void fetchRequests();
    }, [fetchRequests]);

    // STATISTICS

    const stats = useMemo(
        () => ({
            total: requests.length,

            draft: requests.filter((item) => item.status === "DRAFT").length,

            pending: requests.filter((item) => item.status === "PENDING").length,

            approved: requests.filter(
                (item) => item.status === "APPROVED" || item.status === "APPLIED",
            ).length,

            rejected: requests.filter((item) => item.status === "REJECTED").length,

            revoked: requests.filter((item) => item.status === "REVOKED").length,
        }),
        [requests],
    );

    const statCards = [
        {
            title: "Total Requests",
            value: stats.total,
            icon: ClipboardList,
            color: "text-blue-600",
        },
        {
            title: "Draft Requests",
            value: stats.draft,
            icon: Clock,
            color: "text-orange-600",
        },
        {
            title: "Pending Requests",
            value: stats.pending,
            icon: Clock,
            color: "text-yellow-600",
        },
        {
            title: "Approved Requests",
            value: stats.approved,
            icon: CheckCircle2,
            color: "text-green-600",
        },
        {
            title: "Rejected Requests",
            value: stats.rejected,
            icon: XCircle,
            color: "text-red-600",
        },
        {
            title: "Revoked Requests",
            value: stats.revoked,
            icon: Ban,
            color: "text-purple-600",
        },
    ];

    // SEARCH

    const filteredRequests = useMemo(() => {
        const value = search.trim().toLowerCase();

        if (!value) return requests;

        return requests.filter((item) =>
            [
                item.employee?.name,
                item.employee?.employeeCode,
                item.upgradeType,
                item.status,
                item.requestedBy?.name,
            ]
                .filter(Boolean)
                .some((field) => String(field).toLowerCase().includes(value)),
        );
    }, [requests, search]);

    // EDIT & RESUBMIT

    const handleEditRequest = (item: EmployeeUpgrade) => {
        const requestedById = String(item.requestedBy?.id ?? "");
        const currentUserId = String(user?.id ?? "");

        if (!canEditUpgrade) {
            toast.error("You do not have permission to edit upgrade requests.");
            return;
        }

        if (item.status !== "SENT_BACK") {
            toast.error("Only sent-back requests can be edited.");
            return;
        }

        if (!requestedById || requestedById !== currentUserId) {
            toast.error("You are not allowed to edit this request.");
            return;
        }

        navigate(`/employee-upgrade/${item.id}/edit`);
    };

    // CREATE CORRECTION

    const handleCreateCorrection = (item: EmployeeUpgrade) => {
        if (!canCreateUpgrade) {
            toast.error("You do not have permission to create correction requests.");
            return;
        }

        if (item.status !== "APPLIED") {
            toast.error("Correction can only be created for applied upgrades.");
            return;
        }

        navigate(`/employee-upgrade/${item.id}/correction`);
    };

    // REVOKE APPROVAL

    const openRevokeDialog = (item: EmployeeUpgrade) => {
        setRevokeTarget(item);
        setRevokeReason("");
    };

    const closeRevokeDialog = () => {
        if (revokeLoading) return;

        setRevokeTarget(null);
        setRevokeReason("");
    };

    const handleRevokeApproval = async () => {
        if (!revokeTarget || !canRevokeApproval) return;

        const reason = revokeReason.trim();

        if (!reason) {
            toast.error("Revocation reason is required.");
            return;
        }

        try {
            setRevokeLoading(true);

            await revokeUpgradeApproval(revokeTarget.id, reason);

            toast.success("Upgrade approval revoked successfully.");

            setRevokeTarget(null);
            setRevokeReason("");

            await fetchRequests();
        } catch (error: unknown) {
            toast.error(getErrorMessage(error, "Failed to revoke upgrade approval."));
        } finally {
            setRevokeLoading(false);
        }
    };

    // PAGE PERMISSION

    if (isSuperAdmin || !canViewUpgrade) {
        return (
            <div className="p-6">
                <Card>
                    <CardContent className="py-10 text-center">
                        <ClipboardList className="mx-auto mb-3 h-8 w-8 text-muted-foreground" />

                        <p className="font-medium">Access Denied</p>

                        <p className="mt-1 text-sm text-muted-foreground">
                            You do not have permission to view Employee Upgrade.
                        </p>
                    </CardContent>
                </Card>
            </div>
        );
    }

    // JSX

    return (
        <div className="w-full min-w-0 space-y-5 p-4 md:p-6">
            {/* HEADER */}

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                    <h1 className="text-2xl font-semibold tracking-tight">Employee Upgrade</h1>

                    <p className="text-sm text-muted-foreground">
                        Monitor employee promotion, increment and transfer requests.
                    </p>
                </div>

                <div className="flex flex-wrap justify-end gap-2">
                    <Button
                        variant="add"
                        size="sm"
                        onClick={() => void fetchRequests()}
                        disabled={loading}
                    >
                        <RefreshCw className={`mr-2 h-4 w-4 ${loading ? "animate-spin" : ""}`} />
                        Refresh
                    </Button>

                    {canCreateUpgrade && (
                        <Button variant="add" size="sm" asChild>
                            <Link to="/employee-upgrade/initiate">
                                <Plus className="mr-2 h-4 w-4" />
                                Initiate Upgrade
                            </Link>
                        </Button>
                    )}

                    <Button variant="add" size="sm" asChild>
                        <Link to="/employee-upgrade/history">
                            <History className="mr-2 h-4 w-4" />
                            View History
                        </Link>
                    </Button>
                </div>
            </div>

            {/* STATISTICS */}

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
                {statCards.map((item) => {
                    const Icon = item.icon;

                    return (
                        <Card key={item.title}>
                            <CardContent className="flex items-center justify-between">
                                <div>
                                    <p className="text-xs font-medium text-muted-foreground">
                                        {item.title}
                                    </p>

                                    <p className="mt-1 text-2xl font-bold">
                                        {loading ? "—" : item.value}
                                    </p>
                                </div>

                                <Icon className={`h-6 w-6 ${item.color}`} />
                            </CardContent>
                        </Card>
                    );
                })}
            </div>

            {/* REQUESTS TABLE */}

            <Card>
                <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                        <CardTitle className="text-base">Recent Upgrade Requests</CardTitle>

                        <p className="text-sm text-muted-foreground">
                            View and track employee upgrade requests.
                        </p>
                    </div>

                    <div className="relative w-full sm:max-w-xs">
                        <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />

                        <Input
                            placeholder="Search employee or type..."
                            value={search}
                            onChange={(event) => setSearch(event.target.value)}
                            className="pl-9"
                        />
                    </div>
                </CardHeader>

                <CardContent>
                    <div className="w-full overflow-x-auto">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Employee</TableHead>
                                    <TableHead>Upgrade Type</TableHead>
                                    <TableHead>Effective Date</TableHead>
                                    <TableHead>Requested By</TableHead>
                                    <TableHead>Status</TableHead>
                                    <TableHead>Created At</TableHead>
                                    <TableHead>Revoke Reason</TableHead>

                                    {canShowActions && (
                                        <TableHead className="text-right">Action</TableHead>
                                    )}
                                </TableRow>
                            </TableHeader>

                            <TableBody>
                                {loading ? (
                                    <TableRow>
                                        <TableCell
                                            colSpan={canShowActions ? 8 : 7}
                                            className="h-24 text-center text-muted-foreground"
                                        >
                                            Loading upgrade requests...
                                        </TableCell>
                                    </TableRow>
                                ) : filteredRequests.length === 0 ? (
                                    <TableRow>
                                        <TableCell
                                            colSpan={canShowActions ? 8 : 7}
                                            className="h-24 text-center text-muted-foreground"
                                        >
                                            No upgrade requests found.
                                        </TableCell>
                                    </TableRow>
                                ) : (
                                    filteredRequests.map((item) => {
                                        const isRequester =
                                            String(item.requestedBy?.id ?? "") ===
                                            String(user?.id ?? "");

                                        const canEdit =
                                            canEditUpgrade &&
                                            item.status === "SENT_BACK" &&
                                            isRequester;

                                        const canRevoke =
                                            canRevokeApproval &&
                                            item.status === "APPROVED" &&
                                            !item.appliedAt;

                                        const canCorrect =
                                            canCreateUpgrade && item.status === "APPLIED";

                                        const showAction = canEdit || canRevoke || canCorrect;

                                        return (
                                            <TableRow key={item.id}>
                                                <TableCell>
                                                    <div className="font-medium">
                                                        {item.employee?.name ?? "—"}
                                                    </div>

                                                    <div className="text-xs text-muted-foreground">
                                                        {item.employee?.employeeCode ?? "—"}
                                                    </div>
                                                </TableCell>

                                                <TableCell>
                                                    {formatLabel(item.upgradeType)}
                                                </TableCell>

                                                <TableCell>
                                                    {formatDate(item.effectiveDate)}
                                                </TableCell>

                                                <TableCell>
                                                    {item.requestedBy?.name ?? "—"}
                                                </TableCell>

                                                <TableCell>
                                                    <Badge
                                                        variant="outline"
                                                        className={getStatusClass(item.status)}
                                                    >
                                                        {formatLabel(item.status)}
                                                    </Badge>
                                                </TableCell>

                                                <TableCell>{formatDate(item.createdAt)}</TableCell>
                                                <TableCell>
                                                    {item.status === "REVOKED" ? (
                                                        <Button
                                                            className="cursor-pointer"
                                                            type="button"
                                                            variant="ghost"
                                                            size="icon"
                                                            onClick={() =>
                                                                setViewRevokeReason(
                                                                    item.revokeReason ||
                                                                        "No reason provided",
                                                                )
                                                            }
                                                            title="View revoke reason"
                                                        >
                                                            <Eye className="h-4 w-4" />
                                                        </Button>
                                                    ) : (
                                                        "—"
                                                    )}
                                                </TableCell>
                                                {viewRevokeReason !== null && (
                                                    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
                                                        <Card className="w-full max-w-md bg-background p-5 shadow-lg">
                                                            <div className="mb-4 flex items-center justify-between">
                                                                <h3 className="text-lg font-semibold">
                                                                    Revoke Reason
                                                                </h3>

                                                                <Button
                                                                    variant="ghost"
                                                                    size="icon"
                                                                    onClick={() =>
                                                                        setViewRevokeReason(null)
                                                                    }
                                                                >
                                                                    <X className="h-4 w-4" />
                                                                </Button>
                                                            </div>

                                                            <div className="rounded-md border bg-muted/30 p-3">
                                                                <p className="whitespace-pre-wrap break-words text-sm">
                                                                    {viewRevokeReason}
                                                                </p>
                                                            </div>

                                                            <div className="mt-5 flex justify-end">
                                                                <Button
                                                                    className="cursor-pointer"
                                                                    variant="add"
                                                                    onClick={() =>
                                                                        setViewRevokeReason(null)
                                                                    }
                                                                >
                                                                    Close
                                                                </Button>
                                                            </div>
                                                        </Card>
                                                    </div>
                                                )}

                                                {canShowActions && (
                                                    <TableCell className="sticky right-0 bg-card text-right">
                                                        {showAction && (
                                                            <DropdownMenu>
                                                                <DropdownMenuTrigger asChild>
                                                                    <Button
                                                                        type="button"
                                                                        variant="ghost"
                                                                        size="icon"
                                                                    >
                                                                        <MoreVertical className="h-4 w-4" />
                                                                    </Button>
                                                                </DropdownMenuTrigger>

                                                                <DropdownMenuContent align="end">
                                                                    {canEdit && (
                                                                        <DropdownMenuItem
                                                                            onClick={() =>
                                                                                handleEditRequest(
                                                                                    item,
                                                                                )
                                                                            }
                                                                        >
                                                                            <Pencil className="mr-2 h-4 w-4" />
                                                                            Edit & Resubmit
                                                                        </DropdownMenuItem>
                                                                    )}

                                                                    {canCorrect && (
                                                                        <DropdownMenuItem
                                                                            onClick={() =>
                                                                                handleCreateCorrection(
                                                                                    item,
                                                                                )
                                                                            }
                                                                        >
                                                                            <Pencil className="mr-2 h-4 w-4" />
                                                                            Create Correction
                                                                        </DropdownMenuItem>
                                                                    )}

                                                                    {canRevoke && (
                                                                        <DropdownMenuItem
                                                                            className="text-red-600 focus:text-red-600"
                                                                            onClick={() =>
                                                                                openRevokeDialog(
                                                                                    item,
                                                                                )
                                                                            }
                                                                        >
                                                                            <Ban className="mr-2 h-4 w-4" />
                                                                            Revoke Approval
                                                                        </DropdownMenuItem>
                                                                    )}
                                                                </DropdownMenuContent>
                                                            </DropdownMenu>
                                                        )}
                                                    </TableCell>
                                                )}
                                            </TableRow>
                                        );
                                    })
                                )}
                            </TableBody>
                        </Table>
                    </div>

                    <div className="mt-3 text-xs text-muted-foreground">
                        Showing {filteredRequests.length} of {requests.length} loaded requests
                    </div>
                </CardContent>
            </Card>

            {/* REVOKE APPROVAL MODAL */}

            {revokeTarget && (
                <div className="fixed inset-0 z-50 flex items-center justify-center  bg-black/10 p-4">
                    <Card className="w-full max-w-md bg-background">
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2 text-lg">
                                <Ban className="h-5 w-5 text-red-600" />
                                Revoke Approval
                            </CardTitle>

                            <p className="text-sm text-muted-foreground">
                                Revoke the approval for{" "}
                                <span className="font-medium text-foreground">
                                    {revokeTarget.employee?.name ?? "this employee"}
                                </span>
                                ? Please provide a reason.
                            </p>
                        </CardHeader>

                        <CardContent className="space-y-4">
                            <div className="space-y-2">
                                <label htmlFor="revoke-reason" className="text-sm font-medium">
                                    Revocation Reason
                                </label>

                                <Textarea
                                    id="revoke-reason"
                                    placeholder="Enter reason for revoking approval..."
                                    value={revokeReason}
                                    onChange={(event) => setRevokeReason(event.target.value)}
                                    rows={3}
                                    disabled={revokeLoading}
                                />
                            </div>

                            <div className="flex justify-end gap-2">
                                <Button
                                    type="button"
                                    variant="outline"
                                    onClick={closeRevokeDialog}
                                    disabled={revokeLoading}
                                >
                                    Cancel
                                </Button>

                                <Button
                                    type="button"
                                    variant="destructive"
                                    onClick={() => void handleRevokeApproval()}
                                    disabled={revokeLoading || !revokeReason.trim()}
                                >
                                    {revokeLoading ? "Revoking..." : "Revoke Approval"}
                                </Button>
                            </div>
                        </CardContent>
                    </Card>
                </div>
            )}
        </div>
    );
};

export default UpgradeDashboard;
