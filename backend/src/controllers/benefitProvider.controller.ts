
import type { Request, Response } from "express";
import createHttpError from "http-errors";

import {
    benefitProviderIdSchema,
    createBenefitProviderSchema,
    getBenefitProvidersSchema,
    updateBenefitProviderSchema,
    updateBenefitProviderStatusSchema,
} from "../validations/benefitProvider.validation.js";

import {
    createBenefitProviderService,
    deleteBenefitProviderService,
    getBenefitProviderByIdService,
    getBenefitProvidersService,
    updateBenefitProviderService,
    updateBenefitProviderStatusService,
} from "../services/benefitProvider.service.js";

import { getCompanyId } from "../utilis/roleUtils.js";

const getCurrentCompanyId = (req: Request): string => {
    const companyId = getCompanyId(req);

    if (!companyId) {
        throw createHttpError(
            403,
            "Please select a company before accessing benefit providers.",
        );
    }

    return companyId;
};

const getId = (req: Request): string =>
    benefitProviderIdSchema.parse(req.params).id;

export const createProvider = async (req: Request, res: Response) => {
    const companyId = getCurrentCompanyId(req);
    const data = createBenefitProviderSchema.parse(req.body);

    const provider = await createBenefitProviderService(companyId, data);

    res.status(201).json({
        success: true,
        message: "Benefit provider created successfully",
        data: provider,
    });
};

export const listProviders = async (req: Request, res: Response) => {
    const companyId = getCurrentCompanyId(req);
    const filters = getBenefitProvidersSchema.parse(req.query);

    const result = await getBenefitProvidersService(companyId, filters);

    res.status(200).json({
        success: true,
        ...result,
    });
};

export const getProvider = async (req: Request, res: Response) => {
    const companyId = getCurrentCompanyId(req);
    const id = getId(req);

    const provider = await getBenefitProviderByIdService(companyId, id);

    res.status(200).json({
        success: true,
        data: provider,
    });
};

export const updateProvider = async (req: Request, res: Response) => {
    const companyId = getCurrentCompanyId(req);
    const id = getId(req);
    const data = updateBenefitProviderSchema.parse(req.body);

    const provider = await updateBenefitProviderService(companyId, id, data);

    res.status(200).json({
        success: true,
        message: "Benefit provider updated successfully",
        data: provider,
    });
};

export const updateProviderStatus = async (
    req: Request,
    res: Response,
) => {
    const companyId = getCurrentCompanyId(req);
    const id = getId(req);
    const { isActive } = updateBenefitProviderStatusSchema.parse(req.body);

    const provider = await updateBenefitProviderStatusService(
        companyId,
        id,
        isActive,
    );

    res.status(200).json({
        success: true,
        message: `Benefit provider ${isActive ? "activated" : "deactivated"} successfully`,
        data: provider,
    });
};

export const deleteProvider = async (req: Request, res: Response) => {
    const companyId = getCurrentCompanyId(req);
    const id = getId(req);

    await deleteBenefitProviderService(companyId, id);

    res.status(200).json({
        success: true,
        message: "Benefit provider deleted successfully",
    });
};
