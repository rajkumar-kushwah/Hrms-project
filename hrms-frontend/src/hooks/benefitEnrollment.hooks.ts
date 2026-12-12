
import {
    useMutation,
    useQuery,
    useQueryClient,
} from "@tanstack/react-query";

import {
    cancelBenefitEnrollment,
    createBenefitEnrollment,
    deleteBenefitEnrollment,
    getBenefitEnrollmentById,
    getBenefitEnrollments,
    reviewBenefitEnrollment,
    updateBenefitEnrollment,
} from "@/services/benefitEnrollment.service";

import type {
    CancelBenefitEnrollmentInput,
    CreateBenefitEnrollmentInput,
    GetBenefitEnrollmentsInput,
    ReviewBenefitEnrollmentInput,
    UpdateBenefitEnrollmentInput,
} from "@/types/benefitEnrollment.types";

const QUERY_KEY = ["benefit-enrollments"] as const;

export const benefitEnrollmentKeys = {
    all: QUERY_KEY,

    lists: () => [...QUERY_KEY, "list"] as const,

    list: (filters: GetBenefitEnrollmentsInput) =>
        [...QUERY_KEY, "list", filters] as const,

    details: () => [...QUERY_KEY, "detail"] as const,

    detail: (id: string) =>
        [...QUERY_KEY, "detail", id] as const,
};

export const useBenefitEnrollments = (
    filters: GetBenefitEnrollmentsInput,
    enabled = true,
) =>
    useQuery({
        queryKey: benefitEnrollmentKeys.list(filters),
        queryFn: () => getBenefitEnrollments(filters),
        enabled,
        placeholderData: (previousData) => previousData,
    });

export const useBenefitEnrollment = (
    id: string,
    enabled = true,
) =>
    useQuery({
        queryKey: benefitEnrollmentKeys.detail(id),
        queryFn: () => getBenefitEnrollmentById(id),
        enabled: enabled && Boolean(id),
    });

export const useCreateBenefitEnrollment = () => {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: (payload: CreateBenefitEnrollmentInput) =>
            createBenefitEnrollment(payload),

        onSuccess: () => {
            queryClient.invalidateQueries({
                queryKey: benefitEnrollmentKeys.all,
            });
        },
    });
};

export const useUpdateBenefitEnrollment = () => {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: ({
            id,
            payload,
        }: {
            id: string;
            payload: UpdateBenefitEnrollmentInput;
        }) => updateBenefitEnrollment(id, payload),

        onSuccess: (_, variables) => {
            queryClient.invalidateQueries({
                queryKey: benefitEnrollmentKeys.all,
            });

            queryClient.invalidateQueries({
                queryKey: benefitEnrollmentKeys.detail(variables.id),
            });
        },
    });
};

export const useReviewBenefitEnrollment = () => {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: ({
            id,
            payload,
        }: {
            id: string;
            payload: ReviewBenefitEnrollmentInput;
        }) => reviewBenefitEnrollment(id, payload),

        onSuccess: (_, variables) => {
            queryClient.invalidateQueries({
                queryKey: benefitEnrollmentKeys.all,
            });

            queryClient.invalidateQueries({
                queryKey: benefitEnrollmentKeys.detail(variables.id),
            });
        },
    });
};

export const useCancelBenefitEnrollment = () => {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: ({
            id,
            payload,
        }: {
            id: string;
            payload: CancelBenefitEnrollmentInput;
        }) => cancelBenefitEnrollment(id, payload),

        onSuccess: (_, variables) => {
            queryClient.invalidateQueries({
                queryKey: benefitEnrollmentKeys.all,
            });

            queryClient.invalidateQueries({
                queryKey: benefitEnrollmentKeys.detail(variables.id),
            });
        },
    });
};

export const useDeleteBenefitEnrollment = () => {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: (id: string) => deleteBenefitEnrollment(id),

        onSuccess: () => {
            queryClient.invalidateQueries({
                queryKey: benefitEnrollmentKeys.all,
            });
        },
    });
};
