import { useCallback, useEffect, useMemo, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
    flexRender,
    getCoreRowModel,
    getPaginationRowModel,
    getSortedRowModel,
    useReactTable,
    type ColumnDef,
    type PaginationState,
    type SortingState,
} from "@tanstack/react-table";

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
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogDescription,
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
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuGroup,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { AlertTriangle, ArrowUpDown, MoreVertical, PlusIcon } from "lucide-react";
import { toast } from "sonner";

import { useAuthStore } from "@/store/auth.store";
import type {
    Category,
    CreateCategoryPayload,
    UpdateCategoryPayload,
} from "@/types/category.types";
import type { Branch } from "@/types/branch.types";

import {
    getCategories,
    createCategory,
    updateCategory,
    permanentDeleteCategory,
} from "@/services/category.service";
import { getBranches } from "@/services/branch.service";

import {
    canViewModule,
    canCreateInModule,
    canEditInModule,
    canDeleteInModule,
    isSuperAdminRole,
} from "@/utilis/roleUtils";

import { CompanySelector } from "@/pages/common/CompanySelector";

import {
    createCategorySchema,
    updateCategorySchema,
    type CreateCategoryInput,
    type UpdateCategoryInput,
} from "@/validation/category.validation";

const NAME_MAX_LENGTH = 100;
const DESCRIPTION_MAX_LENGTH = 500;

const getErrorMessage = (error: unknown, fallback: string): string => {
    if (typeof error !== "object" || error === null) {
        return fallback;
    }

    const err = error as {
        message?: string;
        response?: {
            data?: {
                message?: string;
            };
        };
    };

    return err.response?.data?.message || err.message || fallback;
};

const CategoryList = () => {
    const { user } = useAuthStore();

    // Role-based access is only used for company selection.
    const isSuperAdmin = isSuperAdminRole(user);

    // Category module permissions.
    const canViewCategory = canViewModule(user, "category");
    const canCreateCategory = canCreateInModule(user, "category");
    const canEditCategory = canEditInModule(user, "category");
    const canDeleteCategory = canDeleteInModule(user, "category");

    const [selectedCompanyId, setSelectedCompanyId] = useState("");
    const [categories, setCategories] = useState<Category[]>([]);
    const [branches, setBranches] = useState<Branch[]>([]);

    const [loading, setLoading] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [updating, setUpdating] = useState(false);
    const [deleting, setDeleting] = useState(false);

    const [open, setOpen] = useState(false);
    const [editOpen, setEditOpen] = useState(false);
    const [statusDialogOpen, setStatusDialogOpen] = useState(false);
    const [dangerOpen, setDangerOpen] = useState(false);

    const [selectedCategory, setSelectedCategory] = useState<Category | null>(null);

    const [confirmText, setConfirmText] = useState("");
    const [searchQuery, setSearchQuery] = useState("");
    const [statusFilter, setStatusFilter] = useState("all");
    const [branchFilter, setBranchFilter] = useState("all");

    // TanStack Table sorting and pagination.
    const [sorting, setSorting] = useState<SortingState>([]);

    const [pagination, setPagination] = useState<PaginationState>({
        pageIndex: 0,
        pageSize: 10,
    });

    // Create form: React Hook Form + Zod.
    const createForm = useForm<CreateCategoryInput>({
        resolver: zodResolver(createCategorySchema),
        mode: "onBlur",
        defaultValues: {
            name: "",
            description: "",
            branchId: "",
        },
    });

    // Edit form: React Hook Form + Zod.
    const editForm = useForm<UpdateCategoryInput>({
        resolver: zodResolver(updateCategorySchema),
        mode: "onBlur",
        defaultValues: {
            name: "",
            description: "",
        },
    });

    // Subscribe to individual form fields using useWatch.
    const createName = useWatch({
        control: createForm.control,
        name: "name",
    });

    const createDescription = useWatch({
        control: createForm.control,
        name: "description",
    });

    const createBranchId = useWatch({
        control: createForm.control,
        name: "branchId",
    });

    const editName = useWatch({
        control: editForm.control,
        name: "name",
    });

    const editDescription = useWatch({
        control: editForm.control,
        name: "description",
    });

    const companyReady = !isSuperAdmin || Boolean(selectedCompanyId);

    const resetCreateForm = () => {
        createForm.reset({
            name: "",
            description: "",
            branchId: "",
        });
    };

    const resetEditForm = () => {
        editForm.reset({
            name: "",
            description: "",
        });
    };

    const handleCompanyChange = (companyId: string) => {
        setSelectedCompanyId(companyId);

        // Do not keep data from the previous company.
        setCategories([]);
        setBranches([]);
        setBranchFilter("all");
        setPagination((prev) => ({ ...prev, pageIndex: 0 }));
        setSorting([]);

        resetCreateForm();
        resetEditForm();

        setOpen(false);
        setEditOpen(false);
        setDangerOpen(false);
        setStatusDialogOpen(false);
        setSelectedCategory(null);
        setConfirmText("");
    };

    // Load categories and branches only when the user can view the module.
    useEffect(() => {
        let cancelled = false;

        const loadData = async () => {
            if (!canViewCategory || !companyReady) {
                setCategories([]);
                setBranches([]);
                setLoading(false);
                return;
            }

            setLoading(true);

            try {
                const [categoryResponse, branchResponse] = await Promise.all([
                    getCategories(isSuperAdmin ? selectedCompanyId : undefined),
                    getBranches(isSuperAdmin ? selectedCompanyId : undefined),
                ]);

                if (cancelled) return;

                setCategories(categoryResponse.data.data ?? []);

                const activeBranches: Branch[] = (branchResponse.data.data ?? []).filter(
                    (branch: Branch) => branch.isActive,
                );

                setBranches(activeBranches);
            } catch (error: unknown) {
                if (cancelled) return;

                setCategories([]);
                setBranches([]);

                toast.error(getErrorMessage(error, "Failed to load categories and branches."));
            } finally {
                if (!cancelled) {
                    setLoading(false);
                }
            }
        };

        void loadData();

        return () => {
            cancelled = true;
        };
    }, [selectedCompanyId, isSuperAdmin, companyReady, canViewCategory]);

    // Create category.
    const handleCreate = async (values: CreateCategoryInput) => {
        if (!canCreateCategory) {
            toast.error("You do not have permission to create categories.");
            return;
        }

        if (!companyReady) {
            toast.error("Please select a company first.");
            return;
        }

        setSubmitting(true);

        try {
            const payload: CreateCategoryPayload = {
                name: values.name.trim(),
                description: (values.description ?? "").trim(),
                branchId: values.branchId,
            };

            const response = await createCategory(payload);

            setCategories((prev) => [response.data.data, ...prev]);

            toast.success("Category created successfully.");

            setOpen(false);
            resetCreateForm();
            setPagination((prev) => ({ ...prev, pageIndex: 0 }));
        } catch (error: unknown) {
            toast.error(getErrorMessage(error, "Failed to create category."));
        } finally {
            setSubmitting(false);
        }
    };

    // Update category.
    const handleUpdate = async (values: UpdateCategoryInput) => {
        if (!canEditCategory) {
            toast.error("You do not have permission to edit categories.");
            return;
        }

        if (!selectedCategory) return;

        setUpdating(true);

        try {
            const payload: UpdateCategoryPayload = {
                name: String(values.name ?? "").trim(),
                description: String(values.description ?? "").trim(),
            };

            const response = await updateCategory(selectedCategory.id, payload);

            const updatedCategory: Category | undefined = response.data?.data;

            setCategories((prev) =>
                prev.map((category) =>
                    category.id === selectedCategory.id
                        ? updatedCategory
                            ? { ...category, ...updatedCategory }
                            : {
                                  ...category,
                                  ...payload,
                              }
                        : category,
                ),
            );

            toast.success("Category updated successfully.");

            setEditOpen(false);
            setSelectedCategory(null);
            resetEditForm();
        } catch (error: unknown) {
            toast.error(getErrorMessage(error, "Failed to update category."));
        } finally {
            setUpdating(false);
        }
    };

    // Activate / deactivate category.
    const handleToggleStatus = async () => {
        if (!canEditCategory) {
            toast.error("You do not have permission to edit categories.");
            return;
        }

        if (!selectedCategory) return;

        const nextStatus = !selectedCategory.isActive;

        setUpdating(true);

        try {
            await updateCategory(selectedCategory.id, {
                isActive: nextStatus,
            });

            setCategories((prev) =>
                prev.map((category) =>
                    category.id === selectedCategory.id
                        ? { ...category, isActive: nextStatus }
                        : category,
                ),
            );

            toast.success(`Category ${nextStatus ? "activated" : "deactivated"} successfully.`);

            setStatusDialogOpen(false);
            setSelectedCategory(null);
        } catch (error: unknown) {
            toast.error(getErrorMessage(error, "Failed to update category status."));
        } finally {
            setUpdating(false);
        }
    };

    // Permanently delete category.
    const handlePermanentDelete = async () => {
        if (!canDeleteCategory) {
            toast.error("You do not have permission to delete categories.");
            return;
        }

        if (!selectedCategory) return;

        if (confirmText !== selectedCategory.name) {
            toast.error("Category name doesn't match.");
            return;
        }

        setDeleting(true);

        try {
            await permanentDeleteCategory(selectedCategory.id);

            setCategories((prev) => prev.filter((category) => category.id !== selectedCategory.id));

            toast.success("Category permanently deleted.");

            setDangerOpen(false);
            setEditOpen(false);
            setSelectedCategory(null);
            setConfirmText("");
            resetEditForm();
        } catch (error: unknown) {
            toast.error(getErrorMessage(error, "Failed to permanently delete category."));
        } finally {
            setDeleting(false);
        }
    };

    // Open edit / manage dialog.
    const openEditDialog = useCallback(
        (category: Category) => {
            if (!canEditCategory && !canDeleteCategory) {
                toast.error("You do not have permission to manage categories.");
                return;
            }

            setSelectedCategory(category);

            editForm.reset({
                name: category.name,
                description: category.description ?? "",
            });

            setEditOpen(true);
        },
        [canEditCategory, canDeleteCategory, editForm],
    );

    // Search and filters.
    const filteredCategories = useMemo(() => {
        return categories.filter((category) => {
            const matchSearch = category.name
                .toLowerCase()
                .includes(searchQuery.trim().toLowerCase());

            const matchStatus =
                statusFilter === "all" ||
                (statusFilter === "active" ? category.isActive : !category.isActive);

            const matchBranch = branchFilter === "all" || category.branch?.id === branchFilter;

            return matchSearch && matchStatus && matchBranch;
        });
    }, [categories, searchQuery, statusFilter, branchFilter]);

    const hasActions = canEditCategory || canDeleteCategory;

    // TanStack Table columns.
    const columns = useMemo<ColumnDef<Category, unknown>[]>(() => {
        const tableColumns: ColumnDef<Category, unknown>[] = [
            {
                id: "index",
                header: "#",
                cell: ({ row }) => row.index + pagination.pageIndex * pagination.pageSize + 1,
                enableSorting: false,
            },
            {
                accessorKey: "name",
                header: ({ column }) => (
                    <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
                    >
                        Name
                        <ArrowUpDown className="ml-2 h-4 w-4" />
                    </Button>
                ),
                cell: ({ row }) => <span className="font-medium">{row.original.name}</span>,
            },
            {
                id: "branch",
                accessorFn: (row) => row.branch?.name ?? "—",
                header: ({ column }) => (
                    <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
                    >
                        Branch
                        <ArrowUpDown className="ml-2 h-4 w-4" />
                    </Button>
                ),
            },
        ];

        if (isSuperAdmin) {
            tableColumns.push({
                id: "company",
                accessorFn: (row) => row.company?.name ?? "—",
                header: "Company",
            });
        }

        tableColumns.push(
            {
                accessorKey: "description",
                header: "Description",
                cell: ({ row }) => (
                    <div className="max-w-64 whitespace-normal break-words">
                        {row.original.description || "—"}
                    </div>
                ),
            },
            {
                id: "status",
                accessorFn: (row) => (row.isActive ? "Active" : "Inactive"),
                header: "Status",
                cell: ({ row }) => (
                    <Badge
                        className={
                            row.original.isActive
                                ? "border border-green-200 bg-green-100 text-green-700 hover:bg-green-100"
                                : "border border-red-200 bg-red-100 text-red-700 hover:bg-red-100"
                        }
                    >
                        {row.original.isActive ? "Active" : "Inactive"}
                    </Badge>
                ),
            },
        );

        if (hasActions) {
            tableColumns.push({
                id: "actions",
                header: () => <div className="text-right">Actions</div>,
                enableSorting: false,
                cell: ({ row }) => {
                    const category = row.original;

                    return (
                        <div className="text-right">
                            <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                    <Button
                                        variant="ghost"
                                        size="icon"
                                        aria-label={`Actions for ${category.name}`}
                                    >
                                        <MoreVertical className="h-4 w-4" />
                                    </Button>
                                </DropdownMenuTrigger>

                                <DropdownMenuContent align="end">
                                    <DropdownMenuGroup>
                                        {(canEditCategory || canDeleteCategory) && (
                                            <DropdownMenuItem
                                                onClick={() => openEditDialog(category)}
                                            >
                                                {canEditCategory ? "Edit" : "Manage"}
                                            </DropdownMenuItem>
                                        )}

                                        {canEditCategory && (
                                            <DropdownMenuItem
                                                variant="destructive"
                                                onClick={() => {
                                                    setSelectedCategory(category);
                                                    setStatusDialogOpen(true);
                                                }}
                                            >
                                                {category.isActive ? "Deactivate" : "Activate"}
                                            </DropdownMenuItem>
                                        )}
                                    </DropdownMenuGroup>
                                </DropdownMenuContent>
                            </DropdownMenu>
                        </div>
                    );
                },
            });
        }

        return tableColumns;
    }, [
        isSuperAdmin,
        hasActions,
        canEditCategory,
        canDeleteCategory,
        openEditDialog,
        pagination.pageIndex,
        pagination.pageSize,
    ]);

    const tableColSpan = 5 + (isSuperAdmin ? 1 : 0) + (hasActions ? 1 : 0);

    // TanStack Table instance.
    // eslint-disable-next-line react-hooks/incompatible-library
    const table = useReactTable({
        data: filteredCategories,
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
        getRowId: (row) => String(row.id),
    });

    const fieldClass = (hasError: boolean) =>
        `h-10 w-full ${hasError ? "border-destructive focus-visible:ring-destructive" : ""}`;

    // Hide the entire page when the user does not have view permission.
    if (!canViewCategory) {
        return null;
    }

    return (
        <div className="flex min-w-0 flex-col gap-4">
            {/* Header and Filters */}
            <div className="flex flex-col gap-3">
                {canCreateCategory && (
                    <Button
                        size="sm"
                        variant="add"
                        className="h-9 w-fit shrink-0 cursor-pointer self-end px-3"
                        disabled={!companyReady || loading}
                        onClick={() => {
                            resetCreateForm();
                            setOpen(true);
                        }}
                    >
                        <PlusIcon className="mr-2 h-4 w-4" />
                        Add Category
                    </Button>
                )}

                {/* Search + Filters */}
                <div className="flex flex-wrap gap-3 sm:flex-row sm:items-center">
                    {isSuperAdmin && (
                        <div className="w-full min-w-0 sm:max-w-60">
                            <CompanySelector
                                selectedCompanyId={selectedCompanyId}
                                onCompanyChange={handleCompanyChange}
                            />
                        </div>
                    )}

                    <div className="flex gap-3 sm:flex-row sm:items-end sm:justify-between">
                        <Input
                            type="search"
                            name="category-search"
                            autoComplete="off"
                            placeholder="Search category name..."
                            value={searchQuery}
                            onChange={(event) => {
                                setSearchQuery(event.target.value);
                                table.setPageIndex(0);
                            }}
                            className="h-9 w-full sm:max-w-60"
                        />

                        <div className="flex gap-2">
                            <Select
                                value={statusFilter}
                                onValueChange={(value) => {
                                    setStatusFilter(value);
                                    table.setPageIndex(0);
                                }}
                            >
                                <SelectTrigger className="h-9 sm:w-36 sm:shrink-0">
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
                                <SelectTrigger className="h-9 sm:w-44 sm:shrink-0">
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
                        </div>
                    </div>
                </div>

                {isSuperAdmin && !selectedCompanyId && (
                    <p className="text-sm text-muted-foreground">
                        Select a company to view and manage its categories.
                    </p>
                )}
            </div>

            {/* Create Category Dialog */}
            {canCreateCategory && (
                <Dialog
                    open={open}
                    onOpenChange={(nextOpen) => {
                        setOpen(nextOpen);

                        if (!nextOpen) {
                            resetCreateForm();
                        }
                    }}
                >
                    <DialogContent className="w-[calc(100%-2rem)] max-w-lg rounded-lg">
                        <DialogHeader>
                            <DialogTitle>Add Category</DialogTitle>
                            <DialogDescription>Enter the category details below.</DialogDescription>
                        </DialogHeader>

                        <form
                            onSubmit={createForm.handleSubmit(handleCreate)}
                            className="flex flex-col gap-4"
                        >
                            <div className="flex flex-col gap-2">
                                <Label htmlFor="category-branch">
                                    Branch <span className="text-destructive">*</span>
                                </Label>

                                <Select
                                    value={createBranchId ?? ""}
                                    onValueChange={(branchId) => {
                                        createForm.setValue("branchId", branchId, {
                                            shouldValidate: true,
                                            shouldDirty: true,
                                            shouldTouch: true,
                                        });
                                    }}
                                    disabled={!companyReady || branches.length === 0}
                                >
                                    <SelectTrigger
                                        id="category-branch"
                                        className={`h-10 w-full ${
                                            createForm.formState.errors.branchId
                                                ? "border-destructive focus:ring-destructive"
                                                : ""
                                        }`}
                                        onBlur={() => {
                                            void createForm.trigger("branchId");
                                        }}
                                    >
                                        <SelectValue
                                            placeholder={
                                                !companyReady
                                                    ? "Select a company first"
                                                    : branches.length === 0
                                                      ? "No active branches available"
                                                      : "Select branch"
                                            }
                                        />
                                    </SelectTrigger>

                                    <SelectContent position="popper" className="max-h-60">
                                        {branches.map((branch) => (
                                            <SelectItem key={branch.id} value={branch.id}>
                                                {branch.name}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>

                                {createForm.formState.errors.branchId && (
                                    <p className="text-xs text-destructive">
                                        {createForm.formState.errors.branchId.message}
                                    </p>
                                )}
                            </div>

                            <div className="flex flex-col gap-2">
                                <div className="flex items-center justify-between gap-2">
                                    <Label htmlFor="category-name">
                                        Category Name <span className="text-destructive">*</span>
                                    </Label>

                                    <span className="text-xs text-muted-foreground">
                                        {(createName ?? "").length}/{NAME_MAX_LENGTH}
                                    </span>
                                </div>

                                <Input
                                    id="category-name"
                                    placeholder="e.g. Sales Team"
                                    maxLength={NAME_MAX_LENGTH}
                                    aria-invalid={Boolean(createForm.formState.errors.name)}
                                    className={fieldClass(
                                        Boolean(createForm.formState.errors.name),
                                    )}
                                    {...createForm.register("name")}
                                />

                                {createForm.formState.errors.name && (
                                    <p className="text-xs text-destructive">
                                        {createForm.formState.errors.name.message}
                                    </p>
                                )}
                            </div>

                            <div className="flex flex-col gap-2">
                                <div className="flex items-center justify-between gap-2">
                                    <Label htmlFor="category-description">Description</Label>

                                    <span className="text-xs text-muted-foreground">
                                        {(createDescription ?? "").length}/{DESCRIPTION_MAX_LENGTH}
                                    </span>
                                </div>

                                <Input
                                    id="category-description"
                                    placeholder="Description (optional)"
                                    maxLength={DESCRIPTION_MAX_LENGTH}
                                    aria-invalid={Boolean(createForm.formState.errors.description)}
                                    className={fieldClass(
                                        Boolean(createForm.formState.errors.description),
                                    )}
                                    {...createForm.register("description")}
                                />

                                {createForm.formState.errors.description && (
                                    <p className="text-xs text-destructive">
                                        {createForm.formState.errors.description.message}
                                    </p>
                                )}
                            </div>

                            <div className="flex justify-end gap-2 pt-1">
                                <Button
                                    type="button"
                                    variant="outline"
                                    onClick={() => setOpen(false)}
                                    disabled={submitting}
                                >
                                    Cancel
                                </Button>

                                <Button
                                    type="submit"
                                    variant="add"
                                    disabled={submitting || !companyReady}
                                >
                                    {submitting ? "Creating..." : "Create Category"}
                                </Button>
                            </div>
                        </form>
                    </DialogContent>
                </Dialog>
            )}

            {/* Edit / Manage Category Dialog */}
            {(canEditCategory || canDeleteCategory) && (
                <Dialog
                    open={editOpen}
                    onOpenChange={(nextOpen) => {
                        setEditOpen(nextOpen);

                        if (!nextOpen) {
                            setDangerOpen(false);
                            setConfirmText("");
                            resetEditForm();
                        }
                    }}
                >
                    <DialogContent className="max-h-[90vh] w-[calc(100%-2rem)] max-w-lg overflow-y-auto rounded-lg">
                        <DialogHeader>
                            <DialogTitle>
                                {canEditCategory ? "Edit Category" : "Manage Category"}
                                {selectedCategory ? ` — ${selectedCategory.name}` : ""}
                            </DialogTitle>

                            <DialogDescription>
                                {canEditCategory
                                    ? "Update the category details below."
                                    : "Manage the category deletion settings below."}
                            </DialogDescription>
                        </DialogHeader>

                        {canEditCategory && (
                            <form
                                onSubmit={editForm.handleSubmit(handleUpdate)}
                                className="flex flex-col gap-4"
                            >
                                <div className="flex flex-col gap-2">
                                    <div className="flex items-center justify-between gap-2">
                                        <Label htmlFor="edit-category-name">
                                            Category Name{" "}
                                            <span className="text-destructive">*</span>
                                        </Label>

                                        <span className="text-xs text-muted-foreground">
                                            {(editName ?? "").length}/{NAME_MAX_LENGTH}
                                        </span>
                                    </div>

                                    <Input
                                        id="edit-category-name"
                                        maxLength={NAME_MAX_LENGTH}
                                        aria-invalid={Boolean(editForm.formState.errors.name)}
                                        className={fieldClass(
                                            Boolean(editForm.formState.errors.name),
                                        )}
                                        {...editForm.register("name")}
                                    />

                                    {editForm.formState.errors.name && (
                                        <p className="text-xs text-destructive">
                                            {editForm.formState.errors.name.message}
                                        </p>
                                    )}
                                </div>

                                <div className="flex flex-col gap-2">
                                    <div className="flex items-center justify-between gap-2">
                                        <Label htmlFor="edit-category-description">
                                            Description
                                        </Label>

                                        <span className="text-xs text-muted-foreground">
                                            {(editDescription ?? "").length}/
                                            {DESCRIPTION_MAX_LENGTH}
                                        </span>
                                    </div>

                                    <Input
                                        id="edit-category-description"
                                        maxLength={DESCRIPTION_MAX_LENGTH}
                                        aria-invalid={Boolean(
                                            editForm.formState.errors.description,
                                        )}
                                        className={fieldClass(
                                            Boolean(editForm.formState.errors.description),
                                        )}
                                        {...editForm.register("description")}
                                    />

                                    {editForm.formState.errors.description && (
                                        <p className="text-xs text-destructive">
                                            {editForm.formState.errors.description.message}
                                        </p>
                                    )}
                                </div>

                                <div className="flex justify-end gap-2">
                                    <Button
                                        type="button"
                                        variant="outline"
                                        onClick={() => setEditOpen(false)}
                                        disabled={updating}
                                    >
                                        Cancel
                                    </Button>

                                    <Button type="submit" variant="add" disabled={updating}>
                                        {updating ? "Updating..." : "Update Category"}
                                    </Button>
                                </div>
                            </form>
                        )}

                        {/* Permanent Delete - canDelete permission */}
                        {canDeleteCategory && (
                            <div className="mt-2 rounded-lg border border-destructive/30 bg-destructive/5 p-4">
                                <h4 className="flex items-center gap-2 text-sm font-semibold text-destructive">
                                    <AlertTriangle className="h-4 w-4" />
                                    Danger Zone
                                </h4>

                                <p className="mt-1 text-xs text-muted-foreground">
                                    Permanently delete this category. This may fail if employees or
                                    users are assigned to it.
                                </p>

                                <Button
                                    type="button"
                                    variant="destructive"
                                    size="sm"
                                    className="mt-3 cursor-pointer"
                                    onClick={() => {
                                        setConfirmText("");
                                        setDangerOpen(true);
                                    }}
                                >
                                    Permanent Delete
                                </Button>
                            </div>
                        )}
                    </DialogContent>
                </Dialog>
            )}

            {/* Permanent Delete Confirmation */}
            {canDeleteCategory && (
                <Dialog open={dangerOpen} onOpenChange={setDangerOpen}>
                    <DialogContent className="w-[calc(100%-2rem)] max-w-md rounded-lg">
                        <DialogHeader>
                            <DialogTitle className="text-destructive">
                                Permanently Delete Category
                            </DialogTitle>

                            <DialogDescription>
                                This action cannot be undone. Type the category name exactly to
                                confirm deletion.
                            </DialogDescription>
                        </DialogHeader>

                        <div className="flex flex-col gap-2">
                            <Label htmlFor="confirm-category-delete">
                                Type{" "}
                                <span className="font-semibold text-foreground">
                                    {selectedCategory?.name}
                                </span>{" "}
                                to confirm
                            </Label>

                            <Input
                                id="confirm-category-delete"
                                name="confirm"
                                autoComplete="off"
                                value={confirmText}
                                onChange={(event) => setConfirmText(event.target.value)}
                                className="h-10 w-full"
                            />
                        </div>

                        <div className="flex flex-wrap justify-end gap-2">
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => setDangerOpen(false)}
                                disabled={deleting}
                            >
                                Cancel
                            </Button>

                            <Button
                                type="button"
                                variant="destructive"
                                disabled={deleting || confirmText !== selectedCategory?.name}
                                onClick={handlePermanentDelete}
                            >
                                {deleting ? "Deleting..." : "Delete Permanently"}
                            </Button>
                        </div>
                    </DialogContent>
                </Dialog>
            )}

            {/* Activate / Deactivate Confirmation */}
            {canEditCategory && (
                <Dialog open={statusDialogOpen} onOpenChange={setStatusDialogOpen}>
                    <DialogContent className="w-[calc(100%-2rem)] max-w-md rounded-lg">
                        <DialogHeader>
                            <DialogTitle>Update Category Status</DialogTitle>

                            <DialogDescription>
                                You are about to{" "}
                                <strong>
                                    {selectedCategory?.isActive ? "deactivate" : "activate"}
                                </strong>{" "}
                                <strong>{selectedCategory?.name}</strong>.
                                {selectedCategory?.isActive
                                    ? " You can activate it again later."
                                    : " You can deactivate it again later."}
                            </DialogDescription>
                        </DialogHeader>

                        <div className="flex justify-end gap-2">
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => setStatusDialogOpen(false)}
                                disabled={updating}
                            >
                                Cancel
                            </Button>

                            <Button
                                type="button"
                                variant={selectedCategory?.isActive ? "add" : "destructive"}
                                onClick={handleToggleStatus}
                                disabled={updating}
                            >
                                {updating
                                    ? "Updating..."
                                    : selectedCategory?.isActive
                                      ? "Deactivate"
                                      : "Activate"}
                            </Button>
                        </div>
                    </DialogContent>
                </Dialog>
            )}

            {/* Categories Table */}
            <div className="w-full overflow-hidden rounded-md border bg-card">
                <div className="w-full overflow-x-auto">
                    <Table>
                        <TableHeader className="sticky top-0 z-10 bg-muted">
                            {table.getHeaderGroups().map((headerGroup) => (
                                <TableRow key={headerGroup.id}>
                                    {headerGroup.headers.map((header) => (
                                        <TableHead
                                            key={header.id}
                                            className={
                                                header.id === "actions"
                                                    ? "sticky right-0 z-10 min-w-20 bg-muted text-right"
                                                    : "min-w-32"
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
                                        colSpan={tableColSpan}
                                        className="h-24 text-center text-muted-foreground"
                                    >
                                        Loading categories...
                                    </TableCell>
                                </TableRow>
                            ) : !companyReady ? (
                                <TableRow>
                                    <TableCell
                                        colSpan={tableColSpan}
                                        className="h-24 text-center text-muted-foreground"
                                    >
                                        Select a company to view categories.
                                    </TableCell>
                                </TableRow>
                            ) : table.getRowModel().rows.length === 0 ? (
                                <TableRow>
                                    <TableCell
                                        colSpan={tableColSpan}
                                        className="h-24 text-center text-muted-foreground"
                                    >
                                        {categories.length === 0
                                            ? "No categories found."
                                            : "No categories match your filters."}
                                    </TableCell>
                                </TableRow>
                            ) : (
                                table.getRowModel().rows.map((row) => (
                                    <TableRow key={row.id}>
                                        {row.getVisibleCells().map((cell) => (
                                            <TableCell
                                                key={cell.id}
                                                className={
                                                    cell.column.id === "actions"
                                                        ? "sticky right-0 bg-card text-right"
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
                                ))
                            )}
                        </TableBody>
                    </Table>
                </div>
            </div>

            {/* Pagination */}
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                    <span className="text-sm text-muted-foreground">Rows per page</span>

                    <Select
                        value={String(pagination.pageSize)}
                        onValueChange={(value) => table.setPageSize(Number(value))}
                    >
                        <SelectTrigger className="h-8 w-20">
                            <SelectValue />
                        </SelectTrigger>

                        <SelectContent position="popper">
                            <SelectItem value="10">10</SelectItem>
                            <SelectItem value="20">20</SelectItem>
                            <SelectItem value="50">50</SelectItem>
                        </SelectContent>
                    </Select>
                </div>

                <div className="flex items-center gap-2">
                    <span className="text-sm text-muted-foreground">
                        Page {table.getState().pagination.pageIndex + 1} of{" "}
                        {Math.max(table.getPageCount(), 1)}
                    </span>

                    <Button
                        variant="outline"
                        size="sm"
                        disabled={!table.getCanPreviousPage()}
                        onClick={() => table.previousPage()}
                    >
                        Previous
                    </Button>

                    <Button
                        variant="outline"
                        size="sm"
                        disabled={!table.getCanNextPage()}
                        onClick={() => table.nextPage()}
                    >
                        Next
                    </Button>
                </div>
            </div>
        </div>
    );
};

export default CategoryList;
