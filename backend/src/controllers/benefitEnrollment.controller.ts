import type { Request, Response } from "express";
import createHttpError from "http-errors";

import { getCompanyId } from "../utilis/roleUtils.js";
import {
    benefitEnrollmentIdSchema,
    cancelBenefitEnrollmentSchema,
    createBenefitEnrollmentSchema,
    getBenefitEnrollmentsSchema,
    reviewBenefitEnrollmentSchema,
    updateBenefitEnrollmentSchema,
} from "../validations/benefitEnrollment.validation.js";
import {
    cancelBenefitEnrollmentService,
    createBenefitEnrollmentService,
    deleteBenefitEnrollmentService,
    getBenefitEnrollmentByIdService,
    getBenefitEnrollmentsService,
    reviewBenefitEnrollmentService,
    updateBenefitEnrollmentService,
} from "../services/benefitEnrollment.service.js";

const companyId = (req: Request) => {
    const id = getCompanyId(req);
    if (!id) throw createHttpError(403, "Please select a company first");
    return id;
};

const userId = (req: Request) => {
    const id = req.user?.id;
    if (!id) throw createHttpError(401, "Authentication required");
    return id;
};

const idParam = (req: Request) => benefitEnrollmentIdSchema.parse(req.params).id;

export const createBenefitEnrollment = async (req: Request, res: Response) => {
    const data = createBenefitEnrollmentSchema.parse(req.body);
    const enrollment = await createBenefitEnrollmentService(companyId(req), userId(req), data);

    res.status(201).json({
        success: true,
        message: "Benefit enrollment created successfully",
        data: enrollment,
    });
};

export const getBenefitEnrollments = async (req: Request, res: Response) => {
    const filters = getBenefitEnrollmentsSchema.parse(req.query);
    const result = await getBenefitEnrollmentsService(companyId(req), filters);

    res.json({ success: true, ...result });
};

export const getBenefitEnrollmentById = async (req: Request, res: Response) => {
    const enrollment = await getBenefitEnrollmentByIdService(companyId(req), idParam(req));

    res.json({ success: true, data: enrollment });
};

export const updateBenefitEnrollment = async (req: Request, res: Response) => {
    const data = updateBenefitEnrollmentSchema.parse(req.body);
    const enrollment = await updateBenefitEnrollmentService(companyId(req), idParam(req), data);

    res.json({
        success: true,
        message: "Benefit enrollment updated successfully",
        data: enrollment,
    });
};

const reviewMessage = { APPROVE: "approved", REJECT: "rejected" } as const;

export const reviewBenefitEnrollment = async (req: Request, res: Response) => {
    const data = reviewBenefitEnrollmentSchema.parse(req.body);
    const enrollment = await reviewBenefitEnrollmentService(companyId(req), idParam(req), userId(req), data);

    res.json({
        success: true,
        message: `Benefit enrollment ${reviewMessage[data.action]} successfully`,
        data: enrollment,
    });
};

export const cancelBenefitEnrollment = async (req: Request, res: Response) => {
    const { reason } = cancelBenefitEnrollmentSchema.parse(req.body);
    const enrollment = await cancelBenefitEnrollmentService(companyId(req), idParam(req), reason);

    res.json({
        success: true,
        message: "Benefit enrollment cancelled successfully",
        data: enrollment,
    });
};

export const deleteBenefitEnrollment = async (req: Request, res: Response) => {
    await deleteBenefitEnrollmentService(companyId(req), idParam(req));

    res.json({ success: true, message: "Benefit enrollment deleted successfully" });
};