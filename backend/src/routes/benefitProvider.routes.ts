
import { Router } from "express";

import {
    createProvider,
    listProviders,
    getProvider,
    updateProvider,
    updateProviderStatus,
    deleteProvider,
} from "../controllers/benefitProvider.controller.js";

import { protect } from "../middleware/auth.middleware.js";
import { authorize } from "../middleware/role.middleware.js";
import { validate } from "../middleware/validation.middleware.js";

import {
    createBenefitProviderSchema,
    benefitProviderIdSchema,
    getBenefitProvidersSchema,
    updateBenefitProviderSchema,
    updateBenefitProviderStatusSchema,
} from "../validations/benefitProvider.validation.js";

import { MODULES } from "../utilis/moduleUtils.js";

const router = Router();

const MODULE = MODULES.BENEFIT_PROVIDERS;

// Get all providers
router.get(
    "/",
    protect,
    authorize(MODULE, "canView"),
    validate(getBenefitProvidersSchema, "query"),
    listProviders,
);

// Get provider by ID
router.get(
    "/:id",
    protect,
    authorize(MODULE, "canView"),
    validate(benefitProviderIdSchema, "params"),
    getProvider,
);

// Create provider
router.post(
    "/",
    protect,
    authorize(MODULE, "canCreate"),
    validate(createBenefitProviderSchema),
    createProvider,
);

// Update provider
router.patch(
    "/:id",
    protect,
    authorize(MODULE, "canEdit"),
    validate(benefitProviderIdSchema, "params"),
    validate(updateBenefitProviderSchema),
    updateProvider,
);

// Update provider status
router.patch(
    "/:id/status",
    protect,
    authorize(MODULE, "canEdit"),
    validate(benefitProviderIdSchema, "params"),
    validate(updateBenefitProviderStatusSchema),
    updateProviderStatus,
);

// Delete provider
router.delete(
    "/:id",
    protect,
    authorize(MODULE, "canDelete"),
    validate(benefitProviderIdSchema, "params"),
    deleteProvider,
);

export default router;
