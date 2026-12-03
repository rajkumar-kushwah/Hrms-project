import { useState } from "react";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { FileDown, Loader2, CheckCircle2, Banknote, Undo2 } from "lucide-react";
import { toast } from "sonner";

import {
    downloadBulkSalarySlips,
    confirmPayroll,
    markPayrollAsPaid,
    revertPayrollToDraft,
} from "@/services/payroll.service";
import { downloadBlobAsFile } from "@/utilis/downloadFile";
import { useCompanyStore } from "@/store/company.store";
import { CompanySelector } from "@/pages/common/CompanySelector";
import { useAuthStore } from "@/store/auth.store";
import { canViewModule, canCreateInModule, canEditInModule } from "@/utilis/roleUtils";

// TYPES

interface PayrollEmployee {
    userId: string;
    user: {
        name: string;
    };
}

interface PayrollTableProps {
    selectedIds: Set<string>;
    month: number;
    year: number;
    onMonthChange: (month: number) => void;
    onYearChange: (year: number) => void;
    isSuperAdmin: boolean;
    selectedDraftEmployees: PayrollEmployee[];
    selectedConfirmedEmployees: PayrollEmployee[];
    selectedDraftIds: string[];
    selectedConfirmedIds: string[];
    onActionComplete: () => void;
}

type PayrollAction = "download" | "confirm" | "paid" | "revert";

type PayrollOperation = (companyIdAtSubmit?: string) => Promise<unknown>;

// CONSTANTS

const MODULE_NAME = "payroll";

const MONTHS = [
    "January",
    "February",
    "March",
    "April",
    "May",
    "June",
    "July",
    "August",
    "September",
    "October",
    "November",
    "December",
];

// HELPERS

const getErrorMessage = (error: unknown): string => {
    if (!error || typeof error !== "object") {
        return "Something went wrong.";
    }

    const err = error as {
        message?: string;
        response?: {
            data?: {
                message?: string;
                error?: string;
            };
        };
    };

    return (
        err.response?.data?.message ||
        err.response?.data?.error ||
        err.message ||
        "Something went wrong."
    );
};

// COMPONENT

export default function PayrollTable({
    selectedIds,
    month,
    year,
    onMonthChange,
    onYearChange,
    isSuperAdmin,
    selectedConfirmedEmployees,
    selectedDraftIds,
    selectedConfirmedIds,
    onActionComplete,
}: PayrollTableProps) {
    const [loadingAction, setLoadingAction] = useState<PayrollAction | null>(null);

    const { user } = useAuthStore();

    // PBAC PERMISSIONS

    const canViewPayroll = canViewModule(user, MODULE_NAME);
    const canCreatePayroll = canCreateInModule(user, MODULE_NAME);
    const canEditPayroll = canEditInModule(user, MODULE_NAME);

    // COMPANY CONTEXT

    const selectedCompanyId = useCompanyStore((state) => state.selectedCompanyId);

    const setSelectedCompanyId = useCompanyStore((state) => state.setSelectedCompanyId);

    const companyRequired = isSuperAdmin && !selectedCompanyId;

    const actionDisabled = loadingAction !== null || selectedIds.size === 0 || companyRequired;

    // ACTION HANDLER

    const runAction = async (
        action: PayrollAction,
        operation: PayrollOperation,
        successMessage: string,
        hasPermission: boolean,
    ) => {
        if (!canViewPayroll || !hasPermission) {
            toast.error("You don't have permission to perform this action.");
            return;
        }

        if (isSuperAdmin && !selectedCompanyId) {
            toast.error("Please select a company first.");
            return;
        }

        const companyIdAtSubmit = selectedCompanyId;

        const isCompanyChanged = () =>
            isSuperAdmin && useCompanyStore.getState().selectedCompanyId !== companyIdAtSubmit;

        setLoadingAction(action);

        try {
            await operation(companyIdAtSubmit || undefined);

            if (isCompanyChanged()) return;

            toast.success(successMessage);
            onActionComplete();
        } catch (error: unknown) {
            if (isCompanyChanged()) return;

            toast.error(getErrorMessage(error));
        } finally {
            setLoadingAction(null);
        }
    };

    // DOWNLOAD SALARY SLIPS

    const handleDownloadSlips = () =>
        runAction(
            "download",
            async (companyIdAtSubmit) => {
                const response = await downloadBulkSalarySlips(
                    Array.from(selectedIds),
                    month,
                    year,
                    companyIdAtSubmit,
                );

                if (
                    isSuperAdmin &&
                    useCompanyStore.getState().selectedCompanyId !== companyIdAtSubmit
                ) {
                    return;
                }

                downloadBlobAsFile(response.data, `salary-slips-${MONTHS[month - 1]}-${year}.zip`);
            },
            "Salary slips downloaded successfully.",
            true,
        );

    // CONFIRM PAYROLL

    const handleConfirm = () =>
        runAction(
            "confirm",
            (companyIdAtSubmit) =>
                confirmPayroll(
                    selectedDraftIds,
                    month,
                    year,
                    isSuperAdmin ? companyIdAtSubmit : undefined,
                ),
            "Payroll confirmed successfully.",
            canCreatePayroll,
        );

    // MARK PAYROLL AS PAID

    const handleMarkPaid = () =>
        runAction(
            "paid",
            (companyIdAtSubmit) =>
                markPayrollAsPaid(
                    selectedConfirmedIds,
                    month,
                    year,
                    undefined,
                    isSuperAdmin ? companyIdAtSubmit : undefined,
                ),
            "Payroll marked as paid successfully.",
            canEditPayroll,
        );

    // REVERT PAYROLL TO DRAFT

    const handleRevert = () =>
        runAction(
            "revert",
            async (companyIdAtSubmit) => {
                await Promise.all(
                    selectedConfirmedEmployees.map((employee) =>
                        revertPayrollToDraft(
                            employee.userId,
                            month,
                            year,
                            isSuperAdmin ? companyIdAtSubmit : undefined,
                        ),
                    ),
                );
            },
            "Payroll reverted to draft successfully.",
            canEditPayroll,
        );

    // ACCESS CONTROL

    if (!canViewPayroll) return null;

    // UI

    return (
        <div className="flex flex-wrap items-center justify-between gap-3">
            {/* FILTERS */}

            <div className="flex flex-wrap items-center gap-2">
                {isSuperAdmin && (
                    <CompanySelector
                        selectedCompanyId={selectedCompanyId}
                        onCompanyChange={setSelectedCompanyId}
                    />
                )}

                <Select
                    value={String(month)}
                    onValueChange={(value) => onMonthChange(Number(value))}
                >
                    <SelectTrigger className="w-[140px]">
                        <SelectValue placeholder="Select month" />
                    </SelectTrigger>

                    <SelectContent position="popper">
                        {MONTHS.map((name, index) => (
                            <SelectItem key={name} value={String(index + 1)}>
                                {name}
                            </SelectItem>
                        ))}
                    </SelectContent>
                </Select>

                <Select value={String(year)} onValueChange={(value) => onYearChange(Number(value))}>
                    <SelectTrigger className="w-[100px]">
                        <SelectValue placeholder="Select year" />
                    </SelectTrigger>

                    <SelectContent position="popper">
                        {Array.from({ length: 6 }, (_, index) => year - 2 + index).map(
                            (itemYear) => (
                                <SelectItem key={itemYear} value={String(itemYear)}>
                                    {itemYear}
                                </SelectItem>
                            ),
                        )}
                    </SelectContent>
                </Select>
            </div>

            {/* PAYROLL ACTIONS */}

            <div className="flex flex-wrap items-center gap-2">
                {/* DOWNLOAD SLIPS */}

                <Button
                    type="button"
                    variant="add"
                    onClick={handleDownloadSlips}
                    disabled={actionDisabled}
                >
                    {loadingAction === "download" ? (
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    ) : (
                        <FileDown className="mr-2 h-4 w-4" />
                    )}
                    Download Slips
                </Button>

                {/* CONFIRM PAYROLL */}

                {canCreatePayroll && (
                    <Button
                        type="button"
                        variant="add"
                        onClick={handleConfirm}
                        disabled={
                            loadingAction !== null ||
                            selectedDraftIds.length === 0 ||
                            companyRequired
                        }
                    >
                        {loadingAction === "confirm" ? (
                            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        ) : (
                            <CheckCircle2 className="mr-2 h-4 w-4" />
                        )}
                        Confirm Payroll
                    </Button>
                )}

                {/* MARK AS PAID */}

                {canEditPayroll && (
                    <Button
                        type="button"
                        variant="add"
                        onClick={handleMarkPaid}
                        disabled={
                            loadingAction !== null ||
                            selectedConfirmedIds.length === 0 ||
                            companyRequired
                        }
                    >
                        {loadingAction === "paid" ? (
                            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        ) : (
                            <Banknote className="mr-2 h-4 w-4" />
                        )}
                        Mark Paid
                    </Button>
                )}

                {/* REVERT TO DRAFT */}

                {canEditPayroll && (
                    <Button
                        type="button"
                        variant="add"
                        onClick={handleRevert}
                        disabled={
                            loadingAction !== null ||
                            selectedConfirmedEmployees.length === 0 ||
                            companyRequired
                        }
                    >
                        {loadingAction === "revert" ? (
                            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        ) : (
                            <Undo2 className="mr-2 h-4 w-4" />
                        )}
                        Revert to Draft
                    </Button>
                )}
            </div>

            {/* SELECTION INFO */}

            {selectedConfirmedEmployees.length > 0 && (
                <span className="text-sm text-muted-foreground">
                    {selectedConfirmedEmployees.length} confirmed employee(s) selected
                </span>
            )}
        </div>
    );
}
