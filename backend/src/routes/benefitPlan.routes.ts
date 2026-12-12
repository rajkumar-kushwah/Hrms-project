
import { Router } from "express";

import { protect } from "../middleware/auth.middleware.js";
import { authorize } from "../middleware/role.middleware.js";
import { validate } from "../middleware/validation.middleware.js";

import { MODULES } from "../utilis/moduleUtils.js";

import {
    createBenefitPlan,
    getBenefitPlans,
    getBenefitPlanById,
    updateBenefitPlan,
    updateBenefitPlanStatus,
    deleteBenefitPlan,
} from "../controllers/benefitPlan.controller.js";

import {
    createBenefitPlanSchema,
    getBenefitPlansSchema,
    updateBenefitPlanSchema,
    benefitPlanIdSchema,
    updateBenefitPlanStatusSchema,
} from "../validations/benefitPlan.validation.js";

const router = Router();

// GET ALL PLANS
router.get(
    "/",
    protect,
    authorize(MODULES.BENEFIT_PLANS, "canView"),
    validate(getBenefitPlansSchema, "query"),
    getBenefitPlans,
);

// CREATE PLAN
router.post(
    "/",
    protect,
    authorize(MODULES.BENEFIT_PLANS, "canCreate"),
    validate(createBenefitPlanSchema),
    createBenefitPlan,
);

// GET PLAN BY ID
router.get(
    "/:id",
    protect,
    authorize(MODULES.BENEFIT_PLANS, "canView"),
    validate(benefitPlanIdSchema, "params"),
    getBenefitPlanById,
);

// UPDATE PLAN
router.put(
    "/:id",
    protect,
    authorize(MODULES.BENEFIT_PLANS, "canEdit"),
    validate(benefitPlanIdSchema, "params"),
    validate(updateBenefitPlanSchema),
    updateBenefitPlan,
);

// UPDATE PLAN STATUS
router.patch(
    "/:id/status",
    protect,
    authorize(MODULES.BENEFIT_PLANS, "canEdit"),
    validate(benefitPlanIdSchema, "params"),
    validate(updateBenefitPlanStatusSchema),
    updateBenefitPlanStatus,
);

// DELETE PLAN
router.delete(
    "/:id",
    protect,
    authorize(MODULES.BENEFIT_PLANS, "canDelete"),
    validate(benefitPlanIdSchema, "params"),
    deleteBenefitPlan,
);

export default router;
