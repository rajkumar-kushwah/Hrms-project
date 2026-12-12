
import { api } from "@/api/axios";

import type {
    BenefitEnrollment,
    BenefitEnrollmentResponse,
    BenefitEnrollmentsResponse,
    BenefitEnrollmentDeleteResponse,
    CreateBenefitEnrollmentInput,
    UpdateBenefitEnrollmentInput,
    ReviewBenefitEnrollmentInput,
    CancelBenefitEnrollmentInput,
    GetBenefitEnrollmentsInput,
} from "@/types/benefitEnrollment.types";

const BASE_URL = "/benefit-enrollments";

export const createBenefitEnrollment = async (
    payload: CreateBenefitEnrollmentInput,
): Promise<BenefitEnrollment> => {
    const { data } = await api.post<BenefitEnrollmentResponse>(
        BASE_URL,
        payload,
    );

    return data.data;
};

export const getBenefitEnrollments = async (
    filters: GetBenefitEnrollmentsInput,
): Promise<BenefitEnrollmentsResponse> => {
    const { data } = await api.get<BenefitEnrollmentsResponse>(
        BASE_URL,
        { params: filters },
    );

    return data;
};

export const getBenefitEnrollmentById = async (
    id: string,
): Promise<BenefitEnrollment> => {
    const { data } = await api.get<BenefitEnrollmentResponse>(
        `${BASE_URL}/${id}`,
    );

    return data.data;
};

export const updateBenefitEnrollment = async (
    id: string,
    payload: UpdateBenefitEnrollmentInput,
): Promise<BenefitEnrollment> => {
    const { data } = await api.put<BenefitEnrollmentResponse>(
        `${BASE_URL}/${id}`,
        payload,
    );

    return data.data;
};

export const reviewBenefitEnrollment = async (
    id: string,
    payload: ReviewBenefitEnrollmentInput,
): Promise<BenefitEnrollment> => {
    const { data } = await api.patch<BenefitEnrollmentResponse>(
        `${BASE_URL}/${id}/review`,
        payload,
    );

    return data.data;
};

export const cancelBenefitEnrollment = async (
    id: string,
    payload: CancelBenefitEnrollmentInput,
): Promise<BenefitEnrollment> => {
    const { data } = await api.patch<BenefitEnrollmentResponse>(
        `${BASE_URL}/${id}/cancel`,
        payload,
    );

    return data.data;
};

export const deleteBenefitEnrollment = async (
    id: string,
): Promise<string> => {
    const { data } = await api.delete<BenefitEnrollmentDeleteResponse>(
        `${BASE_URL}/${id}`,
    );

    return data.message;
};
