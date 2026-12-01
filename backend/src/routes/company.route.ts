
import express from "express";

import {
    createCompany,
    getAllCompanies,
    getCompanyById,
    updateCompany,
    assignCompanyAdmin,
    getMyCompany,
    permanentDeleteCompany,
    deactivateCompany,
    activateCompany,
} from "../controllers/company.controller.js";

import { protect } from "../middleware/auth.middleware.js";

import {
    authorize,
    checkSuperAdmin,
} from "../middleware/role.middleware.js";

import { validate } from "../middleware/validation.middleware.js";

import {
    createCompanySchema,
    updateCompanySchema,
    assignAdminSchema,
    companyIdSchema,
} from "../validations/company.validator.js";

import { MODULES } from "../utilis/moduleUtils.js";

const router = express.Router();

// Logged-in user's own company
router.get(
    "/me",
    protect,
    getMyCompany,
);

// Create company
router.post(
    "/",
    protect,
    checkSuperAdmin,
    authorize(MODULES.COMPANY, "canCreate"),
    validate(createCompanySchema),
    createCompany,
);

// Get companies
router.get(
    "/",
    protect,
    checkSuperAdmin,
    authorize(MODULES.COMPANY, "canView"),
    getAllCompanies,
);

// Get company by ID
router.get(
    "/:id",
    protect,
    checkSuperAdmin,
    authorize(MODULES.COMPANY, "canView"),
    validate(companyIdSchema, "params"),
    getCompanyById,
);

// Update company
router.put(
    "/:id",
    protect,
    checkSuperAdmin,
    authorize(MODULES.COMPANY, "canEdit"),
    validate(companyIdSchema, "params"),
    validate(updateCompanySchema),
    updateCompany,
);

// Deactivate company
router.delete(
    "/:id",
    protect,
    checkSuperAdmin,
    authorize(MODULES.COMPANY, "canDelete"),
    validate(companyIdSchema, "params"),
    deactivateCompany,
);

// Permanent delete - platform-level action
router.delete(
    "/:id/permanent",
    protect,
    checkSuperAdmin,
    validate(companyIdSchema, "params"),
    permanentDeleteCompany,
);

// Activate company - platform-level action
router.patch(
    "/:id/activate",
    protect,
    checkSuperAdmin,
    validate(companyIdSchema, "params"),
    activateCompany,
);

// Assign Company Admin
router.post(
    "/:id/assign-admin",
    protect,
    checkSuperAdmin,
    authorize(MODULES.COMPANY, "canCreate"),
    validate(companyIdSchema, "params"),
    validate(assignAdminSchema),
    assignCompanyAdmin,
);

export default router;
