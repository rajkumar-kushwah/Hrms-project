import {
    useEffect,
    useMemo,
    useState,
    type ElementType,
    type ReactNode,
} from "react";

import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";

import {
    ArrowLeft,
    ArrowRight,
    BriefcaseBusiness,
    CalendarDays,
    CheckCircle2,
    Lock,
    MessageSquare,
    Save,
    Sparkles,
    UserRound,
} from "lucide-react";

import {
    initiateUpgradeSchema,
    type InitiateUpgradeFormValues,
} from "@/validation/employeeUpgrade.validation";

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
    basicSalary?: number | null;
    dearnessAllowance?: number | null;
    categoryId?: string | null;
    branchId?: string | null;
    employmentStatus?: string | null;
}

interface Option {
    id: string;
    name: string;
    branchId?: string;
}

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

type FieldKey =
    | "designation"
    | "grossSalary"
    | "basicSalary"
    | "dearnessAllowance"
    | "categoryId";

type TextFieldKey = "designation";

type MoneyFieldKey =
    | "grossSalary"
    | "basicSalary"
    | "dearnessAllowance";

type InputFieldKey = TextFieldKey | MoneyFieldKey;

type FieldConfig =
    | {
          key: TextFieldKey;
          label: string;
          kind: "text";
          placeholder: string;
      }
    | {
          key: MoneyFieldKey;
          label: string;
          kind: "money";
          placeholder: string;
      }
    | {
          key: "categoryId";
          label: string;
          kind: "category";
          placeholder: string;
      };

type FieldKind = "text" | "money" | "category";

type Changes = Partial<Record<FieldKey, string | number>>;

// CONSTANTS

const MODULE_NAME = "upgrade_dashboard";

const INITIAL_VALUES: InitiateUpgradeFormValues = {
    selectedEmployeeId: "",
    upgradeType: "",
    effectiveDate: "",

    proposedData: {
        designation: "",
        grossSalary: "",
        basicSalary: "",
        dearnessAllowance: "",
        categoryId: "",
    },

    reason: "",
    remarks: "",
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
        placeholder: "Enter new designation",
    },
    {
        key: "grossSalary",
        label: "Gross Salary",
        kind: "money",
        placeholder: "Enter new gross salary",
    },
    {
        key: "basicSalary",
        label: "Basic Salary",
        kind: "money",
        placeholder: "Enter new basic salary",
    },
    {
        key: "dearnessAllowance",
        label: "Dearness Allowance (DA)",
        kind: "money",
        placeholder: "Enter new dearness allowance",
    },
    {
        key: "categoryId",
        label: "Category",
        kind: "category",
        placeholder: "Select proposed category",
    },
];

const CARD_CLASS =
    "min-w-0 gap-0 overflow-hidden rounded-xl border border-slate-200 bg-white py-0 shadow-sm dark:border-slate-800 dark:bg-card";

const FIELD_CLASS = "space-y-2";

const INPUT_CLASS =
    "h-10 rounded-lg border-slate-200 bg-white shadow-none focus-visible:ring-2 dark:border-slate-700 dark:bg-background";

const SECTION_HEADER_CLASS = "space-y-1 p-5 pb-3";

const SECTION_CONTENT_CLASS = "space-y-4 p-5 pt-2";

// HELPERS

const getResponseData = <T,>(response: unknown): T[] => {
    const body = (response as { data?: unknown })?.data;

    if (Array.isArray(body)) return body as T[];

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

    if (!body || typeof body !== "object") return null;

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
    if (!error || typeof error !== "object") return undefined;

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
    const branch = item.branch as
        | { id?: string | number }
        | null
        | undefined;

    return {
        id: String(item.id ?? ""),

        name: String(
            item.name ??
                item.fullName ??
                item.employeeName ??
                "",
        ),

        employeeCode:
            item.employeeCode == null
                ? null
                : String(item.employeeCode),

        designation:
            item.designation == null
                ? null
                : String(item.designation),

        grossSalary:
            item.grossSalary == null
                ? null
                : Number(item.grossSalary),

        basicSalary:
            item.basicSalary == null
                ? null
                : Number(item.basicSalary),

        dearnessAllowance:
            item.dearnessAllowance == null
                ? null
                : Number(item.dearnessAllowance),

        categoryId:
            item.categoryId == null
                ? null
                : String(item.categoryId),

        branchId:
            item.branchId != null
                ? String(item.branchId)
                : branch?.id != null
                  ? String(branch.id)
                  : null,

        employmentStatus:
            item.employmentStatus == null
                ? null
                : String(item.employmentStatus),
    };
};

const toOptions = (
    rows: Record<string, unknown>[],
): Option[] =>
    rows
        .map((item) => {
            const branch = item.branch as
                | { id?: string | number }
                | null
                | undefined;

            return {
                id: String(item.id ?? ""),

                name: String(
                    item.name ??
                        item.categoryName ??
                        item.displayName ??
                        item.title ??
                        "",
                ),

                branchId:
                    item.branchId != null
                        ? String(item.branchId)
                        : branch?.id != null
                          ? String(branch.id)
                          : undefined,
            };
        })
        .filter((item) => item.id && item.name);

const nameOf = (
    options: Option[],
    id?: string | null,
): string => {
    if (!id) return "—";

    return options.find((item) => item.id === id)?.name ?? "—";
};

const formatCurrency = (value: number): string =>
    new Intl.NumberFormat("en-IN", {
        style: "currency",
        currency: "INR",
        maximumFractionDigits: 2,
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

const toFormValue = (value: unknown): string =>
    value == null ? "" : String(value);

// REUSABLE COMPONENTS

interface SectionProps {
    icon: ElementType;
    title: string;
    description?: string;
    children: ReactNode;
}

const FormSection = ({
    icon: Icon,
    title,
    description,
    children,
}: SectionProps) => (
    <Card className={CARD_CLASS}>
        <CardHeader className={SECTION_HEADER_CLASS}>
            <div className="flex items-start gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                    <Icon className="h-4 w-4" />
                </div>

                <div className="min-w-0">
                    <CardTitle className="text-sm font-semibold">
                        {title}
                    </CardTitle>

                    {description && (
                        <CardDescription className="mt-1 text-xs leading-5">
                            {description}
                        </CardDescription>
                    )}
                </div>
            </div>
        </CardHeader>

        <CardContent className={SECTION_CONTENT_CLASS}>
            {children}
        </CardContent>
    </Card>
);

interface FieldErrorProps {
    message?: string;
}

const FieldError = ({ message }: FieldErrorProps) =>
    message ? (
        <p className="text-xs font-medium text-destructive">
            {message}
        </p>
    ) : null;

// MAIN COMPONENT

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

    // FORM

    const form = useForm<InitiateUpgradeFormValues>({
        resolver: zodResolver(initiateUpgradeSchema),
        defaultValues: INITIAL_VALUES,
        mode: "onChange",
        reValidateMode: "onChange",
    });

    const {
        register,
        control,
        setValue,
        reset,
        handleSubmit,
        formState: { errors },
    } = form;

    const selectedEmployeeId = useWatch({
        control,
        name: "selectedEmployeeId",
    });

    const upgradeType = useWatch({
        control,
        name: "upgradeType",
    });

    const proposedData = useWatch({
        control,
        name: "proposedData",
    });

    // STATE

    const [employees, setEmployees] = useState<Employee[]>([]);
    const [categories, setCategories] = useState<Option[]>([]);
    const [selectedEmployee, setSelectedEmployee] =
        useState<Employee | null>(null);

    const [upgradeRequest, setUpgradeRequest] =
        useState<UpgradeRequest | null>(null);

    const [loading, setLoading] = useState(false);
    const [detailLoading, setDetailLoading] = useState(false);
    const [submitting, setSubmitting] = useState(false);

    // LOAD EMPLOYEES AND CATEGORIES

    useEffect(() => {
        if (isAccessDenied || !companyId) return;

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

                    setEmployees(
                        getResponseData<Record<string, unknown>>(
                            employeeResponse,
                        )
                            .map(toEmployee)
                            .filter(
                                (employee) =>
                                    employee.id && employee.name,
                            ),
                    );
                }
            } catch (error) {
                if (!active) return;

                toast.error(
                    getErrorMessage(error) ||
                        "Unable to load employee data",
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
            isAccessDenied ||
            !isEditMode ||
            !upgradeId ||
            !companyId
        ) {
            return;
        }

        let active = true;

        const loadRequest = async () => {
            setDetailLoading(true);

            try {
                const response = await getUpgradeRequestById(upgradeId);

                if (!active) return;

                const request =
                    getResponseRecord<UpgradeRequest>(response);

                if (!request) {
                    throw new Error("Upgrade request not found");
                }

                if (request.status !== "SENT_BACK") {
                    toast.error(
                        "Only sent-back requests can be edited",
                    );
                    navigate("/employee-upgrade/dashboard");
                    return;
                }

                if (
                    request.requestedById !== String(user?.id ?? "")
                ) {
                    toast.error(
                        "You are not allowed to edit this request",
                    );
                    navigate("/employee-upgrade/dashboard");
                    return;
                }

                if (request.companyId !== companyId) {
                    toast.error(
                        "This request belongs to another company",
                    );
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

                    designation:
                        employeeData.designation ??
                        currentData.designation,

                    grossSalary:
                        employeeData.grossSalary ??
                        currentData.grossSalary,

                    basicSalary:
                        employeeData.basicSalary ??
                        currentData.basicSalary,

                    dearnessAllowance:
                        employeeData.dearnessAllowance ??
                        currentData.dearnessAllowance,

                    categoryId:
                        employeeData.categoryId ??
                        currentData.categoryId,
                });

                setSelectedEmployee(employee);

                reset({
                    selectedEmployeeId: request.employeeId,
                    upgradeType: request.upgradeType,
                    effectiveDate: toDateInput(
                        request.effectiveDate,
                    ),

                    proposedData: {
                        designation: toFormValue(
                            request.proposedData?.designation,
                        ),

                        grossSalary: toFormValue(
                            request.proposedData?.grossSalary,
                        ),

                        basicSalary: toFormValue(
                            request.proposedData?.basicSalary,
                        ),

                        dearnessAllowance: toFormValue(
                            request.proposedData?.dearnessAllowance,
                        ),

                        categoryId: toFormValue(
                            request.proposedData?.categoryId,
                        ),
                    },

                    reason: request.reason ?? "",
                    remarks: request.remarks ?? "",
                });
            } catch (error) {
                if (!active) return;

                toast.error(
                    getErrorMessage(error) ||
                        "Unable to load upgrade request",
                );
            } finally {
                if (active) setDetailLoading(false);
            }
        };

        void loadRequest();

        return () => {
            active = false;
        };
    }, [
        isAccessDenied,
        isEditMode,
        upgradeId,
        companyId,
        user?.id,
        navigate,
        reset,
    ]);

    // CURRENT EMPLOYEE

    const currentEmployee = useMemo(() => {
        if (isEditMode) return selectedEmployee;

        return (
            employees.find(
                (employee) => employee.id === selectedEmployeeId,
            ) ?? null
        );
    }, [
        isEditMode,
        selectedEmployee,
        employees,
        selectedEmployeeId,
    ]);

    // BRANCH-WISE CATEGORY OPTIONS

    const categoryOptions = useMemo(() => {
        const branchId = currentEmployee?.branchId;

        if (!branchId) return [];

        return categories.filter(
            (category) => category.branchId === branchId,
        );
    }, [categories, currentEmployee?.branchId]);

    // EMPLOYEE CHANGE

    const handleEmployeeChange = (employeeId: string) => {
        setValue("selectedEmployeeId", employeeId, {
            shouldDirty: true,
            shouldValidate: true,
        });

        setValue("proposedData", INITIAL_VALUES.proposedData, {
            shouldDirty: true,
            shouldValidate: true,
        });
    };

    // CURRENT VS PROPOSED CHANGES

    const changes = useMemo<Changes>(() => {
        const result: Changes = {};

        if (!currentEmployee || !proposedData) return result;

        FIELDS.forEach(({ key, kind }) => {
            const value = String(proposedData[key] ?? "").trim();

            // Blank field means no change.
            if (!value) return;

            const currentValue = currentEmployee[key];

            if (kind === "money") {
                const salary = Number(value);

                if (
                    Number.isFinite(salary) &&
                    salary >= 0 &&
                    salary !== Number(currentValue ?? 0)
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

    const displayValue = (
        kind: FieldKind,
        value: unknown,
    ): string => {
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

        return (
            Math.round(
                ((Number(changes.grossSalary) - oldSalary) /
                    oldSalary) *
                    1000,
            ) / 10
        );
    }, [currentEmployee?.grossSalary, changes]);

    // APPROVAL COMMENTS

    const approverComments = useMemo(
        () =>
            (upgradeRequest?.approvals ?? []).filter((approval) =>
                Boolean(approval.comments?.trim()),
            ),
        [upgradeRequest],
    );

    // SUBMIT

    const onSubmit = async (
        values: InitiateUpgradeFormValues,
    ) => {
        if (isAccessDenied) {
            toast.error("You do not have permission");
            return;
        }

        if (!companyId) {
            toast.error("Company context is missing");
            return;
        }

        if (!currentEmployee) {
            toast.error("Please select an employee");
            return;
        }

        if (!Object.keys(changes).length) {
            toast.error(
                "Please change at least one employee detail",
            );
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

            ...(changes.basicSalary !== undefined && {
                basicSalary: Number(changes.basicSalary),
            }),

            ...(changes.dearnessAllowance !== undefined && {
                dearnessAllowance: Number(
                    changes.dearnessAllowance,
                ),
            }),
        };

        try {
            setSubmitting(true);

            if (isEditMode && upgradeId) {
                await resubmitUpgradeRequest(upgradeId, {
                    proposedData: updatedProposedData,
                    effectiveDate: values.effectiveDate,
                    reason: values.reason.trim(),
                    remarks: values.remarks.trim() || null,
                });

                toast.success(
                    "Upgrade request resubmitted successfully",
                );
            } else {
                await createUpgradeRequest({
                    employeeId: currentEmployee.id,
                    upgradeType: values.upgradeType,
                    proposedData: updatedProposedData,
                    effectiveDate: values.effectiveDate,
                    reason: values.reason.trim(),
                    remarks: values.remarks.trim() || undefined,
                });

                toast.success(
                    "Upgrade request created successfully",
                );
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
            <div className="mx-auto w-full max-w-3xl p-4 md:p-6">
                <Card className={CARD_CLASS}>
                    <CardContent className="flex flex-col items-center px-6 py-12 text-center">
                        <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 dark:bg-slate-800">
                            <Lock className="h-5 w-5 text-muted-foreground" />
                        </div>

                        <h3 className="text-base font-semibold">
                            Access Denied
                        </h3>

                        <p className="mt-1 max-w-sm text-sm text-muted-foreground">
                            You do not have permission to access this page.
                        </p>

                        <Button
                            type="button"
                            variant="outline"
                            className="mt-5"
                            onClick={goBack}
                        >
                            <ArrowLeft className="mr-2 h-4 w-4" />
                            Go Back
                        </Button>
                    </CardContent>
                </Card>
            </div>
        );
    }

    // UI

    return (
        <div className="mx-auto flex w-full min-w-0 max-w-5xl flex-col gap-5 pb-4">
            {/* HEADER */}

            <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                    <Button
                        type="button"
                        variant="outline"
                        size="icon"
                        className="h-9 w-9 shrink-0 rounded-lg"
                        onClick={goBack}
                        aria-label="Back"
                    >
                        <ArrowLeft className="h-4 w-4" />
                    </Button>

                    <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                            <h2 className="text-lg font-semibold tracking-tight">
                                {isEditMode
                                    ? "Edit upgrade request"
                                    : "Initiate upgrade"}
                            </h2>

                            <span className="rounded-full bg-blue-50 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-blue-700 dark:bg-blue-950/40 dark:text-blue-300">
                                {isEditMode
                                    ? "Resubmission"
                                    : "New request"}
                            </span>
                        </div>

                        <p className="mt-0.5 text-xs text-muted-foreground">
                            {isEditMode
                                ? "Update the requested details and resubmit for approval."
                                : "Create an employee promotion, increment or category transfer request."}
                        </p>
                    </div>
                </div>
            </div>

            {/* LOADING */}

            {(loading || detailLoading) && (
                <div className="flex items-center gap-2 rounded-lg border bg-muted/30 px-4 py-3 text-sm text-muted-foreground">
                    <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
                    Loading request details...
                </div>
            )}

            <form
                onSubmit={handleSubmit(onSubmit)}
                className="flex min-w-0 flex-col gap-4"
                noValidate
            >
                {/* EMPLOYEE */}

                <FormSection
                    icon={UserRound}
                    title="Employee details"
                    description="Select the employee for whom this upgrade request is being created."
                >
                    <div className={FIELD_CLASS}>
                        <Label htmlFor="employee">
                            Employee{" "}
                            <span className="text-destructive">*</span>
                        </Label>

                        {isEditMode ? (
                            <div className="flex min-h-10 items-center justify-between gap-3 rounded-lg border bg-slate-50 px-3 dark:bg-muted/30">
                                <div className="flex min-w-0 items-center gap-2">
                                    <Lock className="h-4 w-4 shrink-0 text-muted-foreground" />

                                    <div className="min-w-0">
                                        <p className="truncate text-sm font-medium">
                                            {currentEmployee?.name ??
                                                "Loading employee..."}
                                        </p>

                                        {currentEmployee?.employeeCode && (
                                            <p className="text-xs text-muted-foreground">
                                                {currentEmployee.employeeCode}
                                            </p>
                                        )}
                                    </div>
                                </div>

                                <span className="shrink-0 text-xs text-muted-foreground">
                                    Locked
                                </span>
                            </div>
                        ) : (
                            <Controller
                                name="selectedEmployeeId"
                                control={control}
                                render={({ field }) => (
                                    <Select
                                        value={field.value}
                                        onValueChange={(value) => {
                                            field.onChange(value);
                                            handleEmployeeChange(value);
                                        }}
                                        disabled={!companyId || loading}
                                    >
                                        <SelectTrigger
                                            id="employee"
                                            className={INPUT_CLASS}
                                        >
                                            <SelectValue placeholder="Choose an employee" />
                                        </SelectTrigger>

                                        <SelectContent
                                            position="popper"
                                            className="max-h-72"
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
                            />
                        )}

                        <FieldError
                            message={errors.selectedEmployeeId?.message}
                        />
                    </div>

                    {currentEmployee && (
                        <div className="grid grid-cols-1 gap-3 rounded-lg border bg-slate-50/70 p-3 dark:bg-muted/20 sm:grid-cols-2 lg:grid-cols-3">
                            {[
                                {
                                    label: "Employee ID",
                                    value:
                                        currentEmployee.employeeCode || "—",
                                },
                                {
                                    label: "Current designation",
                                    value:
                                        currentEmployee.designation || "—",
                                },
                                {
                                    label: "Current gross salary",
                                    value:
                                        currentEmployee.grossSalary != null
                                            ? formatCurrency(
                                                  Number(
                                                      currentEmployee.grossSalary,
                                                  ),
                                              )
                                            : "—",
                                },
                                {
                                    label: "Current basic salary",
                                    value:
                                        currentEmployee.basicSalary != null
                                            ? formatCurrency(
                                                  Number(
                                                      currentEmployee.basicSalary,
                                                  ),
                                              )
                                            : "—",
                                },
                                {
                                    label: "Current DA",
                                    value:
                                        currentEmployee.dearnessAllowance !=
                                        null
                                            ? formatCurrency(
                                                  Number(
                                                      currentEmployee.dearnessAllowance,
                                                  ),
                                              )
                                            : "—",
                                },
                            ].map((item) => (
                                <div
                                    key={item.label}
                                    className="min-w-0"
                                >
                                    <p className="text-[11px] font-medium text-muted-foreground">
                                        {item.label}
                                    </p>

                                    <p className="mt-1 truncate text-sm font-medium">
                                        {item.value}
                                    </p>
                                </div>
                            ))}
                        </div>
                    )}
                </FormSection>

                {/* UPGRADE INFORMATION */}

                <FormSection
                    icon={BriefcaseBusiness}
                    title="Upgrade information"
                    description="Specify the type and effective date of the employee change."
                >
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                        <div className={FIELD_CLASS}>
                            <Label>
                                Upgrade type{" "}
                                <span className="text-destructive">*</span>
                            </Label>

                            {isEditMode ? (
                                <div className="flex h-10 items-center gap-2 rounded-lg border bg-slate-50 px-3 text-sm dark:bg-muted/30">
                                    <Lock className="h-4 w-4 text-muted-foreground" />

                                    {UPGRADE_TYPES.find(
                                        (item) =>
                                            item.value === upgradeType,
                                    )?.label ?? upgradeType}
                                </div>
                            ) : (
                                <Controller
                                    name="upgradeType"
                                    control={control}
                                    render={({ field }) => (
                                        <Select
                                            value={field.value}
                                            onValueChange={field.onChange}
                                        >
                                            <SelectTrigger
                                                className={INPUT_CLASS}
                                            >
                                                <SelectValue placeholder="Choose upgrade type" />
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
                                />
                            )}

                            <FieldError
                                message={
                                    !isEditMode
                                        ? errors.upgradeType?.message
                                        : undefined
                                }
                            />
                        </div>

                        <div className={FIELD_CLASS}>
                            <Label htmlFor="effectiveDate">
                                Effective date{" "}
                                <span className="text-destructive">*</span>
                            </Label>

                            <div className="relative">
                                <CalendarDays className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />

                                <Input
                                    id="effectiveDate"
                                    type="date"
                                    className={`${INPUT_CLASS} pl-9`}
                                    {...register("effectiveDate")}
                                />
                            </div>

                            <FieldError
                                message={errors.effectiveDate?.message}
                            />
                        </div>
                    </div>
                </FormSection>

                {/* APPROVAL FEEDBACK */}

                {isEditMode && approverComments.length > 0 && (
                    <FormSection
                        icon={MessageSquare}
                        title="Approval feedback"
                        description="Review the feedback before resubmitting this request."
                    >
                        <div className="space-y-3">
                            {approverComments.map((approval) => (
                                <div
                                    key={approval.id}
                                    className="rounded-lg border border-amber-200 bg-amber-50/60 p-3 dark:border-amber-900 dark:bg-amber-950/20"
                                >
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                        <p className="text-sm font-semibold">
                                            {approval.approver?.name ??
                                                "Approver"}
                                        </p>

                                        <span className="rounded-full bg-white px-2 py-1 text-[10px] font-semibold text-amber-800 dark:bg-amber-950 dark:text-amber-200">
                                            {approval.status.replaceAll(
                                                "_",
                                                " ",
                                            )}
                                        </span>
                                    </div>

                                    <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-muted-foreground">
                                        {approval.comments}
                                    </p>
                                </div>
                            ))}
                        </div>
                    </FormSection>
                )}

                {/* PROPOSED DETAILS */}

                <FormSection
                    icon={Sparkles}
                    title="Proposed employee details"
                    description="Enter only the details you want to change. Leave other fields empty."
                >
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                        {FIELDS.map((field) => (
                            <div
                                key={field.key}
                                className={`${FIELD_CLASS} ${
                                    field.kind === "text"
                                        ? "md:col-span-2"
                                        : ""
                                }`}
                            >
                                <Label htmlFor={field.key}>
                                    New {field.label}
                                </Label>

                                {field.kind === "category" ? (
                                    <Controller
                                        name="proposedData.categoryId"
                                        control={control}
                                        render={({ field: categoryField }) => (
                                            <Select
                                                value={categoryField.value}
                                                onValueChange={
                                                    categoryField.onChange
                                                }
                                                disabled={
                                                    !currentEmployee?.branchId ||
                                                    categoryOptions.length ===
                                                        0 ||
                                                    detailLoading
                                                }
                                            >
                                                <SelectTrigger
                                                    id={field.key}
                                                    className={INPUT_CLASS}
                                                >
                                                    <SelectValue
                                                        placeholder={
                                                            !currentEmployee?.branchId
                                                                ? "Employee branch not assigned"
                                                                : categoryOptions.length ===
                                                                    0
                                                                  ? "No categories available for this branch"
                                                                  : field.placeholder
                                                        }
                                                    />
                                                </SelectTrigger>

                                                <SelectContent
                                                    position="popper"
                                                    className="max-h-72"
                                                >
                                                    {categoryOptions.map(
                                                        (category) => (
                                                            <SelectItem
                                                                key={category.id}
                                                                value={
                                                                    category.id
                                                                }
                                                            >
                                                                {category.name}
                                                            </SelectItem>
                                                        ),
                                                    )}
                                                </SelectContent>
                                            </Select>
                                        )}
                                    />
                                ) : (
                                    <Input
                                        id={field.key}
                                        type={
                                            field.kind === "money"
                                                ? "number"
                                                : "text"
                                        }
                                        min={
                                            field.kind === "money"
                                                ? "0"
                                                : undefined
                                        }
                                        step={
                                            field.kind === "money"
                                                ? "0.01"
                                                : undefined
                                        }
                                        placeholder={field.placeholder}
                                        className={INPUT_CLASS}
                                        disabled={
                                            !currentEmployee || detailLoading
                                        }
                                        {...register(
                                            `proposedData.${field.key as InputFieldKey}`,
                                        )}
                                    />
                                )}

                                {field.kind === "text" && (
                                    <FieldError
                                        message={
                                            errors.proposedData?.designation
                                                ?.message
                                        }
                                    />
                                )}

                                {field.kind === "money" && (
                                    <FieldError
                                        message={
                                            errors.proposedData?.[
                                                field.key
                                            ]?.message
                                        }
                                    />
                                )}

                                {field.kind === "category" && (
                                    <FieldError
                                        message={
                                            errors.proposedData?.categoryId
                                                ?.message
                                        }
                                    />
                                )}
                            </div>
                        ))}
                    </div>

                    <p className="rounded-lg bg-blue-50 px-3 py-2.5 text-xs leading-5 text-blue-700 dark:bg-blue-950/30 dark:text-blue-300">
                        Only changed fields will be included in the upgrade
                        request. Existing employee details will remain
                        unchanged for blank fields.
                    </p>
                </FormSection>

                {/* CURRENT VS PROPOSED */}

                {currentEmployee && (
                    <FormSection
                        icon={CheckCircle2}
                        title="Review changes"
                        description="Compare current employee details with the proposed updates."
                    >
                        <div className="overflow-hidden rounded-lg border">
                            <div className="grid grid-cols-[1fr_1fr_1fr] bg-slate-50 text-xs font-semibold text-muted-foreground dark:bg-muted/30">
                                <div className="px-3 py-3">
                                    Field
                                </div>

                                <div className="px-3 py-3">
                                    Current
                                </div>

                                <div className="px-3 py-3">
                                    Proposed
                                </div>
                            </div>

                            {FIELDS.map((field) => {
                                const changed = field.key in changes;

                                return (
                                    <div
                                        key={field.key}
                                        className={`grid grid-cols-[1fr_1fr_1fr] border-t text-sm ${
                                            changed
                                                ? "bg-blue-50/60 dark:bg-blue-950/20"
                                                : "bg-white dark:bg-background"
                                        }`}
                                    >
                                        <div className="flex items-center px-3 py-3 font-medium">
                                            {field.label}
                                        </div>

                                        <div
                                            className={`flex min-w-0 items-center break-words px-3 py-3 ${
                                                changed
                                                    ? "text-muted-foreground line-through"
                                                    : ""
                                            }`}
                                        >
                                            {displayValue(
                                                field.kind,
                                                currentEmployee[field.key],
                                            )}
                                        </div>

                                        <div className="flex min-w-0 items-center break-words px-3 py-3">
                                            {changed ? (
                                                <span className="font-semibold text-blue-700 dark:text-blue-300">
                                                    {displayValue(
                                                        field.kind,
                                                        changes[field.key],
                                                    )}
                                                </span>
                                            ) : (
                                                <span className="text-xs text-muted-foreground">
                                                    No change
                                                </span>
                                            )}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-3">
                            <div>
                                <p className="text-xs text-muted-foreground">
                                    Total fields being updated
                                </p>

                                <p className="text-lg font-semibold">
                                    {Object.keys(changes).length}
                                </p>
                            </div>

                            {hikePercent !== null && (
                                <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 dark:border-emerald-900 dark:bg-emerald-950/20">
                                    <p className="text-[11px] text-emerald-700 dark:text-emerald-300">
                                        Gross salary change
                                    </p>

                                    <p className="text-sm font-semibold text-emerald-700 dark:text-emerald-300">
                                        {hikePercent >= 0 ? "+" : ""}
                                        {hikePercent}%
                                    </p>
                                </div>
                            )}
                        </div>
                    </FormSection>
                )}

                {/* REASON AND REMARKS */}

                <FormSection
                    icon={MessageSquare}
                    title="Reason and remarks"
                    description="Provide the reason for this employee upgrade request."
                >
                    <div className={FIELD_CLASS}>
                        <Label htmlFor="reason">
                            Reason{" "}
                            <span className="text-destructive">*</span>
                        </Label>

                        <Textarea
                            id="reason"
                            placeholder="Example: Promotion due to excellent performance and contribution."
                            rows={3}
                            className="min-h-24 resize-y rounded-lg border-slate-200 shadow-none focus-visible:ring-2 dark:border-slate-700"
                            {...register("reason")}
                        />

                        <FieldError message={errors.reason?.message} />
                    </div>

                    <div className={FIELD_CLASS}>
                        <Label htmlFor="remarks">
                            Remarks
                        </Label>

                        <Textarea
                            id="remarks"
                            placeholder="Add any additional information (optional)."
                            rows={2}
                            className="min-h-20 resize-y rounded-lg border-slate-200 shadow-none focus-visible:ring-2 dark:border-slate-700"
                            {...register("remarks")}
                        />
                    </div>
                </FormSection>

                {/* ACTION BAR */}

                <div className="sticky bottom-0 z-10 -mx-1 flex flex-wrap items-center justify-between gap-3 border-t bg-background/95 px-3 py-3 backdrop-blur supports-[backdrop-filter]:bg-background/80">
                    <p className="hidden text-xs text-muted-foreground sm:block">
                        <span className="text-destructive">*</span>{" "}
                        Required fields
                    </p>

                    <div className="ml-auto flex flex-wrap justify-end gap-2">
                        <Button
                            type="button"
                            variant="outline"
                            onClick={goBack}
                            disabled={submitting}
                        >
                            Cancel
                        </Button>

                        <Button
                            className="cursor-pointer"
                            variant="add"
                            type="submit"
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
                                  ? "Resubmit request"
                                  : "Submit request"}

                            {!submitting && (
                                <ArrowRight className="ml-2 h-4 w-4" />
                            )}
                        </Button>
                    </div>
                </div>
            </form>
        </div>
    );
};

export default InitiateUpgrade;