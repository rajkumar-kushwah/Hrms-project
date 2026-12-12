
import { Router } from "express";

import { protect } from "../middleware/auth.middleware.js";
import { authorize } from "../middleware/role.middleware.js";
import { validate } from "../middleware/validation.middleware.js";

import { MODULES } from "../utilis/moduleUtils.js";

import {
    createBenefitEnrollment,
    getBenefitEnrollments,
    getBenefitEnrollmentById,
    updateBenefitEnrollment,
    reviewBenefitEnrollment,
    cancelBenefitEnrollment,
    deleteBenefitEnrollment,
} from "../controllers/benefitEnrollment.controller.js";

import {
    createBenefitEnrollmentSchema,
    getBenefitEnrollmentsSchema,
    updateBenefitEnrollmentSchema,
    benefitEnrollmentIdSchema,
    reviewBenefitEnrollmentSchema,
    cancelBenefitEnrollmentSchema,
} from "../validations/benefitEnrollment.validation.js";

const router = Router();

// GET ALL ENROLLMENTS
router.get(
    "/",
    protect,
    authorize(MODULES.BENEFIT_ENROLLMENTS, "canView"),
    validate(getBenefitEnrollmentsSchema, "query"),
    getBenefitEnrollments,
);

// CREATE ENROLLMENT
router.post(
    "/",
    protect,
    authorize(MODULES.BENEFIT_ENROLLMENTS, "canCreate"),
    validate(createBenefitEnrollmentSchema),
    createBenefitEnrollment,
);

// GET ENROLLMENT BY ID
router.get(
    "/:id",
    protect,
    authorize(MODULES.BENEFIT_ENROLLMENTS, "canView"),
    validate(benefitEnrollmentIdSchema, "params"),
    getBenefitEnrollmentById,
);

// UPDATE ENROLLMENT
router.put(
    "/:id",
    protect,
    authorize(MODULES.BENEFIT_ENROLLMENTS, "canEdit"),
    validate(benefitEnrollmentIdSchema, "params"),
    validate(updateBenefitEnrollmentSchema),
    updateBenefitEnrollment,
);

// APPROVE / REJECT ENROLLMENT
router.patch(
    "/:id/review",
    protect,
    authorize(MODULES.BENEFIT_ENROLLMENTS, "canEdit"),
    validate(benefitEnrollmentIdSchema, "params"),
    validate(reviewBenefitEnrollmentSchema),
    reviewBenefitEnrollment,
);

// CANCEL ENROLLMENT
router.patch(
    "/:id/cancel",
    protect,
    authorize(MODULES.BENEFIT_ENROLLMENTS, "canEdit"),
    validate(benefitEnrollmentIdSchema, "params"),
    validate(cancelBenefitEnrollmentSchema),
    cancelBenefitEnrollment,
);

// DELETE ENROLLMENT
router.delete(
    "/:id",
    protect,
    authorize(MODULES.BENEFIT_ENROLLMENTS, "canDelete"),
    validate(benefitEnrollmentIdSchema, "params"),
    deleteBenefitEnrollment,
);

export default router;
