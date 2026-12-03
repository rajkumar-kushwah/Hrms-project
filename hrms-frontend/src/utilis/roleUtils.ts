// ─────────────────────────────────────────────────────────────
// 1. Interfaces & Types (Single Source of Truth)
// ─────────────────────────────────────────────────────────────

export interface ModulePermission {
    module: {
        name: string;
    };
    canView: boolean;
    canCreate: boolean;
    canEdit: boolean;
    canDelete: boolean;
}

export interface RoleObject {
    name?: string | null;
    isGlobalAdmin?: boolean;
    permissions?: ModulePermission[];
}

export interface UserObject {
    name?: string | null;
    role?: RoleObject | null;
    companyId?: string | number | null;

    createdByUser?: {
        name?: string | null;
        role?: RoleObject | null;
    } | null;

    [key: string]: unknown;
}
export type RoleInput =
    string | RoleObject | UserObject | { role?: RoleObject | null } | null | undefined;

// ─────────────────────────────────────────────
// Normalize Name / String Helper
// ─────────────────────────────────────────────

export const normalizeRole = (role?: string | null): string => {
    return role?.trim().toLowerCase().replace(/\s+/g, "_").replace(/_+/g, "_") ?? "";
};

// ─────────────────────────────────────────────
// Get Role Object & Name Helpers
// ─────────────────────────────────────────────

export const getRoleObject = (input: RoleInput): RoleObject | null => {
    if (!input) return null;
    if (typeof input === "string") return { name: input };
    if ("role" in input && input.role) return input.role;
    if ("name" in input || "permissions" in input || "isGlobalAdmin" in input) {
        return input as RoleObject;
    }
    return null;
};

export const getRoleName = (input: RoleInput): string => {
    if (typeof input === "string") {
        return normalizeRole(input);
    }
    const roleObj = getRoleObject(input);
    return normalizeRole(roleObj?.name);
};

// ─────────────────────────────────────────────
// Dynamic Role Checks (Purely Based on Flags & Scope)
// ─────────────────────────────────────────────

// Global Super Admin check: Jo system level par hai (jiska companyId null/undefined hai ya isGlobalAdmin true hai)
export const isSuperAdminRole = (input: RoleInput): boolean => {
    if (!input) return false;

    if (typeof input === "string") {
        const roleName = normalizeRole(input);
        return roleName === "super_admin" || roleName === "superadmin";
    }

    const roleObj = getRoleObject(input);

    if (!roleObj) return false;

    // Explicit trusted system flag
    if (roleObj.isGlobalAdmin === true) return true;

    const roleName = normalizeRole(roleObj.name);

    return (
        (roleName === "super_admin" || roleName === "superadmin") &&
        "companyId" in input &&
        input.companyId === null
    );
};

// Company Admin check: Jo kisi company ke andar admin hai (jiske paas companyId hai aur roles ya company modules ki permissions hain)
export const isCompanyAdminRole = (input: RoleInput): boolean => {
    if (isSuperAdminRole(input)) return true;

    // Hardcoded naam check karne ke bajaye, permissions ke base par company management check kar lo
    return (
        getUserModulePermission(input, "roles", "canView") ||
        getUserModulePermission(input, "company", "canView")
    );
};

export const isAdminRole = (input: RoleInput): boolean => {
    return isSuperAdminRole(input) || isCompanyAdminRole(input);
};

export const isEmployeeRole = (input: RoleInput): boolean => {
    return !isAdminRole(input);
};

// get company name profile me
export const getCreatedByRole = (
    user: { createdByUser?: { id: string; name: string } | null } | null | undefined,
): string => {
    return user?.createdByUser ? "Created By" : "—";
};

// ─────────────────────────────────────────────
// Formatting & User Info Helpers (Purely Dynamic)
// ─────────────────────────────────────────────

export const formatRole = (input: RoleInput, fallback = "—"): string => {
    const roleObj = getRoleObject(input);
    const rawName = roleObj?.name?.trim();

    if (!rawName) return fallback;

    // Database se jo bhi naam aaye (jaise "Admin", "HR Manager", "Custom Role"),
    // use automatically clean karke Capitalize kar dega bina kisi switch case ke.
    return rawName
        .replace(/_/g, " ")
        .split(" ")
        .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
        .join(" ");
};

export const getRoleRawName = (input: RoleInput): string => {
    const roleObj = getRoleObject(input);
    return roleObj?.name?.trim() ?? "";
};

export const getUserName = (
    user:
        | {
              name?: string | null;
          }
        | null
        | undefined,
    fallback = "User",
): string => {
    return user?.name?.trim() || fallback;
};

export const getUserRole = (
    user:
        | {
              role?: { name?: string | null } | null;
          }
        | null
        | undefined,
): string => {
    return normalizeRole(user?.role?.name);
};

// ─────────────────────────────────────────────────────────────
// Universal Dynamic Module Permission Check
// ─────────────────────────────────────────────────────────────

// export const getUserModulePermission = (
//     user: RoleInput,
//     moduleName: string,
//     action: "canView" | "canCreate" | "canEdit" | "canDelete"
// ): boolean => {
//     const roleObj = getRoleObject(user);
//     const permissions = roleObj?.permissions;

//     if (!Array.isArray(permissions)) {
//         return false;
//     }

//     const targetModule = moduleName.trim().toLowerCase();

//     const modulePermission = permissions.find(
//         (permission) =>
//             permission?.module?.name?.trim().toLowerCase() === targetModule
//     );

//     return modulePermission?.[action] === true;
// };

export const getUserModulePermission = (
    user: RoleInput,
    moduleName: string,
    action: "canView" | "canCreate" | "canEdit" | "canDelete",
): boolean => {
    const roleObj = getRoleObject(user);
    const permissions = roleObj?.permissions;

    if (!Array.isArray(permissions)) {
        return false;
    }

    const targetModule = moduleName.trim().toLowerCase();

    return permissions.some(
        (permission) =>
            permission?.module?.name?.trim().toLowerCase() === targetModule &&
            permission[action] === true,
    );
};

// ============================================
// Universal Page / Module Permission Helpers
// ============================================

export const canViewModule = (user: RoleInput, moduleName: string): boolean => {
    return getUserModulePermission(user, moduleName, "canView");
};

export const canCreateInModule = (user: RoleInput, moduleName: string): boolean => {
    return getUserModulePermission(user, moduleName, "canCreate");
};

export const canEditInModule = (user: RoleInput, moduleName: string): boolean => {
    return getUserModulePermission(user, moduleName, "canEdit");
};

export const canDeleteInModule = (user: RoleInput, moduleName: string): boolean => {
    return getUserModulePermission(user, moduleName, "canDelete");
};

export const canModifyModule = (user: RoleInput, moduleName: string): boolean => {
    return (
        getUserModulePermission(user, moduleName, "canCreate") ||
        getUserModulePermission(user, moduleName, "canEdit") ||
        getUserModulePermission(user, moduleName, "canDelete")
    );
};
