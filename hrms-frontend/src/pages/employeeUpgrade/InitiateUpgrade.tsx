
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import { ArrowLeft, Lock, Save } from "lucide-react";

import { getEmployees } from "@/services/employee.service";
import { getCategories } from "@/services/category.service";
import {
    createUpgradeRequest,
    getUpgradeRequestById,
    resubmitUpgradeRequest,
} from "@/services/employeeUpgrade.service";

import { useAuthStore } from "@/store/auth.store";
import {
    canCreateInModule,
    canEditInModule,
    canViewModule,
    isSuperAdminRole,
} from "@/utilis/roleUtils";

import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from "@/components/ui/card";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";


// TYPES


interface Employee {
    id: string;
    name: string;
    employeeCode?: string | null;
    designation?: string | null;
    grossSalary?: number | null;
    categoryId?: string | null;
    branchId?: string | null;
    employmentStatus?: string | null;
}

interface Option {
    id: string;
    name: string;
    branchId?: string;
}

interface ProposedData {
    designation: string;
    grossSalary: string;
    categoryId: string;
}

type FieldKey = keyof ProposedData;
type FieldKind = "text" | "money" | "category";

type Changes = Partial<Record<FieldKey, string | number>>;

interface Approval {
    id: string;
    status: string;
    comments?: string | null;
    approver?: {
        id?: string;
        name?: string;
    };
}

interface UpgradeRequest {
    id: string;
    companyId: string;
    employeeId: string;
    requestedById: string;
    upgradeType: string;
    status: string;
    currentData: Record<string, unknown>;
    proposedData: Record<string, unknown>;
    effectiveDate: string;
    reason: string;
    remarks?: string | null;
    employee?: Partial<Employee>;
    approvals?: Approval[];
}

interface FieldConfig {
    key: FieldKey;
    label: string;
    kind: FieldKind;
}


// CONSTANTS


const MODULE_NAME = "upgrade_dashboard";

const INITIAL_PROPOSED_DATA: ProposedData = {
    designation: "",
    grossSalary: "",
    categoryId: "",
};

const UPGRADE_TYPES = [
    { value: "PROMOTION", label: "Promotion" },
    { value: "INCREMENT", label: "Increment" },
    { value: "TRANSFER", label: "Category Transfer" },
];

const FIELDS: FieldConfig[] = [
    {
        key: "designation",
        label: "Designation",
        kind: "text",
    },
    {
        key: "grossSalary",
        label: "Gross Salary",
        kind: "money",
    },
    {
        key: "categoryId",
        label: "Category",
        kind: "category",
    },
];

const CARD_CLASS = "w-full min-w-0 gap-0 overflow-hidden py-0";
const TRIGGER_CLASS = "w-full min-w-0";
const CONTENT_CLASS = "max-h-72";


// HELPERS


const getResponseData = <T,>(response: unknown): T[] => {
    const body = (response as { data?: unknown })?.data;

    if (Array.isArray(body)) {
        return body as T[];
    }

    if (body && typeof body === "object") {
        const result = body as Record<string, unknown>;

        for (const key of ["data", "employees", "categories"]) {
            if (Array.isArray(result[key])) {
                return result[key] as T[];
            }
        }
    }

    return [];
};

const getResponseRecord = <T,>(response: unknown): T | null => {
    const body = (response as { data?: unknown })?.data;

    if (!body || typeof body !== "object") {
        return null;
    }

    const result = body as Record<string, unknown>;

    if (result.data && typeof result.data === "object") {
        const data = result.data as Record<string, unknown>;

        if (data.upgrade && typeof data.upgrade === "object") {
            return data.upgrade as T;
        }

        return data as T;
    }

    if (result.upgrade && typeof result.upgrade === "object") {
        return result.upgrade as T;
    }

    return result as T;
};

const getErrorMessage = (error: unknown): string | undefined => {
    if (!error || typeof error !== "object") {
        return undefined;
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
        undefined
    );
};

const toEmployee = (item: Record<string, unknown>): Employee => {
    const branch = item.branch as | { id?: string | number } | null | undefined;

    return {
        id: String(item.id ?? ""),
        name: String(item.name ?? item.fullName ?? item.employeeName ?? "",
        ),

        employeeCode: item.employeeCode ? String(item.employeeCode) : null,
        designation: item.designation ? String(item.designation) : null,
        grossSalary: item.grossSalary == null ? null : Number(item.grossSalary),
        categoryId: item.categoryId == null ? null : String(item.categoryId),
        branchId: item.branchId != null ? String(item.branchId) : branch?.id != null ? String(branch.id) : null,
        employmentStatus: item.employmentStatus ? String(item.employmentStatus) : null,
    };
};

const toOptions = (
    rows: Record<string, unknown>[],
): Option[] =>
    rows
        .map((item) => {
            const branch = item.branch as | { id?: string | number } | null | undefined;

            return {
                id: String(item.id ?? ""),
                name: String(item.name ?? item.categoryName ?? item.displayName ?? item.title ?? "",
                ),
                branchId: item.branchId != null ? String(item.branchId) : branch?.id != null ? String(branch.id) : undefined,
            };
        })
        .filter((item) => item.id && item.name);

const nameOf = (options: Option[], id?: string | null): string => {
    if (!id) return "—";

    return options.find((item) => item.id === id)?.name ?? "—";
};

const formatCurrency = (value: number): string =>
    new Intl.NumberFormat("en-IN", {
        style: "currency", currency: "INR", maximumFractionDigits: 0,
    }).format(value);

const toDateInput = (value?: string | Date | null): string => {
    if (!value) return "";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) return "";

    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
};


// COMPONENT


const InitiateUpgrade = () => {
    const navigate = useNavigate();
    const { id: upgradeId } = useParams<{ id: string }>();

    const { user } = useAuthStore();

    const companyId = String(user?.companyId ?? "");
    const isEditMode = Boolean(upgradeId);
    const isSuperAdmin = isSuperAdminRole(user);

    const hasViewPermission = canViewModule(user, MODULE_NAME);
    const hasCreatePermission = canCreateInModule(user, MODULE_NAME);
    const hasEditPermission = canEditInModule(user, MODULE_NAME);

    const isAccessDenied =
        isSuperAdmin ||
        !hasViewPermission ||
        (isEditMode ? !hasEditPermission : !hasCreatePermission);


    // STATE


    const [employees, setEmployees] = useState<Employee[]>([]);
    const [categories, setCategories] = useState<Option[]>([]);

    const [selectedEmployeeId, setSelectedEmployeeId] = useState("");
    const [selectedEmployee, setSelectedEmployee] =
        useState<Employee | null>(null);

    const [upgradeRequest, setUpgradeRequest] =
        useState<UpgradeRequest | null>(null);

    const [upgradeType, setUpgradeType] = useState("");
    const [effectiveDate, setEffectiveDate] = useState("");

    const [proposedData, setProposedData] =
        useState<ProposedData>({ ...INITIAL_PROPOSED_DATA });

    const [reason, setReason] = useState("");
    const [remarks, setRemarks] = useState("");

    const [loading, setLoading] = useState(false);
    const [detailLoading, setDetailLoading] = useState(false);
    const [submitting, setSubmitting] = useState(false);


    // LOAD EMPLOYEES AND CATEGORIES


    useEffect(() => {
        if (isAccessDenied || !companyId) {
            setEmployees([]);
            setCategories([]);
            return;
        }

        let active = true;

        const loadData = async () => {
            setLoading(true);

            try {
                const categoryResponse = await getCategories(companyId);

                if (!active) return;

                setCategories(
                    toOptions(
                        getResponseData<Record<string, unknown>>(
                            categoryResponse,
                        ),
                    ),
                );

                if (!isEditMode) {
                    const employeeResponse = await getEmployees(companyId);

                    if (!active) return;

                    setEmployees(getResponseData<Record<string, unknown>>(employeeResponse,)
                        .map(toEmployee)
                        .filter((employee) => employee.id && employee.name),
                    );
                }
            } catch (error) {
                if (!active) return;

                toast.error(
                    getErrorMessage(error) || "Unable to load employee data",
                );
            } finally {
                if (active) setLoading(false);
            }
        };

        void loadData();

        return () => {
            active = false;
        };
    }, [companyId, isEditMode, isAccessDenied]);


    // LOAD SENT-BACK REQUEST


    useEffect(() => {
        if (
            isAccessDenied || !isEditMode || !upgradeId || !companyId
        ) {
            return;
        }

        let active = true;

        const loadRequest = async () => {
            setDetailLoading(true);

            try {
                const response = await getUpgradeRequestById(upgradeId);

                if (!active) return;

                const request = getResponseRecord<UpgradeRequest>(response);

                if (!request) {
                    throw new Error("Upgrade request not found");
                }

                if (request.status !== "SENT_BACK") {
                    toast.error("Only sent-back requests can be edited");
                    navigate("/employee-upgrade/dashboard");
                    return;
                }

                if (request.requestedById !== String(user?.id ?? "")) {
                    toast.error("You are not allowed to edit this request");
                    navigate("/employee-upgrade/dashboard");
                    return;
                }

                if (request.companyId !== companyId) {
                    toast.error("This request belongs to another company");
                    navigate("/employee-upgrade/dashboard");
                    return;
                }

                setUpgradeRequest(request);

                const currentData = request.currentData ?? {};
                const employeeData = request.employee ?? {};

                const employee = toEmployee({
                    ...employeeData,
                    id: request.employeeId,
                    name: employeeData.name ?? "Employee",
                    designation: employeeData.designation ?? currentData.designation,
                    grossSalary: employeeData.grossSalary ?? currentData.grossSalary,
                    categoryId: employeeData.categoryId ?? currentData.categoryId,
                });

                setSelectedEmployee(employee);
                setSelectedEmployeeId(request.employeeId);

                setUpgradeType(request.upgradeType);
                setEffectiveDate(toDateInput(request.effectiveDate));

                setReason(request.reason ?? "");
                setRemarks(request.remarks ?? "");

                const proposed = request.proposedData ?? {};

                setProposedData({
                    designation: proposed.designation == null ? "" : String(proposed.designation),

                    grossSalary: proposed.grossSalary == null ? "" : String(proposed.grossSalary),

                    categoryId: proposed.categoryId == null ? "" : String(proposed.categoryId),
                });
            } catch (error) {
                if (!active) return;

                toast.error(getErrorMessage(error) || "Unable to load upgrade request",
                );
            } finally {
                if (active) setDetailLoading(false);
            }
        };

        void loadRequest();

        return () => {
            active = false;
        };
    }, [isAccessDenied, isEditMode, upgradeId, companyId, user?.id, navigate,]);


    // CURRENT EMPLOYEE


    const currentEmployee = useMemo(() => {
        if (isEditMode) return selectedEmployee;
        return employees.find((employee) => employee.id === selectedEmployeeId,) ?? null;
    }, [isEditMode, selectedEmployee, employees, selectedEmployeeId,
    ]);


    // CATEGORY OPTIONS FOR SELECTED EMPLOYEE


    const categoryOptions = useMemo(() => {
        const branchId = currentEmployee?.branchId;

        if (!branchId) return [];

        return categories.filter((category) => category.branchId === branchId,);
    }, [categories, currentEmployee?.branchId]);


    // UPDATE PROPOSED DATA


    const updateProposedData = (field: FieldKey, value: string) => {
        setProposedData((previous) => ({
            ...previous,
            [field]: value,
        }));
    };

    const handleEmployeeChange = (employeeId: string) => {
        setSelectedEmployeeId(employeeId);
        setProposedData({ ...INITIAL_PROPOSED_DATA });
    };


    // CURRENT VS PROPOSED CHANGES


    const changes = useMemo<Changes>(() => {
        const result: Changes = {};

        if (!currentEmployee) return result;

        FIELDS.forEach(({ key, kind }) => {
            const value = proposedData[key].trim();

            if (!value) return;

            const currentValue = currentEmployee[key];

            if (kind === "money") {
                const salary = Number(value);

                if (Number.isFinite(salary) && salary >= 0 && salary !== Number(currentValue ?? 0)
                ) {
                    result[key] = salary;
                }

                return;
            }

            if (value !== String(currentValue ?? "")) {
                result[key] = value;
            }
        });

        return result;
    }, [currentEmployee, proposedData]);


    // DISPLAY VALUE


    const displayValue = (kind: FieldKind, value: unknown): string => {
        if (value == null || value === "") return "—";

        if (kind === "money") {
            return Number.isFinite(Number(value))
                ? formatCurrency(Number(value))
                : "—";
        }

        if (kind === "category") {
            return nameOf(categories, String(value));
        }

        return String(value);
    };


    // SALARY CHANGE PERCENTAGE


    const hikePercent = useMemo(() => {
        const oldSalary = Number(currentEmployee?.grossSalary);

        if (!("grossSalary" in changes) || oldSalary <= 0) {
            return null;
        }

        return Math.round(
            ((Number(changes.grossSalary) - oldSalary) / oldSalary) * 1000,
        ) / 10;
    }, [currentEmployee?.grossSalary, changes]);


    // APPROVER COMMENTS


    const approverComments = useMemo(() => 
        (upgradeRequest?.approvals ?? []).filter((approval) => Boolean(approval.comments?.trim()),), [upgradeRequest],
    );


    // SUBMIT


    const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (isAccessDenied) { toast.error("You do not have permission"); return; }

        if (!companyId) {
            toast.error("Company context is missing");
            return;
        }

        if (!currentEmployee) {
            toast.error("Please select an employee");
            return;
        }

        if (!effectiveDate || !reason.trim()) {
            toast.error("Please fill all required fields");
            return;
        }

        if (!isEditMode && !upgradeType) {
            toast.error("Please select upgrade type");
            return;
        }

        if (proposedData.grossSalary.trim() !== "") {
            const salary = Number(proposedData.grossSalary);

            if (!Number.isFinite(salary) || salary < 0) {
                toast.error("Please enter a valid gross salary");
                return;
            }
        }

        if (!Object.keys(changes).length) {
            toast.error("Please change at least one employee detail");
            return;
        }

        const updatedProposedData = {
            ...(changes.designation !== undefined && {
                designation: String(changes.designation),
            }),
            ...(changes.categoryId !== undefined && {
                categoryId: String(changes.categoryId),
            }),
            ...(changes.grossSalary !== undefined && {
                grossSalary: Number(changes.grossSalary),
            }),
        };

        try {
            setSubmitting(true);

            if (isEditMode && upgradeId) {
                await resubmitUpgradeRequest(upgradeId, {
                    proposedData: updatedProposedData,
                    effectiveDate,
                    reason: reason.trim(),
                    remarks: remarks.trim() || null,
                });

                toast.success("Upgrade request resubmitted successfully");
            } else {
                await createUpgradeRequest({
                    employeeId: currentEmployee.id,
                    upgradeType,
                    proposedData: updatedProposedData,
                    effectiveDate,
                    reason: reason.trim(),
                    remarks: remarks.trim() || undefined,
                });

                toast.success("Upgrade request created successfully");
            }

            navigate("/employee-upgrade/dashboard");
        } catch (error) {
            toast.error(
                getErrorMessage(error) ||
                (isEditMode
                    ? "Unable to resubmit upgrade request"
                    : "Unable to create upgrade request"),
            );
        } finally {
            setSubmitting(false);
        }
    };

    const goBack = () => {
        navigate("/employee-upgrade/dashboard");
    };


    // ACCESS CONTROL


    if (isAccessDenied) {
        return (
            <div className="p-6">
                <Card>
                    <CardContent className="py-10 text-center">
                        <Lock className="mx-auto mb-3 h-8 w-8 text-muted-foreground" />
                        <p className="font-medium">Access Denied</p>
                        <p className="mt-1 text-sm text-muted-foreground">
                            You do not have permission to access this page.
                        </p>
                    </CardContent>
                </Card>
            </div>
        );
    }

   
    // JSX
   

    return (
        <div className="flex w-full min-w-0 flex-col gap-4">

            {/* HEADER */}

            <div className="flex min-w-0 items-center gap-3">
                <Button
                    type="button"
                    variant="add"
                    size="icon"
                    className="shrink-0 cursor-pointer"
                    onClick={goBack}
                    aria-label="Back"
                >
                    <ArrowLeft className="h-4 w-4" />
                </Button>

                <div className="min-w-0">
                    <h2 className="text-base font-semibold">
                        {isEditMode ? "Edit upgrade request" : "Initiate upgrade"}
                    </h2>

                    <p className="text-sm text-muted-foreground">
                        {isEditMode
                            ? "Update the sent-back request and resubmit it."
                            : "Create a promotion, increment or category transfer request."}
                    </p>
                </div>
            </div>

            {(loading || detailLoading) && (
                <p className="text-sm text-muted-foreground">
                    Loading request details...
                </p>
            )}

            <form
                onSubmit={handleSubmit}
                className="flex w-full min-w-0 flex-col gap-4"
            >

                {/* EMPLOYEE */}

                <Card className={CARD_CLASS}>
                    <CardHeader className="p-4 pb-2">
                        <CardTitle className="text-base">
                            Employee Selection
                        </CardTitle>
                        <CardDescription>
                            {isEditMode
                                ? "Employee cannot be changed while resubmitting."
                                : "Select an employee from your company."}
                        </CardDescription>
                    </CardHeader>

                    <CardContent className="grid grid-cols-1 gap-4 p-4 pt-2 md:grid-cols-2">
                        <div className="space-y-2">
                            <Label>Employee *</Label>

                            {isEditMode ? (
                                <div className="flex min-h-10 items-center gap-2 rounded-md border bg-muted/40 px-3 text-sm">
                                    <Lock className="h-4 w-4 text-muted-foreground" />
                                    {currentEmployee?.name ?? "Loading employee..."}
                                    {currentEmployee?.employeeCode
                                        ? ` (${currentEmployee.employeeCode})`
                                        : ""}
                                </div>
                            ) : (
                                <Select
                                    value={selectedEmployeeId}
                                    onValueChange={handleEmployeeChange}
                                    disabled={!companyId || loading}
                                >
                                    <SelectTrigger className={TRIGGER_CLASS}>
                                        <SelectValue placeholder="Select employee" />
                                    </SelectTrigger>

                                    <SelectContent
                                        position="popper"
                                        className={CONTENT_CLASS}
                                    >
                                        {employees.map((employee) => (
                                            <SelectItem
                                                key={employee.id}
                                                value={employee.id}
                                            >
                                                {employee.name}
                                                {employee.employeeCode
                                                    ? ` (${employee.employeeCode})`
                                                    : ""}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            )}
                        </div>
                    </CardContent>
                </Card>

                {/* UPGRADE INFORMATION */}

                <Card className={CARD_CLASS}>
                    <CardHeader className="p-4 pb-2">
                        <CardTitle className="text-base">
                            Upgrade Information
                        </CardTitle>
                        <CardDescription>
                            Select upgrade type and effective date.
                        </CardDescription>
                    </CardHeader>

                    <CardContent className="grid grid-cols-1 gap-4 p-4 pt-2 md:grid-cols-2">
                        <div className="space-y-2">
                            <Label>Upgrade Type *</Label>

                            {isEditMode ? (
                                <div className="flex min-h-10 items-center gap-2 rounded-md border bg-muted/40 px-3 text-sm">
                                    <Lock className="h-4 w-4 text-muted-foreground" />
                                    {UPGRADE_TYPES.find(
                                        (item) => item.value === upgradeType,
                                    )?.label ?? upgradeType}
                                </div>
                            ) : (
                                <Select
                                    value={upgradeType}
                                    onValueChange={setUpgradeType}
                                >
                                    <SelectTrigger className={TRIGGER_CLASS}>
                                        <SelectValue placeholder="Select upgrade type" />
                                    </SelectTrigger>

                                    <SelectContent position="popper">
                                        {UPGRADE_TYPES.map((item) => (
                                            <SelectItem
                                                key={item.value}
                                                value={item.value}
                                            >
                                                {item.label}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            )}
                        </div>

                        <div className="space-y-2">
                            <Label>Effective Date *</Label>
                            <Input
                                type="date"
                                value={effectiveDate}
                                onChange={(event) =>
                                    setEffectiveDate(event.target.value)
                                }
                            />
                        </div>
                    </CardContent>
                </Card>

                {/* APPROVAL COMMENTS */}

                {isEditMode && approverComments.length > 0 && (
                    <Card className={CARD_CLASS}>
                        <CardHeader className="p-4 pb-2">
                            <CardTitle className="text-base">
                                Approval Feedback
                            </CardTitle>
                            <CardDescription>
                                Review approver comments before resubmitting.
                            </CardDescription>
                        </CardHeader>

                        <CardContent className="flex flex-col gap-3 p-4 pt-2">
                            {approverComments.map((approval) => (
                                <div
                                    key={approval.id}
                                    className="rounded-md border bg-muted/30 p-3"
                                >
                                    <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                                        <p className="text-sm font-medium">
                                            {approval.approver?.name ?? "Approver"}
                                        </p>

                                        <span className="text-xs text-muted-foreground">
                                            {approval.status.replaceAll("_", " ")}
                                        </span>
                                    </div>

                                    <p className="whitespace-pre-wrap text-sm text-muted-foreground">
                                        {approval.comments}
                                    </p>
                                </div>
                            ))}
                        </CardContent>
                    </Card>
                )}

                {/* PROPOSED DETAILS */}

                <Card className={CARD_CLASS}>
                    <CardHeader className="p-4 pb-2">
                        <CardTitle className="text-base">
                            Proposed Employee Details
                        </CardTitle>
                        <CardDescription>
                            Fill only the fields you want to change. Empty fields will remain unchanged.
                        </CardDescription>
                    </CardHeader>

                    <CardContent className="grid grid-cols-1 gap-4 p-4 pt-2">
                        {FIELDS.map((field) => (
                            <div key={field.key} className="space-y-2">
                                <Label>
                                    New {field.label}
                                </Label>

                                {field.kind === "category" ? (
                                    <Select
                                        value={proposedData.categoryId}
                                        onValueChange={(value) =>
                                            updateProposedData("categoryId", value)
                                        }
                                        disabled={
                                            !currentEmployee ||
                                            !currentEmployee.branchId ||
                                            categoryOptions.length === 0 ||
                                            detailLoading
                                        }
                                    >
                                        <SelectTrigger className={TRIGGER_CLASS}>
                                            <SelectValue
                                                placeholder={
                                                    !currentEmployee?.branchId
                                                        ? "Employee branch not assigned"
                                                        : categoryOptions.length === 0
                                                            ? "No categories available for this branch"
                                                            : "Select proposed category"
                                                }
                                            />
                                        </SelectTrigger>

                                        <SelectContent
                                            position="popper"
                                            className={CONTENT_CLASS}
                                        >
                                            {categoryOptions.map((category) => (
                                                <SelectItem
                                                    key={category.id}
                                                    value={category.id}
                                                >
                                                    {category.name}
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                ) : (
                                    <Input
                                        type={field.kind === "money" ? "number" : "text"}
                                        min={field.kind === "money" ? "0" : undefined}
                                        step={field.kind === "money" ? "0.01" : undefined}
                                        placeholder={`Enter new ${field.label.toLowerCase()}`}
                                        value={proposedData[field.key]}
                                        disabled={!currentEmployee || detailLoading}
                                        onChange={(event) =>
                                            updateProposedData(
                                                field.key,
                                                event.target.value,
                                            )
                                        }
                                    />
                                )}
                            </div>
                        ))}
                    </CardContent>
                </Card>

                {/* CURRENT VS PROPOSED */}

                {currentEmployee && (
                    <Card className={CARD_CLASS}>
                        <CardHeader className="p-4 pb-2">
                            <CardTitle className="text-base">
                                Current vs Proposed
                            </CardTitle>
                            <CardDescription>
                                Review employee details before submitting.
                            </CardDescription>
                        </CardHeader>

                        <CardContent className="min-w-0 p-4 pt-2">
                            <div className="w-full overflow-x-auto rounded-lg border">
                                <table className="w-full min-w-[420px] text-sm">
                                    <thead className="bg-muted/50 text-left text-xs text-muted-foreground">
                                        <tr>
                                            <th className="px-3 py-2 font-medium">Field</th>
                                            <th className="px-3 py-2 font-medium">Current</th>
                                            <th className="px-3 py-2 font-medium">Proposed</th>
                                        </tr>
                                    </thead>

                                    <tbody>
                                        {FIELDS.map((field) => {
                                            const changed = field.key in changes;

                                            return (
                                                <tr
                                                    key={field.key}
                                                    className={
                                                        changed
                                                            ? "border-t bg-amber-50 dark:bg-amber-950/30"
                                                            : "border-t"
                                                    }
                                                >
                                                    <td className="px-3 py-2 text-muted-foreground">
                                                        {field.label}
                                                    </td>

                                                    <td
                                                        className={
                                                            changed
                                                                ? "px-3 py-2 text-muted-foreground line-through"
                                                                : "px-3 py-2"
                                                        }
                                                    >
                                                        {displayValue(
                                                            field.kind,
                                                            currentEmployee[field.key],
                                                        )}
                                                    </td>

                                                    <td className="px-3 py-2 font-medium">
                                                        {changed
                                                            ? displayValue(
                                                                field.kind,
                                                                changes[field.key],
                                                            )
                                                            : (
                                                                <span className="font-normal text-muted-foreground">
                                                                    No change
                                                                </span>
                                                            )}
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>

                            {hikePercent !== null && (
                                <p className="mt-3 text-sm">
                                    Salary change:{" "}
                                    <span className="font-semibold">
                                        {hikePercent >= 0 ? "+" : ""}
                                        {hikePercent}%
                                    </span>
                                </p>
                            )}
                        </CardContent>
                    </Card>
                )}

                {/* REASON AND REMARKS */}

                <Card className={CARD_CLASS}>
                    <CardHeader className="p-4 pb-2">
                        <CardTitle className="text-base">
                            Reason and Remarks
                        </CardTitle>
                    </CardHeader>

                    <CardContent className="grid grid-cols-1 gap-4 p-4 pt-2">
                        <div className="space-y-2">
                            <Label>Reason *</Label>
                            <Textarea
                                placeholder="Example: Promotion due to excellent performance"
                                value={reason}
                                onChange={(event) => setReason(event.target.value)}
                                rows={3}
                                className="resize-y"
                            />
                        </div>

                        <div className="space-y-2">
                            <Label>Remarks</Label>
                            <Textarea
                                placeholder="Additional remarks (optional)"
                                value={remarks}
                                onChange={(event) => setRemarks(event.target.value)}
                                rows={2}
                                className="resize-y"
                            />
                        </div>
                    </CardContent>
                </Card>

                {/* ACTIONS */}

                <div className="flex w-full flex-wrap justify-end gap-2 pb-2">
                    <Button
                        type="button"
                        variant="add"
                        onClick={goBack}
                        className="cursor-pointer"
                    >
                        Cancel
                    </Button>

                    <Button
                        type="submit"
                        variant="add"
                        className="cursor-pointer"
                        disabled={
                            submitting ||
                            loading ||
                            detailLoading ||
                            !currentEmployee
                        }
                    >
                        <Save className="mr-2 h-4 w-4" />

                        {submitting
                            ? "Submitting..."
                            : isEditMode
                                ? "Resubmit Upgrade Request"
                                : "Submit Upgrade Request"}
                    </Button>
                </div>
            </form>
        </div>
    );
};

export default InitiateUpgrade;
