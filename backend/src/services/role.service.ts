
import { prisma } from "../config/db.js";
import { DataScope } from "@prisma/client";

// ======================================================
// TYPES
// ======================================================

type RolePermissionInput = {
    moduleId: number;
    canView: boolean;
    canCreate: boolean;
    canEdit: boolean;
    canDelete: boolean;
    dataScope: DataScope;
};

type CreateRoleInput = {
    name: string;
    description?: string;
    permissions: RolePermissionInput[];
};

// ======================================================
// GET COMPANY ROLES
// ======================================================

export const getCompanyRoles = async (
    companyId: string | null,
    userRoleId: number,
    isSuperAdmin: boolean,
    canViewAllRoles: boolean
) => {
    let where;

    if (isSuperAdmin) {
        // No company selected => global roles
        // Company selected => selected company's roles
        where = { companyId };
    } else if (canViewAllRoles) {
        where = { companyId };
    } else {
        where = {
            id: userRoleId,
            companyId,
        };
    }

    return prisma.role.findMany({
        where,
        include: {
            permissions: {
                include: {
                    module: true,
                },
            },
            _count: {
                select: {
                    user: true,
                },
            },
            company: {
                select: {
                    id: true,
                    name: true,
                },
            },
        },
        orderBy: {
            id: "asc",
        },
    });
};

// ======================================================
// CREATE ROLE
// ======================================================

export const createRole = async (
    companyId: string | null,
    data: {
        name: string;
        description?: string;
        permissions: {
            moduleId: number;
            canView: boolean;
            canCreate: boolean;
            canEdit: boolean;
            canDelete: boolean;
            dataScope: DataScope;
        }[];
    }
) => {
    const name = data.name?.trim();

    if (!name) {
        throw new Error("Role name is required");
    }

    if (name.length > 100) {
        throw new Error("Role name cannot exceed 100 characters");
    }

    const existing = await prisma.role.findFirst({
        where: {
            name: {
                equals: name,
                mode: "insensitive",
            },
            companyId,
        },
        select: {
            id: true,
            name: true,
        },
    });

    if (existing) {
        throw new Error(
            `Role "${existing.name}" already exists in this scope`
        );
    }

    const allModules = await prisma.module.findMany({
        where: {
            isActive: true,
        },
        select: {
            id: true,
        },
    });

    const activeModuleIds = new Set(
        allModules.map((module) => module.id)
    );

    const submittedModuleIds = new Set(
        data.permissions.map((permission) => permission.moduleId)
    );

    if (
        submittedModuleIds.size !== data.permissions.length ||
        data.permissions.some(
            (permission) => !activeModuleIds.has(permission.moduleId)
        )
    ) {
        throw new Error("Invalid or duplicate module permissions");
    }

    return prisma.$transaction(async (tx) => {
        const role = await tx.role.create({
            data: {
                name,
                description: data.description?.trim() || null,
                isActive: true,
                companyId,
            },
        });

        if (data.permissions.length > 0) {
            await tx.permission.createMany({
                data: data.permissions.map((permission) => ({
                    roleId: role.id,
                    moduleId: permission.moduleId,
                    companyId,
                    canView: permission.canView,
                    canCreate: permission.canCreate,
                    canEdit: permission.canEdit,
                    canDelete: permission.canDelete,
                    dataScope: permission.dataScope,
                })),
            });
        }

        return tx.role.findUnique({
            where: {
                id: role.id,
            },
            include: {
                permissions: {
                    include: {
                        module: true,
                    },
                },
                company: {
                    select: {
                        id: true,
                        name: true,
                    },
                },
                _count: {
                    select: {
                        user: true,
                    },
                },
            },
        });
    });
};

// ======================================================
// GET ROLE PERMISSIONS
// ======================================================

export const getRolePermissions = async (
    roleId: number,
    companyId: string | null
) => {
    const role = await prisma.role.findFirst({
        where: {
            id: roleId,
            companyId,
        },
        include: {
            permissions: {
                include: {
                    module: {
                        include: {
                            children: true,
                        },
                    },
                },
                orderBy: {
                    moduleId: "asc",
                },
            },
        },
    });

    if (!role) {
        throw new Error("Role not found");
    }

    return role;
};

// ======================================================
// UPDATE ROLE PERMISSIONS
// ======================================================


export const updateRolePermissions = async (
    roleId: number,
    companyId: string | null,
    roleName: string,
    permissions: RolePermissionInput[],
    description?: string
) => {
    const trimmedRoleName = roleName.trim();

    if (!trimmedRoleName) {
        throw new Error("Role name is required");
    }

    if (trimmedRoleName.length > 100) {
        throw new Error("Role name cannot exceed 100 characters");
    }

    return prisma.$transaction(async (tx) => {
        // Find role
        const role = await tx.role.findUnique({
            where: { id: roleId },
        });

        if (!role) {
            throw new Error("Role not found");
        }

        // Company validation
        if (
            companyId !== null &&
            role.companyId !== companyId
        ) {
            throw new Error(
                "Access denied - this role doesn't belong to your company"
            );
        }

        const targetCompanyId = role.companyId;

        // Check duplicate role name
        const duplicateRole = await tx.role.findFirst({
            where: {
                id: { not: roleId },
                companyId: targetCompanyId,
                name: {
                    equals: trimmedRoleName,
                    mode: "insensitive",
                },
            },
            select: { id: true },
        });

        if (duplicateRole) {
            throw new Error(
                `Role "${trimmedRoleName}" already exists in this scope`
            );
        }

        // Get active modules
        const allModules = await tx.module.findMany({
            where: { isActive: true },
            select: { id: true },
        });

        // Validate submitted permissions
        const activeModuleIds = new Set(
            allModules.map((module) => module.id)
        );

        const submittedModuleIds = new Set(
            permissions.map((permission) => permission.moduleId)
        );

        if (
            submittedModuleIds.size !== permissions.length ||
            submittedModuleIds.size !== activeModuleIds.size ||
            permissions.some(
                (permission) => !activeModuleIds.has(permission.moduleId)
            )
        ) {
            throw new Error(
                "Please provide valid permissions for all active modules"
            );
        }

        // Update role details
        await tx.role.update({
            where: { id: roleId },
            data: {
                name: trimmedRoleName,
                ...(description !== undefined && {
                    description: description.trim() || null,
                }),
            },
        });

        // Map existing permissions
        const existingPermissions = await tx.permission.findMany({
            where: {
                roleId,
                companyId: targetCompanyId,
            },
        });

        const existingPermissionMap = new Map(
            existingPermissions.map((permission) => [
                permission.moduleId,
                permission,
            ])
        );

        // Update or create permissions
        for (const permission of permissions) {
            const existingPermission = existingPermissionMap.get(
                permission.moduleId
            );

            const permissionData = {
                canView: permission.canView,
                canCreate: permission.canCreate,
                canEdit: permission.canEdit,
                canDelete: permission.canDelete,
                dataScope: permission.dataScope,
            };

            if (existingPermission) {
                await tx.permission.update({
                    where: {
                        id: existingPermission.id,
                    },
                    data: permissionData,
                });
            } else {
                await tx.permission.create({
                    data: {
                        roleId,
                        moduleId: permission.moduleId,
                        companyId: targetCompanyId,
                        ...permissionData,
                    },
                });
            }
        }

        return tx.role.findUnique({
            where: { id: roleId },
            include: {
                permissions: {
                    include: {
                        module: {
                            include: {
                                children: true,
                            },
                        },
                    },
                    orderBy: {
                        moduleId: "asc",
                    },
                },
            },
        });
    });
};


// ======================================================
// DELETE ROLE
// ======================================================

export const deleteRole = async (
    roleId: number,
    companyId: string | null
) => {
    return prisma.$transaction(async (tx) => {
        const role = await tx.role.findFirst({
            where: {
                id: roleId,
                companyId,
            },
        });

        if (!role) {
            throw new Error("Role not found");
        }

        if (role.isSystemRole) {
            throw new Error("System roles cannot be deleted");
        }

        await tx.permission.deleteMany({
            where: {
                roleId,
                companyId,
            },
        });

        await tx.role.delete({
            where: {
                id: roleId,
            },
        });

        return {
            message: "Role deleted successfully",
        };
    });
};
