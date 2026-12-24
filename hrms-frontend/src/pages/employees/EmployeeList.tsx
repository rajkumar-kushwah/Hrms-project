import React from "react";
import {
    flexRender,
    getCoreRowModel,
    getPaginationRowModel,
    getSortedRowModel,
    useReactTable,
    type ColumnDef,
    type SortingState,
} from "@tanstack/react-table";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import {
    ArrowUpDown,
    ChevronDown,
    ChevronLeft,
    ChevronRight,
    ChevronUp,
    Eye,
    EyeOff,
    MoreVertical,
    PlusIcon,
} from "lucide-react";
import { toast } from "sonner";
import { useNavigate } from "react-router-dom";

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
    DropdownMenuGroup,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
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

import { useAuthStore } from "@/store/auth.store";
import type { Employee, EmployeeDetail } from "@/types/employee.types";

import {
    deleteEmployee,
    getEmployeeById,
    getEmployees,
    resetEmployeePassword,
    updateEmployeeStatus,
} from "@/services/employee.service";
import { startOnboarding } from "@/services/onboarding.service";

import AddEmployeeDialog from "@/pages/employees/AddEmployeeDialog";
import { CompanySelector } from "@/pages/common/CompanySelector";
import UserAvatar from "../common/UserAvatar";

import {
    formatRole,
    isSuperAdminRole,
    canViewModule,
    canCreateInModule,
    canEditInModule,
    canDeleteInModule,
    getUserName,
} from "@/utilis/roleUtils";

import { passwordSchema } from "@/validation/employee.validation";

const resetPasswordFormSchema = z.object({
    password: passwordSchema,
});

type ResetPasswordForm = z.infer<typeof resetPasswordFormSchema>;

const getErrorMessage = (error: unknown, fallback: string): string => {
    if (
        typeof error === "object" &&
        error !== null &&
        "message" in error &&
        typeof error.message === "string"
    ) {
        return error.message;
    }

    return fallback;
};

const EmployeeList = () => {
    const navigate = useNavigate();
    const { user } = useAuthStore();

    // Role & permissions
    const isSuperAdmin = isSuperAdminRole(user);

    const canViewEmployee = canViewModule(user, "employee");
    const canCreateEmployee = canCreateInModule(user, "employee");
    const canEditEmployee = canEditInModule(user, "employee");
    const canDeleteEmployee = canDeleteInModule(user, "employee");

    const canViewOnboarding = canViewModule(user, "onboarding");
    const canCreateOnboarding = canCreateInModule(user, "onboarding");
    const canEditOnboarding = canEditInModule(user, "onboarding");

    // States
    const [selectedCompanyId, setSelectedCompanyId] = React.useState("");
    const [employees, setEmployees] = React.useState<Employee[]>([]);

    const [open, setOpen] = React.useState(false);
    const [editEmployee, setEditEmployee] = React.useState<EmployeeDetail | null>(null);
    const [editOpen, setEditOpen] = React.useState(false);

    const [selectedEmployee, setSelectedEmployee] = React.useState<Employee | null>(null);
    const [statusDialogOpen, setStatusDialogOpen] = React.useState(false);

    const [showPassword, setShowPassword] = React.useState(false);
    const [resetOpen, setResetOpen] = React.useState(false);
    const [selectedForReset, setSelectedForReset] = React.useState<Employee | null>(null);

    const [startDialogOpen, setStartDialogOpen] = React.useState(false);
    const [selectedOnboardingEmployee, setSelectedOnboardingEmployee] =
        React.useState<Employee | null>(null);
    const [targetDate, setTargetDate] = React.useState("");
    const [notes, setNotes] = React.useState("");

    const [deleteDialogOpen, setDeleteDialogOpen] = React.useState(false);
    const [selectedForDelete, setSelectedForDelete] = React.useState<Employee | null>(null);
    const [isDeleting, setIsDeleting] = React.useState(false);
    const [deleteConfirmed, setDeleteConfirmed] = React.useState(false);

    // Filters
    const [searchQuery, setSearchQuery] = React.useState("");
    const [statusFilter, setStatusFilter] = React.useState("all");
    const [branchFilter, setBranchFilter] = React.useState("all");
    const [roleFilter, setRoleFilter] = React.useState("all");

    // TanStack sorting
    const [sorting, setSorting] = React.useState<SortingState>([]);

    // Password form
    const {
        register,
        handleSubmit,
        reset,
        formState: { errors, isSubmitting },
    } = useForm<ResetPasswordForm>({
        resolver: zodResolver(resetPasswordFormSchema),
        defaultValues: {
            password: "",
        },
    });

    // Load employees
    React.useEffect(() => {
        if (!canViewEmployee || (isSuperAdmin && !selectedCompanyId)) {
            return;
        }

        let isMounted = true;

        const fetchEmployees = async () => {
            try {
                const res = await getEmployees(isSuperAdmin ? selectedCompanyId : undefined);

                if (isMounted) {
                    setEmployees(res.data.data);
                }
            } catch (error: unknown) {
                if (isMounted) {
                    toast.error(getErrorMessage(error, "Failed to load employees"));
                }
            }
        };

        void fetchEmployees();

        return () => {
            isMounted = false;
        };
    }, [canViewEmployee, isSuperAdmin, selectedCompanyId]);

    // Close password dialog
    const handleClosePasswordDialog = () => {
        setResetOpen(false);
        setSelectedForReset(null);
        setShowPassword(false);
        reset();
    };

    // Reset employee password
    const handleResetPassword = async (data: ResetPasswordForm) => {
        if (!canEditEmployee) {
            toast.error("You don't have permission to reset employee password.");
            return;
        }

        if (!selectedForReset) return;

        try {
            await resetEmployeePassword(selectedForReset.id, data.password);

            toast.success("Password reset successfully!");
            handleClosePasswordDialog();
        } catch (error: unknown) {
            toast.error(getErrorMessage(error, "Failed to reset password"));
        }
    };

    // Start onboarding
    const handleStartOnboarding = async () => {
        if (!canCreateOnboarding) {
            toast.error("You don't have permission to start onboarding.");
            return;
        }

        if (!selectedOnboardingEmployee) return;

        if (isSuperAdmin && !selectedCompanyId) {
            toast.error("Please select a company first.");
            return;
        }

        try {
            await startOnboarding(
                selectedOnboardingEmployee.id,
                isSuperAdmin ? selectedCompanyId : undefined,
                {
                    targetDate: targetDate || undefined,
                    notes: notes.trim() || undefined,
                },
            );

            toast.success("Onboarding started successfully");

            setEmployees((prev) =>
                prev.map((employee) =>
                    employee.id === selectedOnboardingEmployee.id
                        ? {
                              ...employee,
                              onboarding: {
                                  status: "IN_PROGRESS",
                                  currentStage: "OFFER",
                                  progressPercent: 0,
                                  targetDate: targetDate || null,
                              },
                          }
                        : employee,
                ),
            );

            setStartDialogOpen(false);
            setSelectedOnboardingEmployee(null);
            setTargetDate("");
            setNotes("");
        } catch (error: unknown) {
            toast.error(getErrorMessage(error, "Failed to start onboarding"));
        }
    };

    // Activate / deactivate employee
    const handleToggleStatus = async () => {
        if (!canEditEmployee) {
            toast.error("You don't have permission to update employee status.");
            return;
        }

        if (!selectedEmployee) return;

        const isActive = !selectedEmployee.isActive;

        try {
            await updateEmployeeStatus(selectedEmployee.id, isActive);

            toast.success(`Employee ${isActive ? "activated" : "deactivated"} successfully!`);

            setEmployees((prev) =>
                prev.map((employee) =>
                    employee.id === selectedEmployee.id ? { ...employee, isActive } : employee,
                ),
            );

            setStatusDialogOpen(false);
            setSelectedEmployee(null);
        } catch (error: unknown) {
            toast.error(getErrorMessage(error, "Failed to update employee status"));
        }
    };

    // Delete employee
    const handleDeleteEmployee = async () => {
        if (!canDeleteEmployee) {
            toast.error("You don't have permission to delete employees.");
            return;
        }

        if (!selectedForDelete || isDeleting || !deleteConfirmed) return;

        setIsDeleting(true);

        try {
            await deleteEmployee(selectedForDelete.id);

            setEmployees((prev) => prev.filter((employee) => employee.id !== selectedForDelete.id));

            toast.success("Employee deleted successfully");

            setDeleteDialogOpen(false);
            setSelectedForDelete(null);
            setDeleteConfirmed(false);
        } catch (error: unknown) {
            toast.error(getErrorMessage(error, "Failed to delete employee"));
        } finally {
            setIsDeleting(false);
            setDeleteConfirmed(false);
        }
    };

    // Edit employee
    const handleEditClick = async (id: string) => {
        if (!canEditEmployee) {
            toast.error("You don't have permission to edit employees.");
            return;
        }

        if (isSuperAdmin && !selectedCompanyId) {
            toast.error("Please select a company first.");
            return;
        }

        try {
            const res = await getEmployeeById(id, isSuperAdmin ? selectedCompanyId : undefined);

            setEditEmployee(res.data.data);
            setEditOpen(true);
        } catch (error: unknown) {
            toast.error(getErrorMessage(error, "Failed to load employee details"));
        }
    };

    // View employee details
    const handleViewDetails = (id: string) => {
        if (!canViewEmployee) {
            toast.error("You don't have permission to view employees.");
            return;
        }

        if (isSuperAdmin && !selectedCompanyId) {
            toast.error("Please select a company first.");
            return;
        }

        const url = isSuperAdmin
            ? `/employee/${id}?companyId=${encodeURIComponent(selectedCompanyId)}`
            : `/employee/${id}`;

        navigate(url);
    };

    // Navigate to onboarding
    const navigateToOnboarding = (employeeId: string) => {
        if (!canViewOnboarding) {
            toast.error("You don't have permission to view onboarding.");
            return;
        }

        if (isSuperAdmin && !selectedCompanyId) {
            toast.error("Please select a company first.");
            return;
        }

        const url = isSuperAdmin
            ? `/onboarding/${employeeId}?companyId=${encodeURIComponent(selectedCompanyId)}`
            : `/onboarding/${employeeId}`;

        navigate(url);
    };

    // Filter employees
    const filteredEmployees = React.useMemo(() => {
        const query = searchQuery.trim().toLowerCase();

        return employees.filter((emp) => {
            const matchSearch =
                !query ||
                emp.name.toLowerCase().includes(query) ||
                (emp.employeeCode ?? "").toLowerCase().includes(query) ||
                emp.email.toLowerCase().includes(query);

            const matchStatus =
                statusFilter === "all" ||
                (statusFilter === "active" ? emp.isActive : !emp.isActive);

            const matchBranch = branchFilter === "all" || emp.branch?.id === branchFilter;

            const matchRole = roleFilter === "all" || emp.role?.id === Number(roleFilter);

            return matchSearch && matchStatus && matchBranch && matchRole;
        });
    }, [employees, searchQuery, statusFilter, branchFilter, roleFilter]);

    // Unique branches
    const branches = React.useMemo(
        () => [
            ...new Map(
                employees
                    .filter((employee) => employee.branch)
                    .map((employee) => [employee.branch!.id, employee.branch!]),
            ).values(),
        ],
        [employees],
    );

    // Unique roles
    const roles = React.useMemo(
        () => [
            ...new Map(
                employees
                    .filter((employee) => employee.role)
                    .map((employee) => [employee.role!.id, employee.role!]),
            ).values(),
        ],
        [employees],
    );

    // TanStack columns
    const columns = React.useMemo<ColumnDef<Employee>[]>(
        () => [
            {
                id: "rowNumber",
                header: "#",
                enableSorting: false,
            },
            {
                accessorFn: (employee) => getUserName(employee),
                id: "name",
                header: "Name",
            },
            {
                accessorFn: (employee) => employee.employeeCode ?? "",
                id: "employeeCode",
                header: "Code",
            },
            {
                accessorKey: "email",
                header: "Email",
            },
            {
                accessorFn: (employee) => employee.designation ?? "",
                id: "designation",
                header: "Designation",
            },
            {
                accessorFn: (employee) => employee.branch?.name ?? "",
                id: "branch",
                header: "Branch",
            },
            {
                accessorFn: (employee) => employee.category?.name ?? "",
                id: "category",
                header: "Category",
            },
            {
                accessorFn: (employee) => formatRole(employee.role),
                id: "role",
                header: "Role",
            },
            ...(isSuperAdmin
                ? [
                      {
                          accessorFn: (employee: Employee) => employee.company?.name ?? "",
                          id: "company",
                          header: "Company",
                      } satisfies ColumnDef<Employee>,
                  ]
                : []),
            {
                accessorFn: (employee) => (employee.isActive ? "Active" : "Inactive"),
                id: "status",
                header: "Status",
            },
            {
                accessorFn: (employee) => employee.onboarding?.status ?? "NOT_STARTED",
                id: "onboarding",
                header: "Onboarding",
            },
            {
                id: "actions",
                header: "Actions",
                enableSorting: false,
            },
        ],
        [isSuperAdmin],
    );

    // TanStack Table instance
    // eslint-disable-next-line react-hooks/incompatible-library
    const table = useReactTable({
        data: filteredEmployees,
        columns,
        state: {
            sorting,
        },
        onSortingChange: setSorting,
        getCoreRowModel: getCoreRowModel(),
        getSortedRowModel: getSortedRowModel(),
        getPaginationRowModel: getPaginationRowModel(),
        getRowId: (employee) => employee.id,
        initialState: {
            pagination: {
                pageIndex: 0,
                pageSize: 10,
            },
        },
        autoResetPageIndex: false,
    });

    // Employee created
    const handleEmployeeCreated = (newEmployee: Employee) => {
        setEmployees((prev) => [newEmployee, ...prev]);
        setOpen(false);
    };

    // Permission guard
    if (!canViewEmployee) return null;

    return (
        <div className="flex flex-col gap-4">
            {/* Header + Filters */}
            <div className="flex flex-col gap-3">
                <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0 flex-1">
                        {isSuperAdmin && (
                            <div className="w-full max-w-60">
                                <CompanySelector
                                    selectedCompanyId={selectedCompanyId}
                                    onCompanyChange={(companyId) => {
                                        setSelectedCompanyId(companyId);
                                        setEmployees([]);
                                        setBranchFilter("all");
                                        setRoleFilter("all");
                                        setStatusFilter("all");
                                        setSearchQuery("");
                                        table.setPageIndex(0);
                                    }}
                                />
                            </div>
                        )}
                    </div>

                    {canCreateEmployee && (
                        <Button
                            size="sm"
                            variant="add"
                            className="h-9 w-auto shrink-0 cursor-pointer px-3"
                            disabled={isSuperAdmin && !selectedCompanyId}
                            onClick={() => setOpen(true)}
                        >
                            <PlusIcon className="mr-2 h-4 w-4" />
                            Add Employee
                        </Button>
                    )}
                </div>

                {/* Search + Filters */}
                <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
                    <Input
                        type="search"
                        name="employee-search"
                        placeholder="Search name, code or email..."
                        value={searchQuery}
                        onChange={(event) => {
                            setSearchQuery(event.target.value);
                            table.setPageIndex(0);
                        }}
                        autoComplete="off"
                        className="h-9 w-full sm:w-60"
                    />

                    <div className="flex flex-wrap gap-2">
                        <Select
                            value={statusFilter}
                            onValueChange={(value) => {
                                setStatusFilter(value);
                                table.setPageIndex(0);
                            }}
                        >
                            <SelectTrigger className="h-9 sm:w-32">
                                <SelectValue placeholder="Status" />
                            </SelectTrigger>
                            <SelectContent position="popper">
                                <SelectItem value="all">All Status</SelectItem>
                                <SelectItem value="active">Active</SelectItem>
                                <SelectItem value="inactive">Inactive</SelectItem>
                            </SelectContent>
                        </Select>

                        <Select
                            value={branchFilter}
                            onValueChange={(value) => {
                                setBranchFilter(value);
                                table.setPageIndex(0);
                            }}
                        >
                            <SelectTrigger className="h-9 sm:w-40">
                                <SelectValue placeholder="All Branches" />
                            </SelectTrigger>
                            <SelectContent position="popper">
                                <SelectItem value="all">All Branches</SelectItem>
                                {branches.map((branch) => (
                                    <SelectItem key={branch.id} value={branch.id}>
                                        {branch.name}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>

                        <Select
                            value={roleFilter}
                            onValueChange={(value) => {
                                setRoleFilter(value);
                                table.setPageIndex(0);
                            }}
                        >
                            <SelectTrigger className="h-9 sm:w-36">
                                <SelectValue placeholder="All Roles" />
                            </SelectTrigger>
                            <SelectContent position="popper">
                                <SelectItem value="all">All Roles</SelectItem>
                                {roles.map((role) => (
                                    <SelectItem key={role.id} value={String(role.id)}>
                                        {formatRole(role)}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>
                </div>
            </div>

            {/* Add Employee */}
            {canCreateEmployee && (
                <AddEmployeeDialog
                    open={open}
                    onOpenChange={setOpen}
                    onSuccess={handleEmployeeCreated}
                    selectedCompanyId={selectedCompanyId}
                />
            )}

            {/* Edit Employee */}
            {canEditEmployee && (
                <AddEmployeeDialog
                    open={editOpen}
                    onOpenChange={setEditOpen}
                    onSuccess={(updated) => {
                        setEmployees((prev) =>
                            prev.map((employee) =>
                                employee.id === updated.id ? updated : employee,
                            ),
                        );

                        setEditOpen(false);
                        setEditEmployee(null);
                    }}
                    editEmployee={editEmployee}
                    selectedCompanyId={selectedCompanyId}
                />
            )}

            {/* Delete Employee Dialog */}
            {canDeleteEmployee && (
                <Dialog
                    open={deleteDialogOpen}
                    onOpenChange={(value) => {
                        if (isDeleting) return;

                        setDeleteDialogOpen(value);

                        if (!value) {
                            setSelectedForDelete(null);
                            setDeleteConfirmed(false);
                        }
                    }}
                >
                    <DialogContent>
                        <DialogHeader>
                            <DialogTitle>Delete Employee</DialogTitle>
                            <DialogDescription>
                                Are you sure you want to permanently delete{" "}
                                <strong>{selectedForDelete?.name}</strong>? This action cannot be
                                undone.
                            </DialogDescription>
                        </DialogHeader>

                        <div className="flex items-start gap-2 py-2">
                            <input
                                id="confirm-delete"
                                type="checkbox"
                                checked={deleteConfirmed}
                                onChange={(event) => setDeleteConfirmed(event.target.checked)}
                                className="mt-1 h-4 w-4 cursor-pointer accent-destructive"
                            />
                            <Label
                                htmlFor="confirm-delete"
                                className="cursor-pointer text-sm leading-5"
                            >
                                I understand that this employee will be permanently deleted.
                            </Label>
                        </div>

                        <DialogFooter>
                            <Button
                                className="cursor-pointer"
                                variant="add"
                                disabled={isDeleting}
                                onClick={() => {
                                    setDeleteDialogOpen(false);
                                    setSelectedForDelete(null);
                                    setDeleteConfirmed(false);
                                }}
                            >
                                Cancel
                            </Button>
                            <Button
                                className="cursor-pointer"
                                variant="destructive"
                                disabled={!deleteConfirmed || isDeleting}
                                onClick={handleDeleteEmployee}
                            >
                                {isDeleting ? "Deleting..." : "Delete Employee"}
                            </Button>
                        </DialogFooter>
                    </DialogContent>
                </Dialog>
            )}

            {/* Activate / Deactivate Dialog */}
            {canEditEmployee && (
                <Dialog open={statusDialogOpen} onOpenChange={setStatusDialogOpen}>
                    <DialogContent>
                        <DialogHeader>
                            <DialogTitle>Update Employee</DialogTitle>
                            <DialogDescription>
                                You are about to{" "}
                                <strong className="font-semibold">
                                    {selectedEmployee?.isActive ? "deactivate" : "activate"}
                                </strong>{" "}
                                <strong>{selectedEmployee?.name}</strong>
                                {selectedEmployee?.isActive
                                    ? " You can activate it again later."
                                    : " You can deactivate it again later."}
                            </DialogDescription>
                        </DialogHeader>

                        <div className="flex justify-end gap-2">
                            <Button variant="outline" onClick={() => setStatusDialogOpen(false)}>
                                Cancel
                            </Button>
                            <Button variant="destructive" onClick={handleToggleStatus}>
                                {selectedEmployee?.isActive ? "Deactivate" : "Activate"}
                            </Button>
                        </div>
                    </DialogContent>
                </Dialog>
            )}

            {/* Start Onboarding Dialog */}
            {canCreateOnboarding && (
                <Dialog open={startDialogOpen} onOpenChange={setStartDialogOpen}>
                    <DialogContent>
                        <DialogHeader>
                            <DialogTitle>Start Onboarding</DialogTitle>
                            <DialogDescription>
                                Set the expected completion date and add onboarding notes.
                            </DialogDescription>
                        </DialogHeader>

                        <div className="space-y-4">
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
                                <Textarea
                                    placeholder="Enter onboarding notes..."
                                    value={notes}
                                    onChange={(event) => setNotes(event.target.value)}
                                />
                            </div>
                        </div>

                        <DialogFooter>
                            <Button variant="outline" onClick={() => setStartDialogOpen(false)}>
                                Cancel
                            </Button>
                            <Button onClick={handleStartOnboarding}>Start Onboarding</Button>
                        </DialogFooter>
                    </DialogContent>
                </Dialog>
            )}

            {/* Reset Password Dialog */}
            {canEditEmployee && (
                <Dialog
                    open={resetOpen}
                    onOpenChange={(value) => {
                        setResetOpen(value);

                        if (!value) {
                            handleClosePasswordDialog();
                        }
                    }}
                >
                    <DialogContent>
                        <DialogHeader>
                            <DialogTitle>Reset Password — {selectedForReset?.name}</DialogTitle>
                            <DialogDescription>
                                Set a new password for this employee.
                            </DialogDescription>
                        </DialogHeader>

                        <form
                            onSubmit={handleSubmit(handleResetPassword)}
                            className="flex flex-col gap-3"
                        >
                            <Label htmlFor="employee-new-password">New Password</Label>

                            <div className="relative">
                                <Input
                                    id="employee-new-password"
                                    type={showPassword ? "text" : "password"}
                                    placeholder="Enter new password"
                                    autoComplete="new-password"
                                    aria-invalid={!!errors.password}
                                    className="pr-10"
                                    {...register("password")}
                                />

                                <button
                                    type="button"
                                    onClick={() => setShowPassword((prev) => !prev)}
                                    className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground transition hover:text-foreground"
                                    aria-label={showPassword ? "Hide password" : "Show password"}
                                >
                                    {showPassword ? (
                                        <EyeOff className="h-4 w-4" />
                                    ) : (
                                        <Eye className="h-4 w-4" />
                                    )}
                                </button>
                            </div>

                            {errors.password && (
                                <p className="text-sm text-destructive">
                                    {errors.password.message}
                                </p>
                            )}

                            <Button type="submit" variant="add" disabled={isSubmitting}>
                                {isSubmitting ? "Resetting..." : "Reset Password"}
                            </Button>
                        </form>
                    </DialogContent>
                </Dialog>
            )}

            {/* Employee Table */}
            <div className="grid w-full grid-cols-1 overflow-hidden rounded border bg-card">
                <div className="h-full overflow-auto">
                    <Table>
                        <TableHeader className="sticky top-0 z-10 bg-muted">
                            {table.getHeaderGroups().map((headerGroup) => (
                                <TableRow key={headerGroup.id}>
                                    {headerGroup.headers.map((header) => {
                                        const isActions = header.column.id === "actions";

                                        return (
                                            <TableHead
                                                key={header.id}
                                                className={
                                                    isActions
                                                        ? "sticky right-0 bg-muted"
                                                        : header.column.id === "name"
                                                          ? "min-w-37.5"
                                                          : header.column.id === "employeeCode"
                                                            ? "min-w-25"
                                                            : header.column.id === "email"
                                                              ? "min-w-45"
                                                              : "min-w-30"
                                                }
                                            >
                                                {header.isPlaceholder ? null : header.column.getCanSort() ? (
                                                    <Button
                                                        type="button"
                                                        variant="ghost"
                                                        size="sm"
                                                        className="-ml-3 h-8 cursor-pointer px-2"
                                                        onClick={header.column.getToggleSortingHandler()}
                                                    >
                                                        {flexRender(
                                                            header.column.columnDef.header,
                                                            header.getContext(),
                                                        )}

                                                        {header.column.getIsSorted() === "asc" ? (
                                                            <ChevronUp className="ml-1 h-4 w-4" />
                                                        ) : header.column.getIsSorted() ===
                                                          "desc" ? (
                                                            <ChevronDown className="ml-1 h-4 w-4" />
                                                        ) : (
                                                            <ArrowUpDown className="ml-1 h-3.5 w-3.5 opacity-50" />
                                                        )}
                                                    </Button>
                                                ) : (
                                                    flexRender(
                                                        header.column.columnDef.header,
                                                        header.getContext(),
                                                    )
                                                )}
                                            </TableHead>
                                        );
                                    })}
                                </TableRow>
                            ))}
                        </TableHeader>

                        <TableBody>
                            {table.getRowModel().rows.map((row, index) => {
                                const emp = row.original;

                                const hasOnboarding = Boolean(emp.onboarding);

                                const canStartThisOnboarding =
                                    canCreateOnboarding && !hasOnboarding;

                                const canViewThisOnboarding =
                                    canViewOnboarding &&
                                    (emp.onboarding?.status === "IN_PROGRESS" ||
                                        emp.onboarding?.status === "COMPLETED");

                                const canResumeOnboarding =
                                    canEditOnboarding && emp.onboarding?.status === "ON_HOLD";

                                const hasActions =
                                    canViewEmployee ||
                                    canEditEmployee ||
                                    canDeleteEmployee ||
                                    canStartThisOnboarding ||
                                    canViewThisOnboarding ||
                                    canResumeOnboarding;

                                const rowNumber =
                                    table.getState().pagination.pageIndex *
                                        table.getState().pagination.pageSize +
                                    index +
                                    1;

                                return (
                                    <TableRow key={row.id}>
                                        <TableCell>{rowNumber}</TableCell>

                                        <TableCell>
                                            <div className="flex min-w-[160px] items-center gap-3">
                                                <UserAvatar user={emp} size="sm" />
                                                <span className="truncate font-medium">
                                                    {getUserName(emp)}
                                                </span>
                                            </div>
                                        </TableCell>

                                        <TableCell>{emp.employeeCode ?? "—"}</TableCell>
                                        <TableCell>{emp.email}</TableCell>
                                        <TableCell>{emp.designation ?? "—"}</TableCell>
                                        <TableCell>{emp.branch?.name ?? "—"}</TableCell>
                                        <TableCell>{emp.category?.name ?? "—"}</TableCell>

                                        <TableCell>
                                            <Badge variant="outline">{formatRole(emp.role)}</Badge>
                                        </TableCell>

                                        {isSuperAdmin && (
                                            <TableCell>{emp.company?.name ?? "—"}</TableCell>
                                        )}

                                        <TableCell>
                                            <Badge
                                                className={
                                                    emp.isActive
                                                        ? "bg-green-100 text-green-700"
                                                        : "bg-red-100 text-red-700"
                                                }
                                            >
                                                {emp.isActive ? "Active" : "Inactive"}
                                            </Badge>
                                        </TableCell>

                                        <TableCell>
                                            {!emp.onboarding ? (
                                                <Badge variant="outline">Not Started</Badge>
                                            ) : (
                                                <Badge
                                                    variant={
                                                        emp.onboarding.status === "COMPLETED"
                                                            ? "green"
                                                            : emp.onboarding.status === "ON_HOLD"
                                                              ? "destructive"
                                                              : "blue"
                                                    }
                                                >
                                                    {emp.onboarding.status === "IN_PROGRESS"
                                                        ? "In Progress"
                                                        : emp.onboarding.status === "ON_HOLD"
                                                          ? "On Hold"
                                                          : "Completed"}
                                                </Badge>
                                            )}
                                        </TableCell>

                                        <TableCell className="sticky right-0 bg-card">
                                            {hasActions && (
                                                <DropdownMenu>
                                                    <DropdownMenuTrigger asChild>
                                                        <Button variant="ghost" size="icon">
                                                            <MoreVertical className="h-4 w-4" />
                                                        </Button>
                                                    </DropdownMenuTrigger>

                                                    <DropdownMenuContent align="end">
                                                        <DropdownMenuGroup>
                                                            {canViewEmployee && (
                                                                <DropdownMenuItem
                                                                    onClick={() =>
                                                                        handleViewDetails(emp.id)
                                                                    }
                                                                >
                                                                    View Details
                                                                </DropdownMenuItem>
                                                            )}

                                                            {canEditEmployee && (
                                                                <DropdownMenuItem
                                                                    onClick={() =>
                                                                        handleEditClick(emp.id)
                                                                    }
                                                                >
                                                                    Edit
                                                                </DropdownMenuItem>
                                                            )}

                                                            {canStartThisOnboarding && (
                                                                <DropdownMenuItem
                                                                    onClick={() => {
                                                                        setSelectedOnboardingEmployee(
                                                                            emp,
                                                                        );
                                                                        setTargetDate("");
                                                                        setNotes("");
                                                                        setStartDialogOpen(true);
                                                                    }}
                                                                >
                                                                    Start Onboarding
                                                                </DropdownMenuItem>
                                                            )}

                                                            {canViewThisOnboarding && (
                                                                <DropdownMenuItem
                                                                    onClick={() =>
                                                                        navigateToOnboarding(emp.id)
                                                                    }
                                                                >
                                                                    View Onboarding
                                                                </DropdownMenuItem>
                                                            )}

                                                            {canResumeOnboarding && (
                                                                <DropdownMenuItem
                                                                    onClick={() =>
                                                                        navigateToOnboarding(emp.id)
                                                                    }
                                                                >
                                                                    Resume Onboarding
                                                                </DropdownMenuItem>
                                                            )}

                                                            {canEditEmployee && (
                                                                <DropdownMenuItem
                                                                    variant="destructive"
                                                                    onClick={() => {
                                                                        setSelectedEmployee(emp);
                                                                        setStatusDialogOpen(true);
                                                                    }}
                                                                >
                                                                    {emp.isActive
                                                                        ? "Deactivate"
                                                                        : "Activate"}
                                                                </DropdownMenuItem>
                                                            )}

                                                            {canEditEmployee && (
                                                                <DropdownMenuItem
                                                                    onClick={() => {
                                                                        setSelectedForReset(emp);
                                                                        reset();
                                                                        setShowPassword(false);
                                                                        setResetOpen(true);
                                                                    }}
                                                                >
                                                                    Reset Password
                                                                </DropdownMenuItem>
                                                            )}

                                                            {canDeleteEmployee && (
                                                                <DropdownMenuItem
                                                                    variant="destructive"
                                                                    onClick={() => {
                                                                        setSelectedForDelete(emp);
                                                                        setDeleteConfirmed(false);
                                                                        setDeleteDialogOpen(true);
                                                                    }}
                                                                >
                                                                    Delete
                                                                </DropdownMenuItem>
                                                            )}
                                                        </DropdownMenuGroup>
                                                    </DropdownMenuContent>
                                                </DropdownMenu>
                                            )}
                                        </TableCell>
                                    </TableRow>
                                );
                            })}

                            {filteredEmployees.length === 0 && (
                                <TableRow>
                                    <TableCell
                                        colSpan={columns.length}
                                        className="py-8 text-center text-muted-foreground"
                                    >
                                        {isSuperAdmin && !selectedCompanyId ? (
                                            <p className="text-sm">
                                                Select a company to view and manage employees.
                                            </p>
                                        ) : employees.length === 0 ? (
                                            <p className="text-sm">No employees found</p>
                                        ) : (
                                            <p className="text-sm">No matching employees found</p>
                                        )}
                                    </TableCell>
                                </TableRow>
                            )}
                        </TableBody>
                    </Table>
                </div>

                {/* Pagination */}
                <div className="flex flex-col gap-3 border-t px-3 py-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="text-sm text-muted-foreground">
                        {table.getRowModel().rows.length > 0 ? (
                            <>
                                Showing{" "}
                                <strong>
                                    {table.getState().pagination.pageIndex *
                                        table.getState().pagination.pageSize +
                                        1}
                                </strong>{" "}
                                to{" "}
                                <strong>
                                    {Math.min(
                                        (table.getState().pagination.pageIndex + 1) *
                                            table.getState().pagination.pageSize,
                                        filteredEmployees.length,
                                    )}
                                </strong>{" "}
                                of <strong>{filteredEmployees.length}</strong> employees
                            </>
                        ) : (
                            "Showing 0 employees"
                        )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm text-muted-foreground">Rows per page</span>

                        <Select
                            value={String(table.getState().pagination.pageSize)}
                            onValueChange={(value) => {
                                table.setPageSize(Number(value));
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

                        <span className="min-w-20 text-center text-sm text-muted-foreground">
                            Page {table.getState().pagination.pageIndex + 1} of{" "}
                            {Math.max(table.getPageCount(), 1)}
                        </span>

                        <Button
                            type="button"
                            variant="outline"
                            size="icon"
                            className="h-8 w-8"
                            onClick={() => table.previousPage()}
                            disabled={!table.getCanPreviousPage()}
                            aria-label="Previous page"
                        >
                            <ChevronLeft className="h-4 w-4" />
                        </Button>

                        <Button
                            type="button"
                            variant="outline"
                            size="icon"
                            className="h-8 w-8"
                            onClick={() => table.nextPage()}
                            disabled={!table.getCanNextPage()}
                            aria-label="Next page"
                        >
                            <ChevronRight className="h-4 w-4" />
                        </Button>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default EmployeeList;
