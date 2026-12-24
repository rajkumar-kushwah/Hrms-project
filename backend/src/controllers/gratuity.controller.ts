import type { Request, Response } from "express";
import createHttpError from "http-errors";

import { getCompanyId } from "../utilis/roleUtils.js";
import {
    benefitIdSchema,
    cancelGratuitySettlementSchema,
    createGratuityRuleSchema,
    createGratuitySettlementSchema,
    getGratuityRulesSchema,
    getGratuitySettlementsSchema,
    payGratuitySettlementSchema,
    reviewGratuitySettlementSchema,
    updateGratuityRuleSchema,
    updateGratuityRuleStatusSchema,
    updateGratuitySettlementSchema,
    createGratuityConfigurationSchema,
    getGratuityConfigurationsSchema,
    updateGratuityConfigurationSchema,
    updateGratuityConfigurationStatusSchema,
} from "../validations/gratuity.validation.js";
import {
    cancelGratuitySettlementService,
    createGratuityRuleService,
    createGratuitySettlementService,
    deleteGratuityRuleService,
    deleteGratuitySettlementService,
    getGratuityRuleByIdService,
    getGratuityRulesService,
    getGratuitySettlementByIdService,
    getGratuitySettlementsService,
    payGratuitySettlementService,
    previewGratuityService,
    reviewGratuitySettlementService,
    submitGratuitySettlementService,
    updateGratuityRuleService,
    updateGratuityRuleStatusService,
    updateGratuitySettlementService,

    createGratuityConfigurationService,
    getGratuityConfigurationsService,
    getGratuityConfigurationByIdService,
    updateGratuityConfigurationService,
    updateGratuityConfigurationStatusService,
} from "../services/gratuity.service.js";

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

const idParam = (req: Request) => benefitIdSchema.parse(req.params).id;




// ---------- Configurations ----------

export const createConfiguration = async (
    req: Request,
    res: Response,
) => {
    const data = createGratuityConfigurationSchema.parse(req.body);

    const configuration = await createGratuityConfigurationService(
        companyId(req),
        data,
    );

    res.status(201).json({
        success: true,
        message: "Gratuity configuration created successfully",
        data: configuration,
    });
};

export const listConfigurations = async (
    req: Request,
    res: Response,
) => {
    const filters = getGratuityConfigurationsSchema.parse(req.query);

    res.json({
        success: true,
        ...(await getGratuityConfigurationsService(companyId(req), filters)),
    });
};

export const getConfiguration = async (
    req: Request,
    res: Response,
) => {
    res.json({
        success: true,
        data: await getGratuityConfigurationByIdService(
            companyId(req),
            idParam(req),
        ),
    });
};

export const updateConfiguration = async (
    req: Request,
    res: Response,
) => {
    const data = updateGratuityConfigurationSchema.parse(req.body);

    const configuration = await updateGratuityConfigurationService(
        companyId(req),
        idParam(req),
        data,
    );

    res.json({
        success: true,
        message: "Gratuity configuration updated successfully",
        data: configuration,
    });
};

export const updateConfigurationStatus = async (
    req: Request,
    res: Response,
) => {
    const { isActive } = updateGratuityConfigurationStatusSchema.parse(
        req.body,
    );

    const configuration = await updateGratuityConfigurationStatusService(
        companyId(req),
        idParam(req),
        isActive,
    );

    res.json({
        success: true,
        message: `Gratuity configuration ${isActive ? "activated" : "deactivated"} successfully`,
        data: configuration,
    });
};


// ---------- Rules ----------
export const createRule = async (req: Request, res: Response) => {
    const data = createGratuityRuleSchema.parse(req.body);
    const rule = await createGratuityRuleService(companyId(req), data);
    res.status(201).json({ success: true, message: "Gratuity rule created successfully", data: rule });
};

export const listRules = async (req: Request, res: Response) => {
    const filters = getGratuityRulesSchema.parse(req.query);
    res.json({ success: true, ...(await getGratuityRulesService(companyId(req), filters)) });
};

export const getRule = async (req: Request, res: Response) => {
    res.json({ success: true, data: await getGratuityRuleByIdService(companyId(req), idParam(req)) });
};

export const updateRule = async (req: Request, res: Response) => {
    const data = updateGratuityRuleSchema.parse(req.body);
    const rule = await updateGratuityRuleService(companyId(req), idParam(req), data);
    res.json({ success: true, message: "Gratuity rule updated successfully", data: rule });
};

export const updateRuleStatus = async (req: Request, res: Response) => {
    const { isActive } = updateGratuityRuleStatusSchema.parse(req.body);
    const rule = await updateGratuityRuleStatusService(companyId(req), idParam(req), isActive);
    res.json({
        success: true,
        message: `Gratuity rule ${isActive ? "activated" : "deactivated"} successfully`,
        data: rule,
    });
};

export const deleteRule = async (req: Request, res: Response) => {
    await deleteGratuityRuleService(companyId(req), idParam(req));
    res.json({ success: true, message: "Gratuity rule deleted successfully" });
};

// ---------- Settlements ----------
export const previewSettlement = async (req: Request, res: Response) => {
    const data = createGratuitySettlementSchema.parse(req.body);
    res.json({ success: true, data: await previewGratuityService(companyId(req), data) });
};

export const createSettlement = async (req: Request, res: Response) => {
    const data = createGratuitySettlementSchema.parse(req.body);
    const settlement = await createGratuitySettlementService(companyId(req), data);
    res.status(201).json({ success: true, message: "Gratuity settlement created successfully", data: settlement });
};

export const listSettlements = async (req: Request, res: Response) => {
    const filters = getGratuitySettlementsSchema.parse(req.query);
    res.json({ success: true, ...(await getGratuitySettlementsService(companyId(req), filters)) });
};

export const getSettlement = async (req: Request, res: Response) => {
    res.json({ success: true, data: await getGratuitySettlementByIdService(companyId(req), idParam(req)) });
};

export const updateSettlement = async (req: Request, res: Response) => {
    const data = updateGratuitySettlementSchema.parse(req.body);
    const settlement = await updateGratuitySettlementService(companyId(req), idParam(req), data);
    res.json({ success: true, message: "Gratuity settlement updated successfully", data: settlement });
};

export const submitSettlement = async (req: Request, res: Response) => {
    const settlement = await submitGratuitySettlementService(companyId(req), idParam(req));
    res.json({ success: true, message: "Gratuity settlement submitted for approval", data: settlement });
};

const reviewMessage = { APPROVE: "approved", REJECT: "rejected" } as const;

export const reviewSettlement = async (req: Request, res: Response) => {
    const data = reviewGratuitySettlementSchema.parse(req.body);
    const settlement = await reviewGratuitySettlementService(companyId(req), idParam(req), userId(req), data);
    res.json({
        success: true,
        message: `Gratuity settlement ${reviewMessage[data.action]} successfully`,
        data: settlement,
    });
};

export const paySettlement = async (req: Request, res: Response) => {
    const data = payGratuitySettlementSchema.parse(req.body);
    const settlement = await payGratuitySettlementService(companyId(req), idParam(req), data);
    res.json({ success: true, message: "Gratuity settlement marked as paid", data: settlement });
};

export const cancelSettlement = async (req: Request, res: Response) => {
    const { reason } = cancelGratuitySettlementSchema.parse(req.body);
    const settlement = await cancelGratuitySettlementService(companyId(req), idParam(req), reason);
    res.json({ success: true, message: "Gratuity settlement cancelled successfully", data: settlement });
};

export const deleteSettlement = async (req: Request, res: Response) => {
    await deleteGratuitySettlementService(companyId(req), idParam(req));
    res.json({ success: true, message: "Gratuity settlement deleted successfully" });
};