import createHttpError from "http-errors";
import type { Prisma } from "@prisma/client";

import { prisma } from "../config/db.js";
import type {
    CreateBenefitProviderInput,
    GetBenefitProvidersInput,
    UpdateBenefitProviderInput,
} from "../validations/benefitProvider.validation.js";
import { omitUndefined } from "../utilis/omitUndefined.js"

type Db = Prisma.TransactionClient;

const withPlanCount = {
    _count: { select: { plans: true } },
} satisfies Prisma.BenefitProviderInclude;

const searchFields = ["name", "code", "email", "contactPerson"] as const;

const buildWhere = (
    companyId: string,
    { search, providerType, status }: GetBenefitProvidersInput,
): Prisma.BenefitProviderWhereInput => ({
    companyId,
    ...(providerType ? { providerType } : {}),
    ...(status !== "ALL" ? { isActive: status === "ACTIVE" } : {}),
    ...(search
        ? {
            OR: searchFields.map(
                (field) =>
                    ({
                        [field]: { contains: search, mode: "insensitive" },
                    }) as Prisma.BenefitProviderWhereInput,
            ),
        }
        : {}),
});

// Provider isi company ka hai ya nahi, ek jagah check
const findProvider = async (companyId: string, id: string, db: Db = prisma) => {
    const provider = await db.benefitProvider.findFirst({ where: { id, companyId } });
    if (!provider) throw createHttpError(404, "Benefit provider not found");
    return provider;
};

// PRV-0001, PRV-0002... Same company ke do request ek saath aaye to lock se line me lagte hain
const nextProviderCode = async (tx: Db, companyId: string) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('benefit_provider'), hashtext(${companyId}))`;

    const last = await tx.benefitProvider.findFirst({
        where: { companyId, code: { startsWith: "PRV-" } },
        orderBy: { code: "desc" },
        select: { code: true },
    });

    const lastNumber = last ? Number.parseInt(last.code.slice(4), 10) || 0 : 0;
    return `PRV-${String(lastNumber + 1).padStart(4, "0")}`;
};

export const createBenefitProviderService = (companyId: string, data: CreateBenefitProviderInput) =>
    prisma.$transaction(async (tx) => {
        const code = await nextProviderCode(tx, companyId);

        return tx.benefitProvider.create({
            data: { ...omitUndefined(data), companyId, code },
            include: withPlanCount,
        });
    });

export const getBenefitProvidersService = async (
    companyId: string,
    filters: GetBenefitProvidersInput,
) => {
    const { page, limit, sortBy, sortOrder } = filters;
    const where = buildWhere(companyId, filters);

    // Count aur list ek hi snapshot se
    const [total, data] = await prisma.$transaction([
        prisma.benefitProvider.count({ where }),
        prisma.benefitProvider.findMany({
            where,
            // id dusri sort key: same createdAt wali rows page badalne par idhar-udhar nahi hoti
            orderBy: [
                { [sortBy]: sortOrder } as Prisma.BenefitProviderOrderByWithRelationInput,
                { id: "asc" },
            ],
            skip: (page - 1) * limit,
            take: limit,
            include: withPlanCount,
        }),
    ]);

    return {
        data,
        pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
};

export const getBenefitProviderByIdService = async (companyId: string, id: string) => {
    const provider = await prisma.benefitProvider.findFirst({
        where: { id, companyId },
        include: {
            ...withPlanCount,
            plans: { select: { id: true, name: true, code: true, isActive: true } },
        },
    });

    if (!provider) throw createHttpError(404, "Benefit provider not found");
    return provider;
};

// Schema ne "" ko pehle hi null bana diya hai, aur undefined fields Prisma chhod deta hai
export const updateBenefitProviderService = async (
    companyId: string,
    id: string,
    data: UpdateBenefitProviderInput,
) => {
    await findProvider(companyId, id);

    return prisma.benefitProvider.update({
        where: { id },
        data: omitUndefined(data),
        include: withPlanCount,
    });
};

export const updateBenefitProviderStatusService = (companyId: string, id: string, isActive: boolean) =>
    prisma.$transaction(async (tx) => {
        await findProvider(companyId, id, tx);

        const provider = await tx.benefitProvider.update({
            where: { id },
            data: { isActive },
            include: withPlanCount,
        });

        // Provider band hua to uske plans bhi band. Dubara activate karne par plans khud active nahi hote.
        if (!isActive) {
            await tx.benefitPlan.updateMany({
                where: { providerId: id, companyId },
                data: { isActive: false },
            });
        }

        return provider;
    });

export const deleteBenefitProviderService = async (companyId: string, id: string) => {
    const provider = await prisma.benefitProvider.findFirst({
        where: { id, companyId },
        include: withPlanCount,
    });

    if (!provider) throw createHttpError(404, "Benefit provider not found");

    if (provider._count.plans > 0) {
        throw createHttpError(
            409,
            "Provider has linked benefit plans and cannot be deleted. Deactivate it instead.",
        );
    }

    await prisma.benefitProvider.delete({ where: { id } });
};