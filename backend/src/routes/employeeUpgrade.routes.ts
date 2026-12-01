import { Router } from "express";

import {
    createUpgradeRequest,
    createCorrectionRequest,
    getUpgradeRequests,
    getUpgradeRequestById,
    actOnUpgradeRequest,
    resubmitUpgradeRequest,
    getEmployeeUpgradeHistory,
    revokeUpgradeApproval,
} from "../controllers/employeeUpgrade.controller.js";

import { protect } from "../middleware/auth.middleware.js";
import { authorize } from "../middleware/role.middleware.js";
import { MODULES } from "../utilis/moduleUtils.js";

const router = Router();

// Dashboard list
// Controller handles dashboard / approval PBAC separately.
router.get(
    "/",
    protect,
    getUpgradeRequests,
);

// Create normal upgrade request
router.post(
    "/",
    protect,
    authorize(MODULES.UPGRADE_DASHBOARD, "canCreate"),
    createUpgradeRequest,
);

// Create correction against an APPLIED upgrade
router.post(
    "/:id/correction",
    protect,
    authorize(MODULES.UPGRADE_DASHBOARD, "canCreate"),
    createCorrectionRequest,
);

// Employee upgrade history
router.get(
    "/history",
    protect,
    authorize(MODULES.UPGRADE_DASHBOARD, "canView"),
    getEmployeeUpgradeHistory,
);

// Single request
// Controller handles dashboard / approval PBAC separately.
router.get(
    "/:id",
    protect,
    getUpgradeRequestById,
);

// Approval action
router.post(
    "/:id/action",
    protect,
    authorize(MODULES.UPGRADE_APPROVALS, "canEdit"),
    actOnUpgradeRequest,
);

// Resubmit sent-back request
router.put(
    "/:id/resubmit",
    protect,
    authorize(MODULES.UPGRADE_DASHBOARD, "canEdit"),
    resubmitUpgradeRequest,
);

// Revoke approved but unapplied request
router.post(
    "/:id/revoke",
    protect,
    authorize(MODULES.UPGRADE_APPROVALS, "canEdit"),
    revokeUpgradeApproval,
);

export default router;