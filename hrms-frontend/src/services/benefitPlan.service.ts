
import { api } from "@/api/axios";

import type {
    BenefitPlan,
    BenefitPlansResponse,
    BenefitPlanResponse,
    CreateBenefitPlanInput,
    UpdateBenefitPlanInput,
    UpdateBenefitPlanStatusInput,
    GetBenefitPlansInput,
} from "@/types/benefitPlan.types";

const BASE_URL = "/benefit-plans";

// CREATE PLAN
export const createBenefitPlan = async (
    payload: CreateBenefitPlanInput,
): Promise<BenefitPlan> => {
    const { data } = await api.post<BenefitPlanResponse>(
        BASE_URL,
        payload,
    );

    return data.data;
};

// GET ALL PLANS
export const getBenefitPlans = async (
    filters: GetBenefitPlansInput,
): Promise<BenefitPlansResponse> => {
    const { data } = await api.get<BenefitPlansResponse>(
        BASE_URL,
        { params: filters },
    );

    return data;
};

// GET PLAN BY ID
export const getBenefitPlanById = async (
    id: string,
): Promise<BenefitPlan> => {
    const { data } = await api.get<BenefitPlanResponse>(
        `${BASE_URL}/${id}`,
    );

    return data.data;
};

// UPDATE PLAN
export const updateBenefitPlan = async (
    id: string,
    payload: UpdateBenefitPlanInput,
): Promise<BenefitPlan> => {
    const { data } = await api.put<BenefitPlanResponse>(
        `${BASE_URL}/${id}`,
        payload,
    );

    return data.data;
};

// ACTIVATE / DEACTIVATE PLAN
export const updateBenefitPlanStatus = async (
    id: string,
    payload: UpdateBenefitPlanStatusInput,
): Promise<BenefitPlan> => {
    const { data } = await api.patch<BenefitPlanResponse>(
        `${BASE_URL}/${id}/status`,
        payload,
    );

    return data.data;
};

// DELETE PLAN
export const deleteBenefitPlan = async (
    id: string,
): Promise<string> => {
    const { data } = await api.delete<{ success: boolean; message: string }>(
        `${BASE_URL}/${id}`,
    );

    return data.message;
};
