import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown, MoreVertical, PlusIcon } from "lucide-react";
import { toast } from "sonner";
import {
    flexRender,
    getCoreRowModel,
    getPaginationRowModel,
    getSortedRowModel,
    useReactTable,
    type ColumnDef,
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
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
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

import { useAuthStore } from "@/store/auth.store";
import { CompanySelector } from "@/pages/common/CompanySelector";
import { getRoles, getModules, createRole, updateRole, deleteRole } from "@/services/role.service";
import { roleSchema } from "@/validation/role.validation";
import {
    canCreateInModule,
    canDeleteInModule,
    canEditInModule,
    canViewModule,
    formatRole,
    getRoleRawName,
} from "@/utilis/roleUtils";

import type { Module, Permission, Role } from "@/types/role.types";

// Types and Constants

const DATA_SCOPE_OPTIONS = [
    { label: "Own", value: "OWN" },
    { label: "Company", value: "COMPANY" },
    { label: "All", value: "ALL" },
] as const;

const PAGE_SIZE_OPTIONS = [10, 25, 50];

type RoleFormErrors = {
    name?: string;
    description?: string;
    permissions?: string;
};

const getErrorMessage = (error: unknown, fallback: string): string => {
    if (typeof error !== "object" || error === null) {
        return fallback;
    }

    if ("response" in error) {
        const response = error.response;

        if (typeof response === "object" && response !== null && "data" in response) {
            const data = response.data;

            if (
                typeof data === "object" &&
                data !== null &&
                "message" in data &&
                typeof data.message === "string"
            ) {
                return data.message;
            }
        }
    }

    if ("message" in error && typeof error.message === "string") {
        return error.message;
    }

    return fallback;
};

// Component

const Roles = () => {
    const { user } = useAuthStore();

    const roleName = user?.role?.name
        ?.trim()
        .toLowerCase()
        .replace(/[\s-]+/g, "_");

    const isSuperAdmin = roleName === "super_admin" || roleName === "superadmin";

    // Company selection
    const [selectedCompanyId, setSelectedCompanyId] = useState<string | null>(null);

    // PBAC permissions
    const canViewRoles = canViewModule(user, "roles");
    const canCreateRoles = canCreateInModule(user, "roles");
    const canEditRoles = canEditInModule(user, "roles");
    const canDeleteRoles = canDeleteInModule(user, "roles");

    // Data states
    const [roles, setRoles] = useState<Role[]>([]);
    const [modules, setModules] = useState<Module[]>([]);
    const [rolesLoading, setRolesLoading] = useState(false);

    // Dialog states
    const [open, setOpen] = useState(false);
    const [editRole, setEditRole] = useState<Role | null>(null);
    const [saving, setSaving] = useState(false);
    const [deletingRoleId, setDeletingRoleId] = useState<number | null>(null);

    // Form states
    const [form, setForm] = useState({
        name: "",
        description: "",
    });

    const [errors, setErrors] = useState<RoleFormErrors>({});
    const [permissions, setPermissions] = useState<Permission[]>([]);
    const [selectedDataScope, setSelectedDataScope] = useState<Permission["dataScope"]>("OWN");

    // Table states
    const [sorting, setSorting] = useState<SortingState>([]);

    const [pageSize, setPageSize] = useState(10);

    const effectiveCompanyId = isSuperAdmin ? (selectedCompanyId ?? undefined) : undefined;

    // ─────────────────────────────────────────
    // Initialize Permissions
    // ─────────────────────────────────────────

    const initPermissions = useCallback(
        (existingPermissions?: Role["permissions"]) => {
            const initializedPermissions: Permission[] = modules.map((mod) => {
                const existing = existingPermissions?.find(
                    (permission) => permission.module.id === mod.id,
                );

                return {
                    moduleId: mod.id,
                    canView: existing?.canView ?? false,
                    canCreate: existing?.canCreate ?? false,
                    canEdit: existing?.canEdit ?? false,
                    canDelete: existing?.canDelete ?? false,
                    dataScope: existing?.dataScope ?? "OWN",
                };
            });

            setPermissions(initializedPermissions);

            const existingScope = existingPermissions?.[0]?.dataScope;
            setSelectedDataScope(existingScope ?? "OWN");
        },
        [modules],
    );

    // ─────────────────────────────────────────
    // Load Roles
    // ─────────────────────────────────────────

    const loadRoles = useCallback(async () => {
        setRolesLoading(true);

        try {
            const response = await getRoles(effectiveCompanyId);
            setRoles(response.data.data ?? []);
        } catch (error: unknown) {
            setRoles([]);
            toast.error(getErrorMessage(error, "Failed to load roles."));
        } finally {
            setRolesLoading(false);
        }
    }, [effectiveCompanyId]);

    // ─────────────────────────────────────────
    // Load Modules
    // ─────────────────────────────────────────

    const loadModules = useCallback(async () => {
        try {
            const response = await getModules();
            const flat: Module[] = response.data.data ?? [];

            const sorted: Module[] = [];
            const parents = flat.filter((module) => !module.parentId);

            for (const parent of parents) {
                sorted.push(parent);

                const children = flat.filter((module) => module.parentId === parent.id);

                sorted.push(...children);
            }

            setModules(sorted);
        } catch (error: unknown) {
            toast.error(getErrorMessage(error, "Failed to load modules."));
        }
    }, []);

    useEffect(() => {
        if (canViewRoles) {
            void loadRoles();
        }
    }, [canViewRoles, loadRoles]);

    useEffect(() => {
        if (canViewRoles) {
            void loadModules();
        }
    }, [canViewRoles, loadModules]);

    useEffect(() => {
        if (modules.length > 0 && !editRole) {
            initPermissions();
        }
    }, [modules, editRole, initPermissions]);

    // ─────────────────────────────────────────
    // Close Dialog
    // ─────────────────────────────────────────

    const handleClose = () => {
        setOpen(false);
        setEditRole(null);

        setForm({
            name: "",
            description: "",
        });

        setErrors({});
        initPermissions();
    };

    // ─────────────────────────────────────────
    // Company Selection
    // ─────────────────────────────────────────

    const handleCompanyChange = (companyId: string | null) => {
        setSelectedCompanyId(companyId);
        setRoles([]);
        setSorting([]);
        handleClose();
    };

    // ─────────────────────────────────────────
    // Toggle Permissions
    // ─────────────────────────────────────────

    const togglePermission = (
        moduleId: number,
        action: "canView" | "canCreate" | "canEdit" | "canDelete",
    ) => {
        setPermissions((previous) => {
            const updatedPermissions = previous.map((permission) => {
                if (permission.moduleId !== moduleId) {
                    return permission;
                }

                const updatedPermission = {
                    ...permission,
                    [action]: !permission[action],
                };

                if (action === "canView" && !updatedPermission.canView) {
                    updatedPermission.canCreate = false;
                    updatedPermission.canEdit = false;
                    updatedPermission.canDelete = false;
                }

                if (action !== "canView" && updatedPermission[action]) {
                    updatedPermission.canView = true;
                }

                return updatedPermission;
            });

            const hasPermission = updatedPermissions.some(
                (permission) =>
                    permission.canView ||
                    permission.canCreate ||
                    permission.canEdit ||
                    permission.canDelete,
            );

            setErrors((previousErrors) => ({
                ...previousErrors,
                permissions: hasPermission ? undefined : "At least one permission must be selected",
            }));

            return updatedPermissions;
        });
    };

    // ─────────────────────────────────────────
    // Data Scope
    // ─────────────────────────────────────────

    const handleDataScopeChange = (value: Permission["dataScope"]) => {
        setSelectedDataScope(value);

        setPermissions((previous) =>
            previous.map((permission) => ({
                ...permission,
                dataScope: value,
            })),
        );
    };

    // ─────────────────────────────────────────
    // Form Field Change
    // ─────────────────────────────────────────

    const handleChange = (field: "name" | "description", value: string) => {
        setForm((previous) => ({
            ...previous,
            [field]: value,
        }));

        const schema = roleSchema.shape[field];
        const result = schema.safeParse(value);

        setErrors((previous) => ({
            ...previous,
            [field]: result.success ? undefined : result.error.issues[0].message,
        }));
    };

    // ─────────────────────────────────────────
    // Edit Role
    // ─────────────────────────────────────────

    const handleEdit = useCallback(
        (role: Role) => {
            setEditRole(role);

            setForm({
                name: getRoleRawName(role),
                description: role.description ?? "",
            });

            initPermissions(role.permissions);
            setOpen(true);
        },
        [initPermissions],
    );
    // ─────────────────────────────────────────
    // Submit Role
    // ─────────────────────────────────────────

    const handleSubmit = async () => {
        if (saving) return;

        const result = roleSchema.safeParse({
            ...form,
            permissions,
        });

        if (!result.success) {
            const fieldErrors: RoleFormErrors = {};

            result.error.issues.forEach((issue) => {
                const field = issue.path[0];

                if (field === "name" || field === "description" || field === "permissions") {
                    fieldErrors[field] = issue.message;
                }
            });

            setErrors(fieldErrors);
            return;
        }

        setErrors({});
        setSaving(true);

        try {
            const payload = {
                ...form,
                permissions,
            };

            if (editRole) {
                await updateRole(editRole.id, payload, effectiveCompanyId);
                toast.success("Role updated successfully!");
            } else {
                await createRole(payload, effectiveCompanyId);
                toast.success("Role created successfully!");
            }

            await loadRoles();
            handleClose();
        } catch (error: unknown) {
            toast.error(getErrorMessage(error, "Failed to save role."));
        } finally {
            setSaving(false);
        }
    };

    // ─────────────────────────────────────────
    // Delete Role
    // ─────────────────────────────────────────
    const handleDelete = useCallback(
        async (id: number) => {
            if (deletingRoleId !== null) return;

            setDeletingRoleId(id);

            try {
                await deleteRole(id, effectiveCompanyId);

                toast.success("Role deleted successfully!");
                await loadRoles();
            } catch (error: unknown) {
                toast.error(getErrorMessage(error, "Failed to delete role."));
            } finally {
                setDeletingRoleId(null);
            }
        },
        [deletingRoleId, effectiveCompanyId, loadRoles],
    );

    // ─────────────────────────────────────────
    // Table Columns
    // ─────────────────────────────────────────

    const columns = useMemo<ColumnDef<Role>[]>(
        () => [
            {
                id: "serial",
                header: "#",
                enableSorting: false,
                cell: ({ row, table }) => {
                    const pagination = table.getState().pagination;

                    return pagination.pageIndex * pagination.pageSize + row.index + 1;
                },
            },
            {
                id: "roleName",
                accessorFn: (role) => getRoleRawName(role),
                header: "Role Name",
                cell: ({ row }) => <span className="font-medium">{formatRole(row.original)}</span>,
            },
            {
                accessorKey: "description",
                header: "Description",
                cell: ({ row }) => row.original.description ?? "—",
            },
            {
                id: "users",
                accessorFn: (role) => role._count?.user ?? 0,
                header: "Users",
                cell: ({ row }) => (
                    <Badge variant="outline">{row.original._count?.user ?? 0} users</Badge>
                ),
            },
            {
                id: "company",
                accessorFn: (role) => role.company?.name ?? "Global",
                header: "Company",
                cell: ({ row }) => row.original.company?.name ?? "Global",
            },
            {
                accessorKey: "isActive",
                header: "Status",
                cell: ({ row }) => (
                    <Badge
                        className={
                            row.original.isActive
                                ? "bg-green-100 text-green-700"
                                : "bg-red-100 text-red-700"
                        }
                    >
                        {row.original.isActive ? "Active" : "Inactive"}
                    </Badge>
                ),
            },
            ...(canEditRoles || canDeleteRoles
                ? [
                      {
                          id: "actions",
                          header: "Actions",
                          enableSorting: false,
                          cell: ({ row }) => {
                              const role = row.original;

                              return (
                                  <DropdownMenu>
                                      <DropdownMenuTrigger asChild>
                                          <Button
                                              variant="ghost"
                                              size="icon"
                                              disabled={deletingRoleId === role.id}
                                          >
                                              <MoreVertical className="h-4 w-4" />
                                          </Button>
                                      </DropdownMenuTrigger>

                                      <DropdownMenuContent align="end">
                                          {canEditRoles && (
                                              <DropdownMenuItem
                                                  className="cursor-pointer"
                                                  onClick={() => handleEdit(role)}
                                              >
                                                  Edit
                                              </DropdownMenuItem>
                                          )}

                                          {canDeleteRoles && (
                                              <DropdownMenuItem
                                                  className="cursor-pointer"
                                                  variant="destructive"
                                                  onClick={() => void handleDelete(role.id)}
                                              >
                                                  Delete
                                              </DropdownMenuItem>
                                          )}
                                      </DropdownMenuContent>
                                  </DropdownMenu>
                              );
                          },
                      } satisfies ColumnDef<Role>,
                  ]
                : []),
        ],
        [canEditRoles, canDeleteRoles, deletingRoleId, handleDelete, handleEdit],
    );

    // ─────────────────────────────────────────
    // TanStack Table
    // ─────────────────────────────────────────
    // eslint-disable-next-line react-hooks/incompatible-library
    const table = useReactTable({
        data: roles,
        columns,
        state: {
            sorting,
        },
        onSortingChange: setSorting,
        getCoreRowModel: getCoreRowModel(),
        getSortedRowModel: getSortedRowModel(),
        getPaginationRowModel: getPaginationRowModel(),
        initialState: {
            pagination: {
                pageIndex: 0,
                pageSize: 10,
            },
        },
    });

    const handlePageSizeChange = (value: string) => {
        const nextPageSize = Number(value);

        setPageSize(nextPageSize);
        table.setPageSize(nextPageSize);
    };

    // ─────────────────────────────────────────
    // Permission Guard
    // ─────────────────────────────────────────

    if (!canViewRoles) {
        return <div>You don't have permission to view roles.</div>;
    }

    // ─────────────────────────────────────────
    // UI
    // ─────────────────────────────────────────

    return (
        <div className="flex flex-col gap-4">
            {/* HEADER */}

            <div className="flex items-center justify-end gap-3">
                {isSuperAdmin && (
                    <div className="w-full">
                        <CompanySelector
                            selectedCompanyId={selectedCompanyId}
                            onCompanyChange={handleCompanyChange}
                        />
                    </div>
                )}

                {canCreateRoles && (
                    <Button
                        className="cursor-pointer"
                        variant="add"
                        size="sm"
                        onClick={() => {
                            handleClose();
                            setOpen(true);
                        }}
                    >
                        <PlusIcon className="mr-2 h-4 w-4" />
                        Add Role
                    </Button>
                )}
            </div>

            {/* CREATE / EDIT DIALOG */}

            <Dialog
                open={open}
                onOpenChange={(value) => {
                    if (!value) {
                        handleClose();
                    } else {
                        setOpen(true);
                    }
                }}
            >
                <DialogContent className="max-h-[85vh] max-w-5xl overflow-y-auto">
                    <DialogHeader>
                        <DialogTitle>{editRole ? "Edit Role" : "Create Role"}</DialogTitle>

                        <DialogDescription>
                            Configure role details and module permissions.
                        </DialogDescription>
                    </DialogHeader>

                    <div className="flex flex-col gap-4">
                        {/* NAME AND DESCRIPTION */}

                        <div className="flex gap-3">
                            <div className="flex-1">
                                <Label htmlFor="name">
                                    Role Name <span className="text-destructive">*</span>
                                </Label>

                                <Input
                                    id="name"
                                    placeholder="e.g. HR Manager"
                                    value={form.name}
                                    onChange={(event) => handleChange("name", event.target.value)}
                                />

                                {errors.name && (
                                    <p className="mt-1 text-sm text-red-600">{errors.name}</p>
                                )}
                            </div>

                            <div className="flex-1">
                                <Label htmlFor="description">Description</Label>

                                <Input
                                    id="description"
                                    placeholder="Role description"
                                    value={form.description}
                                    onChange={(event) =>
                                        handleChange("description", event.target.value)
                                    }
                                />

                                {errors.description && (
                                    <p className="mt-1 text-sm text-red-600">
                                        {errors.description}
                                    </p>
                                )}
                            </div>
                        </div>

                        {/* DATA SCOPE */}

                        <div className="flex items-center justify-between gap-3 rounded-md border p-3">
                            <div>
                                <Label>Data Scope</Label>
                                <p className="mt-1 text-xs text-muted-foreground">
                                    Apply the selected data scope to all modules.
                                </p>
                            </div>

                            <Select
                                value={selectedDataScope}
                                onValueChange={(value) =>
                                    handleDataScopeChange(value as Permission["dataScope"])
                                }
                            >
                                <SelectTrigger className="h-9 w-44">
                                    <SelectValue placeholder="Select Data Scope" />
                                </SelectTrigger>

                                <SelectContent>
                                    {DATA_SCOPE_OPTIONS.map((option) => (
                                        <SelectItem key={option.value} value={option.value}>
                                            {option.label}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>

                        {/* PERMISSIONS TABLE */}

                        <div className="overflow-x-auto rounded-lg border">
                            <Table>
                                <TableHeader className="bg-muted">
                                    <TableRow>
                                        <TableHead className="min-w-48">Module</TableHead>
                                        <TableHead className="text-center">View</TableHead>
                                        <TableHead className="text-center">Create</TableHead>
                                        <TableHead className="text-center">Edit</TableHead>
                                        <TableHead className="text-center">Delete</TableHead>
                                    </TableRow>
                                </TableHeader>

                                <TableBody>
                                    {modules.map((mod) => {
                                        const permission = permissions.find(
                                            (item) => item.moduleId === mod.id,
                                        );

                                        return (
                                            <TableRow key={mod.id}>
                                                <TableCell className="font-medium">
                                                    {mod.parentId ? (
                                                        <span className="pl-4 text-muted-foreground">
                                                            ↳ {mod.displayName}
                                                        </span>
                                                    ) : (
                                                        mod.displayName
                                                    )}
                                                </TableCell>

                                                <TableCell className="text-center">
                                                    <Checkbox
                                                        checked={permission?.canView ?? false}
                                                        onCheckedChange={() =>
                                                            togglePermission(mod.id, "canView")
                                                        }
                                                    />
                                                </TableCell>

                                                <TableCell className="text-center">
                                                    <Checkbox
                                                        checked={permission?.canCreate ?? false}
                                                        onCheckedChange={() =>
                                                            togglePermission(mod.id, "canCreate")
                                                        }
                                                    />
                                                </TableCell>

                                                <TableCell className="text-center">
                                                    <Checkbox
                                                        checked={permission?.canEdit ?? false}
                                                        onCheckedChange={() =>
                                                            togglePermission(mod.id, "canEdit")
                                                        }
                                                    />
                                                </TableCell>

                                                <TableCell className="text-center">
                                                    <Checkbox
                                                        checked={permission?.canDelete ?? false}
                                                        onCheckedChange={() =>
                                                            togglePermission(mod.id, "canDelete")
                                                        }
                                                    />
                                                </TableCell>
                                            </TableRow>
                                        );
                                    })}
                                </TableBody>
                            </Table>

                            {errors.permissions && (
                                <p className="p-2 text-sm text-red-500">{errors.permissions}</p>
                            )}
                        </div>

                        <Button
                            className="cursor-pointer"
                            variant="add"
                            onClick={() => void handleSubmit()}
                            disabled={saving}
                        >
                            {saving ? "Saving..." : editRole ? "Update Role" : "Create Role"}
                        </Button>
                    </div>
                </DialogContent>
            </Dialog>

            {/* ROLES TABLE */}

            <div className="grid w-full grid-cols-1 overflow-x-auto rounded border bg-card">
                <Table>
                    <TableHeader className="bg-muted">
                        {table.getHeaderGroups().map((headerGroup) => (
                            <TableRow key={headerGroup.id}>
                                {headerGroup.headers.map((header) => (
                                    <TableHead
                                        key={header.id}
                                        className={
                                            header.column.id === "actions"
                                                ? "sticky right-0 bg-muted"
                                                : ""
                                        }
                                    >
                                        {header.isPlaceholder ? null : header.column.getCanSort() ? (
                                            <Button
                                                type="button"
                                                variant="ghost"
                                                size="sm"
                                                className="-ml-3 h-8 px-2"
                                                onClick={header.column.getToggleSortingHandler()}
                                            >
                                                {flexRender(
                                                    header.column.columnDef.header,
                                                    header.getContext(),
                                                )}

                                                {header.column.getIsSorted() === "asc" ? (
                                                    <ArrowUp className="ml-1 h-3.5 w-3.5" />
                                                ) : header.column.getIsSorted() === "desc" ? (
                                                    <ArrowDown className="ml-1 h-3.5 w-3.5" />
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
                                ))}
                            </TableRow>
                        ))}
                    </TableHeader>

                    <TableBody>
                        {rolesLoading ? (
                            <TableRow>
                                <TableCell
                                    colSpan={columns.length}
                                    className="py-8 text-center text-muted-foreground"
                                >
                                    Loading roles...
                                </TableCell>
                            </TableRow>
                        ) : table.getRowModel().rows.length > 0 ? (
                            table.getRowModel().rows.map((row) => (
                                <TableRow key={row.id}>
                                    {row.getVisibleCells().map((cell) => (
                                        <TableCell
                                            key={cell.id}
                                            className={
                                                cell.column.id === "actions"
                                                    ? "sticky right-0 bg-card"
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
                        ) : (
                            <TableRow>
                                <TableCell
                                    colSpan={columns.length}
                                    className="py-8 text-center text-muted-foreground"
                                >
                                    No roles found
                                </TableCell>
                            </TableRow>
                        )}
                    </TableBody>
                </Table>
            </div>

            {/* PAGINATION */}

            {!rolesLoading && roles.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                        <span className="text-xs text-muted-foreground">Rows per page</span>

                        <Select value={String(pageSize)} onValueChange={handlePageSizeChange}>
                            <SelectTrigger className="h-8 w-[75px]">
                                <SelectValue />
                            </SelectTrigger>

                            <SelectContent position="popper">
                                {PAGE_SIZE_OPTIONS.map((size) => (
                                    <SelectItem key={size} value={String(size)}>
                                        {size}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>

                        <span className="text-xs text-muted-foreground">
                            Showing {table.getState().pagination.pageIndex * pageSize + 1}–
                            {Math.min(
                                (table.getState().pagination.pageIndex + 1) * pageSize,
                                roles.length,
                            )}{" "}
                            of {roles.length}
                        </span>
                    </div>

                    <div className="flex items-center gap-2">
                        <span className="text-xs text-muted-foreground">
                            Page {table.getState().pagination.pageIndex + 1} of{" "}
                            {table.getPageCount()}
                        </span>

                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="h-8"
                            onClick={() => table.previousPage()}
                            disabled={!table.getCanPreviousPage()}
                        >
                            Previous
                        </Button>

                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="h-8"
                            onClick={() => table.nextPage()}
                            disabled={!table.getCanNextPage()}
                        >
                            Next
                        </Button>
                    </div>
                </div>
            )}
        </div>
    );
};

export default Roles;
