import type { Request, Response } from "express";
import createHttpError from "http-errors";

import { getCompanyId } from "../utilis/roleUtils.js";
import {
    cancelFnfSchema,
    createFnfSchema,
    fnfIdSchema,
    fnfLineParamsSchema,
    fnfLineSchema,
    getFnfListSchema,
    payFnfSchema,
    reviewFnfSchema,
    updateFnfSchema,
} from "../validations/fnf.validation.js";
import {
    addFnfLineService,
    cancelFnfService,
    createFnfService,
    deleteFnfLineService,
    deleteFnfService,
    getFnfByIdService,
    getFnfListService,
    payFnfService,
    reviewFnfService,
    submitFnfService,
    updateFnfLineService,
    updateFnfService,
} from "../services/fnf.service.js";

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

const idParam = (req: Request) => fnfIdSchema.parse(req.params).id;

export const createFnf = async (req: Request, res: Response) => {
    const data = createFnfSchema.parse(req.body);
    const { fnf, warnings } = await createFnfService(companyId(req), userId(req), data);
    res.status(201).json({ success: true, message: "FNF settlement created successfully", data: fnf, warnings });
};

export const listFnf = async (req: Request, res: Response) => {
    const filters = getFnfListSchema.parse(req.query);
    res.json({ success: true, ...(await getFnfListService(companyId(req), filters)) });
};

export const getFnf = async (req: Request, res: Response) => {
    res.json({ success: true, data: await getFnfByIdService(companyId(req), idParam(req)) });
};

export const updateFnf = async (req: Request, res: Response) => {
    const data = updateFnfSchema.parse(req.body);
    const { fnf, warnings } = await updateFnfService(companyId(req), idParam(req), data);
    res.json({ success: true, message: "FNF settlement updated successfully", data: fnf, warnings });
};

// Auto lines (salary, notice, gratuity) latest data se dobara
export const refreshFnf = async (req: Request, res: Response) => {
    const { fnf, warnings } = await updateFnfService(companyId(req), idParam(req), {});
    res.json({ success: true, message: "FNF settlement refreshed", data: fnf, warnings });
};

export const addLine = async (req: Request, res: Response) => {
    const input = fnfLineSchema.parse(req.body);
    const fnf = await addFnfLineService(companyId(req), idParam(req), input);
    res.status(201).json({ success: true, message: "Line added", data: fnf });
};

export const updateLine = async (req: Request, res: Response) => {
    const { id, lineId } = fnfLineParamsSchema.parse(req.params);
    const input = fnfLineSchema.parse(req.body);
    const fnf = await updateFnfLineService(companyId(req), id, lineId, input);
    res.json({ success: true, message: "Line updated", data: fnf });
};

export const deleteLine = async (req: Request, res: Response) => {
    const { id, lineId } = fnfLineParamsSchema.parse(req.params);
    const fnf = await deleteFnfLineService(companyId(req), id, lineId);
    res.json({ success: true, message: "Line removed", data: fnf });
};

export const submitFnf = async (req: Request, res: Response) => {
    const { fnf, warnings } = await submitFnfService(companyId(req), idParam(req));
    res.json({ success: true, message: "FNF settlement submitted for approval", data: fnf, warnings });
};

const reviewMessage = { APPROVE: "approved", REJECT: "rejected" } as const;

export const reviewFnf = async (req: Request, res: Response) => {
    const data = reviewFnfSchema.parse(req.body);
    const fnf = await reviewFnfService(companyId(req), idParam(req), userId(req), data);
    res.json({ success: true, message: `FNF settlement ${reviewMessage[data.action]} successfully`, data: fnf });
};

export const payFnf = async (req: Request, res: Response) => {
    const data = payFnfSchema.parse(req.body);
    const fnf = await payFnfService(companyId(req), idParam(req), data);
    res.json({ success: true, message: "FNF wages marked as paid", data: fnf });
};

export const cancelFnf = async (req: Request, res: Response) => {
    const { reason } = cancelFnfSchema.parse(req.body);
    const fnf = await cancelFnfService(companyId(req), idParam(req), reason);
    res.json({ success: true, message: "FNF settlement cancelled successfully", data: fnf });
};

export const deleteFnf = async (req: Request, res: Response) => {
    await deleteFnfService(companyId(req), idParam(req));
    res.json({ success: true, message: "FNF settlement deleted successfully" });
};