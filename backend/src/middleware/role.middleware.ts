




// import type { NextFunction, Request, Response } from "express";
// import {
//   isSuperAdminRole,
//   hasModulePermission,
// } from "../utilis/roleUtils.js";

// // Module permission check
// export const authorize = (
//   moduleName: string,
//   action: "canView" | "canCreate" | "canEdit" | "canDelete"
// ) => {
//   return (req: Request, res: Response, next: NextFunction) => {
//     try {
//       const user = req.user;

//       if (!user || !user.roleId || !user.role) {
//         return res.status(403).json({
//           success: false,
//           message: "Unauthorized or no role assigned",
//         });
//       }

//       const actionType = action.replace("can", "").toLowerCase() as
//         | "view"
//         | "create"
//         | "edit"
//         | "delete";

//       // Every role, including Super Admin, must have module permission.
//       const allowed = hasModulePermission(user, moduleName, actionType);

//       if (!allowed) {
//         return res.status(403).json({
//           success: false,
//           message: `Access denied for ${moduleName} (${action})`,
//         });
//       }

//       return next();
//     } catch (error) {
//       console.error("Authorization Error:", error);

//       return res.status(500).json({
//         success: false,
//         message: "Permission check error",
//       });
//     }
//   };
// };

// // Identity-specific check.
// // Use only for operations that must be restricted to Super Admin identity,
// // not for ordinary module access.
// export const checkSuperAdmin = (
//   req: Request,
//   res: Response,
//   next: NextFunction
// ) => {
//   if (!isSuperAdminRole(req.user)) {
//     return res.status(403).json({
//       success: false,
//       message: "Only Super Admin can perform this action",
//     });
//   }

//   return next();
// };



import { logger } from "../config/logger.js";
import type { NextFunction, Request, Response } from "express";
import {
    hasModulePermission,
    getCompanyId,
    isSuperAdminRole,
} from "../utilis/roleUtils.js";

type PermissionAction =
    | "canView"
    | "canCreate"
    | "canEdit"
    | "canDelete";

export const authorize = (
    moduleName: string,
    action: PermissionAction,
) => {
    return (
        req: Request,
        res: Response,
        next: NextFunction,
    ) => {
        try {
            const user = req.user;

            if (!user || !user.roleId || !user.role) {
                return res.status(403).json({
                    success: false,
                    message: "Unauthorized or no role assigned",
                });
            }

            const actionType = action.replace(
                "can",
                "",
            ).toLowerCase() as
                | "view"
                | "create"
                | "edit"
                | "delete";

            const companyId = getCompanyId(req);

            const allowed = hasModulePermission(
                user,
                moduleName,
                actionType,
                companyId,
            );

            if (!allowed) {
                return res.status(403).json({
                    success: false,
                    message: `Access denied for ${moduleName} (${action})`,
                });
            }

            return next();
        } catch (error) {
            logger.error({ err: error }, "Authorization failed");

            return res.status(500).json({
                success: false,
                message: "Permission check error",
            });
        }
    };
};

export const checkSuperAdmin = (
    req: Request,
    res: Response,
    next: NextFunction,
) => {
    if (!req.user || !isSuperAdminRole(req.user)) {
        return res.status(403).json({
            success: false,
            message: "Only Super Admin can perform this action",
        });
    }

    return next();
};