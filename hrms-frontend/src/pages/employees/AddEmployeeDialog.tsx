import React from "react";
import { Controller, useForm, useWatch, type Resolver } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogDescription,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";

import type { CreateEmployeePayload, Employee, EmployeeDetail } from "@/types/employee.types";
import type { Branch } from "@/types/branch.types";
import type { Category } from "@/types/category.types";
import type { Role } from "@/types/role.types";

import { createEmployee, updateEmployee } from "@/services/employee.service";
import { getBranches } from "@/services/branch.service";
import { getCategories } from "@/services/category.service";
import { getRoles } from "@/services/role.service";
import { startOnboarding } from "@/services/onboarding.service";

import { useAuthStore } from "@/store/auth.store";

import { employeeSchema, updateEmployeeSchema } from "@/validation/employee.validation";

import {
    isSuperAdminRole,
    canViewModule,
    canCreateInModule,
    canEditInModule,
} from "@/utilis/roleUtils";

import PhoneInput, { isValidPhoneNumber } from "react-phone-number-input";
import "react-phone-number-input/style.css";

import { CheckCircle2, XCircle } from "lucide-react";

// --------------------------------------------------
// Constants
// --------------------------------------------------

const EMPLOYEE_TABS = [
    { value: "basic", label: "Basic" },
    { value: "personal", label: "Personal" },
    { value: "employment", label: "Employment" },
    { value: "bank", label: "Bank & ID" },
];

const GENDER_OPTIONS = ["Male", "Female", "Other"];

const BLOOD_GROUP_OPTIONS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];

const MARITAL_STATUS_OPTIONS = ["Single", "Married"];

const EMPLOYMENT_TYPE_OPTIONS = ["Full Time", "Part Time", "Contract", "Intern"];

const WORK_SHIFT_OPTIONS = ["Morning", "Evening", "Night"];

const FIELD_TAB_MAP: Record<string, string> = {
    name: "basic",
    email: "basic",
    password: "basic",
    roleId: "basic",
    branchId: "basic",
    categoryId: "basic",
    phone: "basic",

    dateOfBirth: "personal",
    gender: "personal",
    bloodGroup: "personal",
    maritalStatus: "personal",
    currentAddress: "personal",
    permanentAddress: "personal",
    emergencyContactName: "personal",
    emergencyContactPhone: "personal",

    designation: "employment",
    joiningDate: "employment",
    employmentType: "employment",
    workShift: "employment",
    reportingManagerId: "employment",
    grossSalary: "employment",
    basicSalary: "employment",
    dearnessAllowance: "employment",

    panNumber: "bank",
    aadharNumber: "bank",
    bankName: "bank",
    bankAccountNumber: "bank",
    bankIFSC: "bank",
    pfNumber: "bank",
    esiNumber: "bank",

};

const INITIAL_FORM: CreateEmployeePayload = {
    name: "",
    email: "",
    password: "",
    roleId: 0,
    branchId: "",
    categoryId: "",
    phone: "",
    dateOfBirth: "",
    gender: "",
    bloodGroup: "",
    maritalStatus: "",
    currentAddress: "",
    permanentAddress: "",
    designation: "",
    grossSalary: undefined,
    basicSalary: undefined,
    dearnessAllowance: undefined,
    joiningDate: "",
    employmentType: "",
    workShift: "",
    pfNumber: "",
    esiNumber: "",
    reportingManagerId: undefined,
    panNumber: "",
    aadharNumber: "",
    bankAccountNumber: "",
    bankIFSC: "",
    bankName: "",
    emergencyContactName: "",
    emergencyContactPhone: "",
};

// --------------------------------------------------
// Types
// --------------------------------------------------

interface Props {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    onSuccess: (employee: Employee) => void;
    editEmployee?: EmployeeDetail | null;
    selectedCompanyId?: string;
}

// --------------------------------------------------
// Component
// --------------------------------------------------

const AddEmployeeDialog = ({
    open,
    onOpenChange,
    onSuccess,
    editEmployee,
    selectedCompanyId,
}: Props) => {
    const { user } = useAuthStore();

    const isSuperAdmin = isSuperAdminRole(user);

    const canViewEmployee = canViewModule(user, "employee");
    const canCreateEmployee = canCreateInModule(user, "employee");
    const canEditEmployee = canEditInModule(user, "employee");
    const canCreateOnboarding = canCreateInModule(user, "onboarding");

    const isEditMode = Boolean(editEmployee);

    const canAccessEmployeeDialog =
        canViewEmployee && (isEditMode ? canEditEmployee : canCreateEmployee);

    const companyId = (editEmployee?.company?.id || selectedCompanyId || "").trim();

    // --------------------------------------------------
    // React Hook Form
    // --------------------------------------------------

    const activeSchema = isEditMode ? updateEmployeeSchema : employeeSchema;

    const {
        control,
        register,
        handleSubmit,
        reset,
        formState: { errors, isSubmitting },
    } = useForm<CreateEmployeePayload>({
        resolver: zodResolver(activeSchema) as Resolver<CreateEmployeePayload>,
        defaultValues: INITIAL_FORM,
        mode: "onChange",
    });

    const phone = useWatch({
        control,
        name: "phone",
    });

    const emergencyContactPhone = useWatch({
        control,
        name: "emergencyContactPhone",
    });

    const isPhoneValid = Boolean(phone && isValidPhoneNumber(phone));

    const isEmergencyPhoneValid = Boolean(
        emergencyContactPhone && isValidPhoneNumber(emergencyContactPhone),
    );

    // --------------------------------------------------
    // Other States
    // --------------------------------------------------

    const [branches, setBranches] = React.useState<Branch[]>([]);
    const [categories, setCategories] = React.useState<Category[]>([]);
    const [roles, setRoles] = React.useState<Role[]>([]);

    const [activeTab, setActiveTab] = React.useState("basic");

    const [onboardingConfirmOpen, setOnboardingConfirmOpen] = React.useState(false);

    const [startOnboardingOpen, setStartOnboardingOpen] = React.useState(false);

    const [createdEmployee, setCreatedEmployee] = React.useState<Employee | null>(null);

    const [targetDate, setTargetDate] = React.useState("");
    const [onboardingNotes, setOnboardingNotes] = React.useState("");

    // --------------------------------------------------
    // Derived Data
    // --------------------------------------------------

    const filteredRoles = React.useMemo(
        () => (isSuperAdmin ? roles : roles.filter((role) => !role.isSystemRole)),
        [roles, isSuperAdmin],
    );

    // --------------------------------------------------
    // Load Dropdown Data
    // --------------------------------------------------

    const loadDropdownData = React.useCallback(async () => {
        if (!canAccessEmployeeDialog) return;

        if (isSuperAdmin && !companyId) {
            setBranches([]);
            setCategories([]);
            setRoles([]);

            toast.error("Please select a company.");
            return;
        }

        try {
            const [branchRes, categoryRes, roleRes] = await Promise.all([
                getBranches(isSuperAdmin ? companyId : undefined),
                getCategories(isSuperAdmin ? companyId : undefined),
                getRoles(isSuperAdmin ? companyId : undefined),
            ]);

            const branchData = branchRes.data.data as Branch[];
            const categoryData = categoryRes.data.data as Category[];
            const roleData = roleRes.data.data as Role[];

            const currentBranchId = editEmployee?.branch?.id;
            const currentCategoryId = editEmployee?.category?.id;

            setBranches(
                branchData.filter((branch) => branch.isActive || branch.id === currentBranchId),
            );

            setCategories(
                categoryData.filter(
                    (category) => category.isActive || category.id === currentCategoryId,
                ),
            );

            setRoles(roleData);
        } catch (error: unknown) {
            console.error("Failed to load employee dropdowns:", error);

            toast.error(error instanceof Error ? error.message : "Failed to load dropdown data");
        }
    }, [canAccessEmployeeDialog, isSuperAdmin, companyId, editEmployee]);

    // --------------------------------------------------
    // Initialize Form
    // --------------------------------------------------

    React.useEffect(() => {
        if (!open || !canAccessEmployeeDialog) return;

        if (editEmployee) {
            reset({
                ...INITIAL_FORM,
                ...editEmployee,
                password: "",
                roleId: Number(editEmployee.role?.id ?? 0),
                branchId: String(editEmployee.branch?.id ?? ""),
                categoryId: String(editEmployee.category?.id ?? ""),
                dateOfBirth: editEmployee.dateOfBirth?.split("T")[0] ?? "",
                joiningDate: editEmployee.joiningDate?.split("T")[0] ?? "",
                designation: editEmployee.designation ?? "",
                grossSalary: editEmployee.grossSalary ?? undefined,
                basicSalary: editEmployee.basicSalary ?? undefined,
                dearnessAllowance: editEmployee.dearnessAllowance ?? undefined,
                employmentType: editEmployee.employmentType ?? "",
                workShift: editEmployee.workShift ?? "",
                reportingManagerId: editEmployee.reportingManager?.id ?? "",
                phone: editEmployee.phone ?? "",
                gender: editEmployee.gender ?? "",
                bloodGroup: editEmployee.bloodGroup ?? "",
                maritalStatus: editEmployee.maritalStatus ?? "",
                currentAddress: editEmployee.currentAddress ?? "",
                permanentAddress: editEmployee.permanentAddress ?? "",
                panNumber: editEmployee.panNumber ?? "",
                aadharNumber: editEmployee.aadharNumber ?? "",
                bankAccountNumber: editEmployee.bankAccountNumber ?? "",
                bankIFSC: editEmployee.bankIFSC ?? "",
                bankName: editEmployee.bankName ?? "",
                pfNumber: editEmployee.pfNumber ?? "",
                esiNumber: editEmployee.esiNumber ?? "",
                emergencyContactName: editEmployee.emergencyContactName ?? "",
                emergencyContactPhone: editEmployee.emergencyContactPhone ?? "",
            });
        } else {
            reset(INITIAL_FORM);
        }

        const timer = window.setTimeout(() => {
            setActiveTab("basic");
            void loadDropdownData();
        }, 0);

        return () => window.clearTimeout(timer);
    }, [open, canAccessEmployeeDialog, editEmployee, reset, loadDropdownData]);

    // --------------------------------------------------
    // Field Error Handler
    // --------------------------------------------------

    const handleInvalidSubmit = (formErrors: typeof errors) => {
        const firstErrorField = Object.keys(formErrors)[0];

        if (firstErrorField) {
            setActiveTab(FIELD_TAB_MAP[firstErrorField] ?? "basic");
        }
    };

    // --------------------------------------------------
    // Submit Employee
    // --------------------------------------------------

    const handleEmployeeSubmit = async (form: CreateEmployeePayload) => {
        if (isEditMode && !canEditEmployee) {
            toast.error("You don't have permission to edit employees.");
            return;
        }

        if (!isEditMode && !canCreateEmployee) {
            toast.error("You don't have permission to create employees.");
            return;
        }

        if (!canViewEmployee) return;

        if (isSuperAdmin && !companyId) {
            toast.error("Please select a company.");
            return;
        }

        if (!form.name || !form.email || !form.roleId) {
            toast.error("Name, Email, and Role are required");
            setActiveTab("basic");
            return;
        }

        try {
            if (isEditMode && editEmployee) {
                const updateData = {
                    name: form.name,
                    email: form.email,
                    phone: form.phone,
                    roleId: form.roleId,
                    branchId: form.branchId,
                    categoryId: form.categoryId,
                    dateOfBirth: form.dateOfBirth,
                    gender: form.gender,
                    bloodGroup: form.bloodGroup,
                    maritalStatus: form.maritalStatus,
                    currentAddress: form.currentAddress,
                    permanentAddress: form.permanentAddress,
                    designation: form.designation,
                    grossSalary: form.grossSalary,
                    basicSalary: form.basicSalary,
                    dearnessAllowance: form.dearnessAllowance,
                    joiningDate: form.joiningDate,
                    employmentType: form.employmentType,
                    workShift: form.workShift,
                    reportingManagerId: form.reportingManagerId || undefined,
                    panNumber: form.panNumber,
                    aadharNumber: form.aadharNumber,
                    bankAccountNumber: form.bankAccountNumber,
                    bankIFSC: form.bankIFSC,
                    bankName: form.bankName,
                    pfNumber: form.pfNumber,
                    esiNumber: form.esiNumber,
                    emergencyContactName: form.emergencyContactName,
                    emergencyContactPhone: form.emergencyContactPhone,
                };

                const response = await updateEmployee(
                    editEmployee.id,
                    updateData,
                    isSuperAdmin ? companyId : undefined,
                );

                toast.success("Employee updated successfully!");

                onSuccess(response.data.data);
                onOpenChange(false);
                reset(INITIAL_FORM);
                setActiveTab("basic");
            } else {
                const response = await createEmployee(form, isSuperAdmin ? companyId : undefined);

                const newEmployee = response.data.data as Employee;

                toast.success("Employee created successfully!");

                setCreatedEmployee(newEmployee);
                onSuccess(newEmployee);

                if (canCreateOnboarding) {
                    setOnboardingConfirmOpen(true);
                } else {
                    onOpenChange(false);
                    reset(INITIAL_FORM);
                    setActiveTab("basic");
                }
            }
        } catch (error: unknown) {
            const responseMessage = (
                error as {
                    response?: {
                        data?: {
                            message?: string;
                        };
                    };
                }
            )?.response?.data?.message;

            toast.error(
                responseMessage ||
                (error instanceof Error ? error.message : "Failed to process employee"),
            );
        }
    };

    // --------------------------------------------------
    // Start Onboarding
    // --------------------------------------------------

    const handleStartOnboarding = async () => {
        if (!canCreateOnboarding) {
            toast.error("You don't have permission to start onboarding.");
            return;
        }

        if (!createdEmployee) {
            toast.error("Employee details not found.");
            return;
        }

        if (isSuperAdmin && !companyId) {
            toast.error("Please select a company first.");
            return;
        }

        try {
            await startOnboarding(createdEmployee.id, isSuperAdmin ? companyId : undefined, {
                targetDate: targetDate || undefined,
                notes: onboardingNotes.trim() || undefined,
            });

            toast.success("Onboarding started successfully!");

            setStartOnboardingOpen(false);
            setCreatedEmployee(null);
            setTargetDate("");
            setOnboardingNotes("");
        } catch (error: unknown) {
            const responseMessage = (
                error as {
                    response?: {
                        data?: {
                            message?: string;
                        };
                    };
                }
            )?.response?.data?.message;

            toast.error(
                responseMessage ||
                (error instanceof Error ? error.message : "Failed to start onboarding"),
            );
        }
    };

    // --------------------------------------------------
    // Permission Check
    // --------------------------------------------------

    if (!canAccessEmployeeDialog) {
        return null;
    }

    // --------------------------------------------------
    // Render
    // --------------------------------------------------

    return (
        <div>
            <Dialog open={open} onOpenChange={onOpenChange}>
                <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
                    <DialogHeader>
                        <DialogTitle>{isEditMode ? "Edit Employee" : "Add Employee"}</DialogTitle>

                        <DialogDescription>Fill employee details across all tabs</DialogDescription>
                    </DialogHeader>

                    <Tabs value={activeTab} onValueChange={setActiveTab}>
                        <TabsList className="grid grid-cols-4 w-full">
                            {EMPLOYEE_TABS.map((tab) => (
                                <TabsTrigger key={tab.value} value={tab.value}>
                                    {tab.label}
                                </TabsTrigger>
                            ))}
                        </TabsList>

                        {/* BASIC TAB */}
                        <TabsContent value="basic" className="flex flex-col gap-3 mt-4">
                            <div>
                                <Label>Name *</Label>
                                <Input autoComplete="off" {...register("name")} />
                                {errors.name && (
                                    <p className="mt-1 text-sm text-red-500">
                                        {errors.name.message}
                                    </p>
                                )}
                            </div>

                            <div className="flex gap-2 space-x-3">
                                <div className="flex-1">
                                    <Label>Email *</Label>
                                    <Input type="email" autoComplete="off" {...register("email")} />
                                    {errors.email && (
                                        <p className="mt-1 text-sm text-red-500">
                                            {errors.email.message}
                                        </p>
                                    )}
                                </div>

                                <div className="flex-1">
                                    {!isEditMode && (
                                        <>
                                            <Label>Password *</Label>
                                            <Input
                                                type="password"
                                                autoComplete="new-password"
                                                {...register("password")}
                                            />
                                            {errors.password && (
                                                <p className="mt-1 text-sm text-red-500">
                                                    {errors.password.message}
                                                </p>
                                            )}
                                        </>
                                    )}
                                </div>
                            </div>

                            <div>
                                <Label>Role *</Label>
                                <Controller
                                    name="roleId"
                                    control={control}
                                    render={({ field }) => (
                                        <Select
                                            value={field.value ? String(field.value) : ""}
                                            onValueChange={(value) => field.onChange(Number(value))}
                                        >
                                            <SelectTrigger>
                                                <SelectValue placeholder="Select Role" />
                                            </SelectTrigger>

                                            <SelectContent position="popper" align="start">
                                                {filteredRoles.map((role) => (
                                                    <SelectItem
                                                        key={role.id}
                                                        value={String(role.id)}
                                                    >
                                                        {role.name}
                                                    </SelectItem>
                                                ))}
                                            </SelectContent>
                                        </Select>
                                    )}
                                />
                                {errors.roleId && (
                                    <p className="mt-1 text-sm text-red-500">
                                        {errors.roleId.message}
                                    </p>
                                )}
                            </div>

                            <div className="flex gap-2">
                                <div className="flex-1">
                                    <Label>Branch</Label>
                                    <Controller
                                        name="branchId"
                                        control={control}
                                        render={({ field }) => (
                                            <Select
                                                value={field.value || ""}
                                                onValueChange={field.onChange}
                                            >
                                                <SelectTrigger>
                                                    <SelectValue placeholder="Select Branch" />
                                                </SelectTrigger>

                                                <SelectContent position="popper" align="start">
                                                    {branches.map((branch) => (
                                                        <SelectItem
                                                            key={branch.id}
                                                            value={branch.id}
                                                        >
                                                            {branch.name}
                                                        </SelectItem>
                                                    ))}
                                                </SelectContent>
                                            </Select>
                                        )}
                                    />
                                    {errors.branchId && (
                                        <p className="mt-1 text-sm text-red-500">
                                            {errors.branchId.message}
                                        </p>
                                    )}
                                </div>

                                <div className="flex-1">
                                    <Label>Category</Label>
                                    <Controller
                                        name="categoryId"
                                        control={control}
                                        render={({ field }) => (
                                            <Select
                                                value={field.value || ""}
                                                onValueChange={field.onChange}
                                            >
                                                <SelectTrigger>
                                                    <SelectValue placeholder="Select Category" />
                                                </SelectTrigger>

                                                <SelectContent position="popper" align="start">
                                                    {categories.map((category) => (
                                                        <SelectItem
                                                            key={category.id}
                                                            value={category.id}
                                                        >
                                                            {category.name}
                                                        </SelectItem>
                                                    ))}
                                                </SelectContent>
                                            </Select>
                                        )}
                                    />
                                    {errors.categoryId && (
                                        <p className="mt-1 text-sm text-red-500">
                                            {errors.categoryId.message}
                                        </p>
                                    )}
                                </div>
                            </div>

                            <div>
                                <Label>Phone</Label>
                                <Controller
                                    name="phone"
                                    control={control}
                                    render={({ field }) => (
                                        <PhoneInput
                                            value={field.value || ""}
                                            onChange={(value) => field.onChange(value || "")}
                                            onBlur={field.onBlur}
                                            placeholder="Enter phone number"
                                            defaultCountry="IN"
                                            international
                                            withCountryCallingCode
                                            countrySelectProps={{
                                                className:
                                                    "dark:[color-scheme:dark] dark:bg-background dark:text-foreground",
                                            }}
                                            numberInputProps={{
                                                className:
                                                    "h-9 w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-sm outline-none placeholder:text-muted-foreground",
                                            }}
                                        />
                                    )}
                                />

                                {errors.phone && (
                                    <p className="mt-1 flex items-center gap-2 text-sm text-red-500">
                                        <XCircle className="h-4 w-4" />
                                        {errors.phone.message}
                                    </p>
                                )}

                                {isPhoneValid && (
                                    <p className="mt-1 flex items-center gap-2 text-sm text-green-600">
                                        <CheckCircle2 className="h-4 w-4" />
                                        Valid phone number
                                    </p>
                                )}
                            </div>
                        </TabsContent>

                        {/* PERSONAL TAB */}
                        <TabsContent value="personal" className="flex flex-col gap-3 mt-4">
                            <div className="flex gap-2">
                                <div className="flex-1">
                                    <Label>Date of Birth</Label>
                                    <Input type="date" {...register("dateOfBirth")} />
                                    {errors.dateOfBirth && (
                                        <p className="mt-1 text-sm text-red-500">
                                            {errors.dateOfBirth.message}
                                        </p>
                                    )}
                                </div>

                                <div className="flex-1">
                                    <Label>Gender</Label>
                                    <Controller
                                        name="gender"
                                        control={control}
                                        render={({ field }) => (
                                            <Select
                                                value={field.value || ""}
                                                onValueChange={field.onChange}
                                            >
                                                <SelectTrigger>
                                                    <SelectValue placeholder="Select" />
                                                </SelectTrigger>

                                                <SelectContent position="popper" align="start">
                                                    {GENDER_OPTIONS.map((gender) => (
                                                        <SelectItem key={gender} value={gender}>
                                                            {gender}
                                                        </SelectItem>
                                                    ))}
                                                </SelectContent>
                                            </Select>
                                        )}
                                    />
                                    {errors.gender && (
                                        <p className="mt-1 text-sm text-red-500">
                                            {errors.gender.message}
                                        </p>
                                    )}
                                </div>
                            </div>

                            <div className="flex gap-2">
                                <div className="flex-1">
                                    <Label>Blood Group</Label>
                                    <Controller
                                        name="bloodGroup"
                                        control={control}
                                        render={({ field }) => (
                                            <Select
                                                value={field.value || ""}
                                                onValueChange={field.onChange}
                                            >
                                                <SelectTrigger>
                                                    <SelectValue placeholder="Select Blood Group" />
                                                </SelectTrigger>

                                                <SelectContent position="popper" align="start">
                                                    {BLOOD_GROUP_OPTIONS.map((group) => (
                                                        <SelectItem key={group} value={group}>
                                                            {group}
                                                        </SelectItem>
                                                    ))}
                                                </SelectContent>
                                            </Select>
                                        )}
                                    />
                                    {errors.bloodGroup && (
                                        <p className="mt-1 text-sm text-red-500">
                                            {errors.bloodGroup.message}
                                        </p>
                                    )}
                                </div>

                                <div className="flex-1">
                                    <Label>Marital Status</Label>
                                    <Controller
                                        name="maritalStatus"
                                        control={control}
                                        render={({ field }) => (
                                            <Select
                                                value={field.value || ""}
                                                onValueChange={field.onChange}
                                            >
                                                <SelectTrigger>
                                                    <SelectValue placeholder="Select" />
                                                </SelectTrigger>

                                                <SelectContent position="popper" align="start">
                                                    {MARITAL_STATUS_OPTIONS.map((status) => (
                                                        <SelectItem key={status} value={status}>
                                                            {status}
                                                        </SelectItem>
                                                    ))}
                                                </SelectContent>
                                            </Select>
                                        )}
                                    />
                                    {errors.maritalStatus && (
                                        <p className="mt-1 text-sm text-red-500">
                                            {errors.maritalStatus.message}
                                        </p>
                                    )}
                                </div>
                            </div>

                            <div>
                                <Label>Current Address</Label>
                                <Input {...register("currentAddress")} />
                                {errors.currentAddress && (
                                    <p className="mt-1 text-sm text-red-500">
                                        {errors.currentAddress.message}
                                    </p>
                                )}
                            </div>

                            <div>
                                <Label>Permanent Address</Label>
                                <Input {...register("permanentAddress")} />
                                {errors.permanentAddress && (
                                    <p className="mt-1 text-sm text-red-500">
                                        {errors.permanentAddress.message}
                                    </p>
                                )}
                            </div>

                            <div className="flex gap-2">
                                <div className="flex-1">
                                    <Label>Emergency Contact Name</Label>
                                    <Input {...register("emergencyContactName")} />
                                    {errors.emergencyContactName && (
                                        <p className="mt-1 text-sm text-red-500">
                                            {errors.emergencyContactName.message}
                                        </p>
                                    )}
                                </div>

                                <div className="flex-1">
                                    <Label>Emergency Contact Phone</Label>
                                    <Controller
                                        name="emergencyContactPhone"
                                        control={control}
                                        render={({ field }) => (
                                            <PhoneInput
                                                value={field.value || ""}
                                                onChange={(value) => field.onChange(value || "")}
                                                onBlur={field.onBlur}
                                                placeholder="Enter emergency phone number"
                                                defaultCountry="IN"
                                                international
                                                withCountryCallingCode
                                                numberInputProps={{
                                                    className:
                                                        "h-9 w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-sm outline-none placeholder:text-muted-foreground",
                                                }}
                                            />
                                        )}
                                    />

                                    {errors.emergencyContactPhone && (
                                        <p className="mt-1 flex items-center gap-2 text-sm text-red-500">
                                            <XCircle className="h-4 w-4" />
                                            {errors.emergencyContactPhone.message}
                                        </p>
                                    )}

                                    {isEmergencyPhoneValid && !errors.emergencyContactPhone && (
                                        <p className="mt-1 flex items-center gap-2 text-sm text-green-600">
                                            <CheckCircle2 className="h-4 w-4" />
                                            Valid phone number
                                        </p>
                                    )}
                                </div>
                            </div>
                        </TabsContent>

                        {/* EMPLOYMENT TAB */}
                        <TabsContent value="employment" className="mt-4 space-y-4">
                            {/* Designation & Joining Date */}
                            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                <div className="space-y-1.5">
                                    <Label>Designation</Label>
                                    <Input
                                        placeholder="Enter designation"
                                        {...register("designation")}
                                    />
                                    {errors.designation && (
                                        <p className="text-xs text-destructive">
                                            {errors.designation.message}
                                        </p>
                                    )}
                                </div>

                                <div className="space-y-1.5">
                                    <Label>Joining Date</Label>
                                    <Input type="date" {...register("joiningDate")} />
                                    {errors.joiningDate && (
                                        <p className="text-xs text-destructive">
                                            {errors.joiningDate.message}
                                        </p>
                                    )}
                                </div>
                            </div>

                            
                            {/* Salary Details */}
                            <div className="rounded-lg border p-4 space-y-3">
                                <div>
                                    <h3 className="text-sm font-semibold">Salary Details</h3>
                                    {isEditMode && (
                                        <p className="text-xs text-muted-foreground mt-1">
                                            Salary changes can only be made through Employee Upgrade.
                                        </p>
                                    )}
                                </div>

                                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                    <div className="space-y-1.5">
                                        <Label>Gross Monthly Salary</Label>
                                        <Input
                                            type="number"
                                            min="0"
                                            placeholder="e.g. 25000"
                                            disabled={isEditMode}
                                            {...register("grossSalary", {
                                                setValueAs: (value) =>
                                                    value === "" ? undefined : Number(value),
                                            })}
                                        />
                                        {errors.grossSalary && (
                                            <p className="text-xs text-destructive">
                                                {errors.grossSalary.message}
                                            </p>
                                        )}
                                    </div>

                                    <div className="space-y-1.5">
                                        <Label>Basic Salary</Label>
                                        <Input
                                            type="number"
                                            min="0"
                                            placeholder="e.g. 15000"
                                            disabled={isEditMode}
                                            {...register("basicSalary", {
                                                setValueAs: (value) =>
                                                    value === "" ? undefined : Number(value),
                                            })}
                                        />
                                        {errors.basicSalary && (
                                            <p className="text-xs text-destructive">
                                                {errors.basicSalary.message}
                                            </p>
                                        )}
                                    </div>

                                    <div className="space-y-1.5">
                                        <Label>Dearness Allowance (DA)</Label>
                                        <Input
                                            type="number"
                                            min="0"
                                            placeholder="e.g. 2000"
                                            disabled={isEditMode}
                                            {...register("dearnessAllowance", {
                                                setValueAs: (value) =>
                                                    value === "" ? undefined : Number(value),
                                            })}
                                        />
                                        {errors.dearnessAllowance && (
                                            <p className="text-xs text-destructive">
                                                {errors.dearnessAllowance.message}
                                            </p>
                                        )}
                                    </div>
                                </div>
                            </div>

                            {/* Employment Details */}
                            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                <div className="space-y-1.5">
                                    <Label>Employment Type</Label>
                                    <Controller
                                        name="employmentType"
                                        control={control}
                                        render={({ field }) => (
                                            <Select
                                                value={field.value || ""}
                                                onValueChange={field.onChange}
                                            >
                                                <SelectTrigger className="w-full">
                                                    <SelectValue placeholder="Select employment type" />
                                                </SelectTrigger>

                                                <SelectContent position="popper" align="start">
                                                    {EMPLOYMENT_TYPE_OPTIONS.map((type) => (
                                                        <SelectItem key={type} value={type}>
                                                            {type}
                                                        </SelectItem>
                                                    ))}
                                                </SelectContent>
                                            </Select>
                                        )}
                                    />
                                    {errors.employmentType && (
                                        <p className="text-xs text-destructive">
                                            {errors.employmentType.message}
                                        </p>
                                    )}
                                </div>

                                <div className="space-y-1.5">
                                    <Label>Work Shift</Label>
                                    <Controller
                                        name="workShift"
                                        control={control}
                                        render={({ field }) => (
                                            <Select
                                                value={field.value || ""}
                                                onValueChange={field.onChange}
                                            >
                                                <SelectTrigger className="w-full">
                                                    <SelectValue placeholder="Select work shift" />
                                                </SelectTrigger>

                                                <SelectContent position="popper" align="start">
                                                    {WORK_SHIFT_OPTIONS.map((shift) => (
                                                        <SelectItem key={shift} value={shift}>
                                                            {shift}
                                                        </SelectItem>
                                                    ))}
                                                </SelectContent>
                                            </Select>
                                        )}
                                    />
                                    {errors.workShift && (
                                        <p className="text-xs text-destructive">
                                            {errors.workShift.message}
                                        </p>
                                    )}
                                </div>
                            </div>
                        </TabsContent>


                        {/* BANK & ID TAB */}
                        <TabsContent value="bank" className="flex flex-col gap-3 mt-4">
                            <div className="flex gap-2">
                                <div className="flex-1">
                                    <Label>PAN Number</Label>
                                    <Input {...register("panNumber")} />
                                    {errors.panNumber && (
                                        <p className="mt-1 text-sm text-red-500">
                                            {errors.panNumber.message}
                                        </p>
                                    )}
                                </div>

                                <div className="flex-1">
                                    <Label>Aadhar Number</Label>
                                    <Input {...register("aadharNumber")} />
                                    {errors.aadharNumber && (
                                        <p className="mt-1 text-sm text-red-500">
                                            {errors.aadharNumber.message}
                                        </p>
                                    )}
                                </div>
                            </div>

                            <div>
                                <Label>Bank Name</Label>
                                <Input {...register("bankName")} />
                                {errors.bankName && (
                                    <p className="mt-1 text-sm text-red-500">
                                        {errors.bankName.message}
                                    </p>
                                )}
                            </div>

                            <div className="flex gap-2">
                                <div className="flex-1">
                                    <Label>Bank Account Number</Label>
                                    <Input {...register("bankAccountNumber")} />
                                    {errors.bankAccountNumber && (
                                        <p className="mt-1 text-sm text-red-500">
                                            {errors.bankAccountNumber.message}
                                        </p>
                                    )}
                                </div>

                                <div className="flex-1">
                                    <Label>IFSC Code</Label>
                                    <Input {...register("bankIFSC")} />
                                    {errors.bankIFSC && (
                                        <p className="mt-1 text-sm text-red-500">
                                            {errors.bankIFSC.message}
                                        </p>
                                    )}
                                </div>
                            </div>

                            <div className="flex gap-2">
                                <div className="flex-1">
                                    <Label>PF Number</Label>
                                    <Input {...register("pfNumber")} />
                                    {errors.pfNumber && (
                                        <p className="mt-1 text-sm text-red-500">
                                            {errors.pfNumber.message}
                                        </p>
                                    )}
                                </div>

                                <div className="flex-1">
                                    <Label>ESI Number</Label>
                                    <Input {...register("esiNumber")} />
                                    {errors.esiNumber && (
                                        <p className="mt-1 text-sm text-red-500">
                                            {errors.esiNumber.message}
                                        </p>
                                    )}
                                </div>
                            </div>
                        </TabsContent>
                    </Tabs>

                    <Button
                        variant="add"
                        onClick={handleSubmit(handleEmployeeSubmit, handleInvalidSubmit)}
                        disabled={isSubmitting}
                        className="mt-4"
                    >
                        {isSubmitting
                            ? "Please wait..."
                            : isEditMode
                                ? "Update Employee"
                                : "Add Employee"}
                    </Button>
                </DialogContent>
            </Dialog>

            {/* Onboarding Confirmation */}
            {canCreateOnboarding && (
                <Dialog open={onboardingConfirmOpen} onOpenChange={setOnboardingConfirmOpen}>
                    <DialogContent className="max-w-md">
                        <DialogHeader>
                            <DialogTitle>Start Employee Onboarding</DialogTitle>

                            <DialogDescription>
                                Employee has been created successfully. Do you want to start
                                onboarding now?
                            </DialogDescription>
                        </DialogHeader>

                        <div className="flex justify-end gap-2 pt-4">
                            <Button
                                variant="outline"
                                onClick={() => {
                                    setOnboardingConfirmOpen(false);
                                    setCreatedEmployee(null);
                                }}
                            >
                                No, Later
                            </Button>

                            <Button
                                variant="add"
                                onClick={() => {
                                    setOnboardingConfirmOpen(false);
                                    setStartOnboardingOpen(true);
                                }}
                            >
                                Yes, Start Onboarding
                            </Button>
                        </div>
                    </DialogContent>
                </Dialog>
            )}

            {/* Start Onboarding */}
            {canCreateOnboarding && (
                <Dialog open={startOnboardingOpen} onOpenChange={setStartOnboardingOpen}>
                    <DialogContent className="max-w-md">
                        <DialogHeader>
                            <DialogTitle>Start Onboarding</DialogTitle>

                            <DialogDescription>
                                Set the target date and add notes for this employee's onboarding.
                            </DialogDescription>
                        </DialogHeader>

                        <div className="space-y-4">
                            <div className="space-y-2">
                                <Label>Employee</Label>
                                <Input value={createdEmployee?.name ?? ""} disabled />
                            </div>

                            <div className="space-y-2">
                                <Label>Target Date</Label>
                                <Input
                                    type="date"
                                    value={targetDate}
                                    onChange={(event) => setTargetDate(event.target.value)}
                                />
                            </div>

                            <div className="space-y-2">
                                <Label>Notes</Label>
                                <textarea
                                    className="min-h-24 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                                    placeholder="Enter onboarding notes..."
                                    value={onboardingNotes}
                                    onChange={(event) => setOnboardingNotes(event.target.value)}
                                />
                            </div>
                        </div>

                        <div className="flex justify-end gap-2 pt-4">
                            <Button
                                variant="outline"
                                onClick={() => {
                                    setStartOnboardingOpen(false);
                                    setCreatedEmployee(null);
                                    setTargetDate("");
                                    setOnboardingNotes("");
                                }}
                            >
                                Cancel
                            </Button>

                            <Button variant="add" onClick={handleStartOnboarding}>
                                Start Onboarding
                            </Button>
                        </div>
                    </DialogContent>
                </Dialog>
            )}
        </div>
    );
};

export default AddEmployeeDialog;
