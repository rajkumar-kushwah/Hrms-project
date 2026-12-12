import createHttpError from "http-errors";
import dayjs from "dayjs";
import utc from "dayjs/plugin/utc.js";
import type { BenefitEnrollmentStatus, BenefitPlan, Prisma } from "@prisma/client";

import { prisma } from "../config/db.js";
import { omitUndefined } from "../utilis/omitUndefined.js";
import {
    checkPlanRules,
    type CreateBenefitPlanInput,
    type GetBenefitPlansInput,
    type PlanRuleInput,
    type UpdateBenefitPlanInput,
} from "../validations/benefitPlan.validation.js";

dayjs.extend(utc);

type Db = Prisma.TransactionClient;

const OPEN_ENROLLMENT: BenefitEnrollmentStatus[] = ["DRAFT", "PENDING", "ACTIVE"];

const isoDate = (date: Date | null) => (date ? dayjs.utc(date).format("YYYY-MM-DD") : undefined);

const planInclude = {
    provider: {
        select: { id: true, name: true, code: true, providerType: true, isActive: true },
    },
    _count: { select: { enrollments: true } },
} satisfies Prisma.BenefitPlanInclude;

const searchFields = ["name", "code", "description"] as const;

const buildWhere = (
    companyId: string,
    { search, providerId, status, coverageType }: GetBenefitPlansInput,
): Prisma.BenefitPlanWhereInput => ({
    companyId,
    ...(providerId ? { providerId } : {}),
    ...(coverageType ? { coverageType } : {}),
    ...(status !== "ALL" ? { isActive: status === "ACTIVE" } : {}),
    ...(search
        ? {
              OR: searchFields.map(
                  (field) =>
                      ({ [field]: { contains: search, mode: "insensitive" } }) as Prisma.BenefitPlanWhereInput,
              ),
          }
        : {}),
});

// =============================================================================
// Helpers
// =============================================================================

const findPlan = async (companyId: string, id: string, db: Db = prisma) => {
    const plan = await db.benefitPlan.findFirst({ where: { id, companyId } });
    if (!plan) throw createHttpError(404, "Benefit plan not found");
    return plan;
};

// Provider same company ka aur active hona chahiye
const validateProvider = async (companyId: string, providerId: string, db: Db = prisma) => {
    const provider = await db.benefitProvider.findFirst({
        where: { id: providerId, companyId, isActive: true },
        select: { id: true },
    });
    if (!provider) throw createHttpError(400, "Selected provider not found or inactive");
};

// PLN-0001, PLN-0002... Lock isliye ki do request ek saath aayein to line se chalein
const nextPlanCode = async (tx: Db, companyId: string) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('benefit_plan'), hashtext(${companyId}))`;

    const last = await tx.benefitPlan.findFirst({
        where: { companyId, code: { startsWith: "PLN-" } },
        orderBy: { createdAt: "desc" }, // string sort 10000 ke baad toot jata hai
        select: { code: true },
    });

    const lastNumber = last ? Number.parseInt(last.code.slice(4), 10) || 0 : 0;
    return `PLN-${String(lastNumber + 1).padStart(4, "0")}`;
};

// Update me jo fields nahi bheje, unke liye purani values lekar poore plan ke rules check
const assertMergedRules = (plan: BenefitPlan, data: UpdateBenefitPlanInput) => {
    const merged: PlanRuleInput = {
        coverageType: data.coverageType ?? plan.coverageType,
        coversSpouse: data.coversSpouse ?? plan.coversSpouse,
        coversChildren: data.coversChildren ?? plan.coversChildren,
        coversParents: data.coversParents ?? plan.coversParents,
        maxSpouse: data.maxSpouse ?? plan.maxSpouse,
        maxChildren: data.maxChildren ?? plan.maxChildren,
        maxParents: data.maxParents ?? plan.maxParents,
        policyStartDate: data.policyStartDate ?? isoDate(plan.policyStartDate),
        policyEndDate: data.policyEndDate ?? isoDate(plan.policyEndDate),
    };

    const [issue] = checkPlanRules(merged);
    if (issue) throw createHttpError(400, issue.message);
};

// Open enrollments ho to provider, coverage type aur policy period chhota karna mana hai.
// Renewal ke liye naya plan banao.
const assertSafeWithEnrollments = async (tx: Db, plan: BenefitPlan, data: UpdateBenefitPlanInput) => {
    const changesProvider = data.providerId !== undefined && data.providerId !== plan.providerId;
    const changesCoverage = data.coverageType !== undefined && data.coverageType !== plan.coverageType;

    const newStart = data.policyStartDate ? new Date(data.policyStartDate) : null;
    const newEnd = data.policyEndDate ? new Date(data.policyEndDate) : null;
    const startsLater = !!(newStart && plan.policyStartDate && newStart > plan.policyStartDate);
    const endsEarlier = !!(newEnd && plan.policyEndDate && newEnd < plan.policyEndDate);

    if (!changesProvider && !changesCoverage && !startsLater && !endsEarlier) return;

    const open = await tx.benefitEnrollment.count({
        where: { planId: plan.id, companyId: plan.companyId, status: { in: OPEN_ENROLLMENT } },
    });

    if (open > 0) {
        throw createHttpError(
            409,
            `This plan has ${open} open enrollment(s), so its provider, coverage type and policy period (shortening) cannot be changed. Create a new plan for the renewed policy.`,
        );
    }
};

// =============================================================================
// Services
// =============================================================================

export const createBenefitPlanService = (companyId: string, data: CreateBenefitPlanInput) =>
    prisma.$transaction(async (tx) => {
        await validateProvider(companyId, data.providerId, tx);
        const code = await nextPlanCode(tx, companyId);

        return tx.benefitPlan.create({
            data: {
                ...omitUndefined(data),
                policyStartDate: new Date(data.policyStartDate), // Prisma ko Date chahiye, "YYYY-MM-DD" string nahi
                policyEndDate: new Date(data.policyEndDate),
                companyId,
                code,
            },
            include: planInclude,
        });
    });

export const getBenefitPlansService = async (companyId: string, filters: GetBenefitPlansInput) => {
    const { page, limit, sortBy, sortOrder } = filters;
    const where = buildWhere(companyId, filters);

    const [total, data] = await prisma.$transaction([
        prisma.benefitPlan.count({ where }),
        prisma.benefitPlan.findMany({
            where,
            orderBy: [{ [sortBy]: sortOrder } as Prisma.BenefitPlanOrderByWithRelationInput, { id: "asc" }],
            skip: (page - 1) * limit,
            take: limit,
            include: planInclude,
        }),
    ]);

    return {
        data,
        pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
};

export const getBenefitPlanByIdService = async (companyId: string, id: string) => {
    const plan = await prisma.benefitPlan.findFirst({
        where: { id, companyId },
        include: {
            ...planInclude,
            provider: {
                select: {
                    id: true,
                    name: true,
                    code: true,
                    providerType: true,
                    email: true,
                    phone: true,
                    isActive: true,
                },
            },
        },
    });

    if (!plan) throw createHttpError(404, "Benefit plan not found");
    return plan;
};

export const updateBenefitPlanService = (companyId: string, id: string, data: UpdateBenefitPlanInput) =>
    prisma.$transaction(async (tx) => {
        const plan = await findPlan(companyId, id, tx);

        if (data.providerId && data.providerId !== plan.providerId) {
            await validateProvider(companyId, data.providerId, tx);
        }

        assertMergedRules(plan, data);
        await assertSafeWithEnrollments(tx, plan, data);

        return tx.benefitPlan.update({
            where: { id },
            data: omitUndefined({
                ...data,
                policyStartDate: data.policyStartDate ? new Date(data.policyStartDate) : undefined,
                policyEndDate: data.policyEndDate ? new Date(data.policyEndDate) : undefined,
            }),
            include: planInclude,
        });
    });

// Activate / deactivate. Band karne par pehle se ACTIVE enrollments chalte rahenge,
// par PENDING wale approve nahi ho payenge (HR unhe reject kare)
export const updateBenefitPlanStatusService = async (companyId: string, id: string, isActive: boolean) => {
    const plan = await findPlan(companyId, id);

    if (isActive) await validateProvider(companyId, plan.providerId);

    return prisma.benefitPlan.update({
        where: { id },
        data: { isActive },
        include: planInclude,
    });
};

export const deleteBenefitPlanService = async (companyId: string, id: string) => {
    const plan = await prisma.benefitPlan.findFirst({
        where: { id, companyId },
        include: { _count: { select: { enrollments: true } } },
    });

    if (!plan) throw createHttpError(404, "Benefit plan not found");

    if (plan._count.enrollments > 0) {
        throw createHttpError(409, "Plan has linked enrollments and cannot be deleted. Deactivate it instead.");
    }

    await prisma.benefitPlan.delete({ where: { id } });
};