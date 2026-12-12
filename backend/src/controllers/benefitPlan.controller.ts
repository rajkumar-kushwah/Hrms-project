import type { Request, Response } from "express";
import createHttpError from "http-errors";

import { getCompanyId } from "../utilis/roleUtils.js";
import {
    benefitPlanIdSchema,
    createBenefitPlanSchema,
    getBenefitPlansSchema,
    updateBenefitPlanSchema,
    updateBenefitPlanStatusSchema,
} from "../validations/benefitPlan.validation.js";
import {
    createBenefitPlanService,
    deleteBenefitPlanService,
    getBenefitPlanByIdService,
    getBenefitPlansService,
    updateBenefitPlanService,
    updateBenefitPlanStatusService,
} from "../services/benefitPlan.service.js";

const companyId = (req: Request) => {
    const id = getCompanyId(req);
    if (!id) throw createHttpError(403, "Please select a company first");
    return id;
};

const idParam = (req: Request) => benefitPlanIdSchema.parse(req.params).id;

export const createBenefitPlan = async (req: Request, res: Response) => {
    const data = createBenefitPlanSchema.parse(req.body);
    const plan = await createBenefitPlanService(companyId(req), data);

    res.status(201).json({ success: true, message: "Benefit plan created successfully", data: plan });
};

export const getBenefitPlans = async (req: Request, res: Response) => {
    const filters = getBenefitPlansSchema.parse(req.query);
    const result = await getBenefitPlansService(companyId(req), filters);

    res.json({ success: true, ...result });
};

export const getBenefitPlanById = async (req: Request, res: Response) => {
    const plan = await getBenefitPlanByIdService(companyId(req), idParam(req));

    res.json({ success: true, data: plan });
};

export const updateBenefitPlan = async (req: Request, res: Response) => {
    const data = updateBenefitPlanSchema.parse(req.body);
    const plan = await updateBenefitPlanService(companyId(req), idParam(req), data);

    res.json({ success: true, message: "Benefit plan updated successfully", data: plan });
};

export const updateBenefitPlanStatus = async (req: Request, res: Response) => {
    const { isActive } = updateBenefitPlanStatusSchema.parse(req.body);
    const plan = await updateBenefitPlanStatusService(companyId(req), idParam(req), isActive);

    res.json({
        success: true,
        message: `Benefit plan ${isActive ? "activated" : "deactivated"} successfully`,
        data: plan,
    });
};

export const deleteBenefitPlan = async (req: Request, res: Response) => {
    await deleteBenefitPlanService(companyId(req), idParam(req));

    res.json({ success: true, message: "Benefit plan deleted successfully" });
};