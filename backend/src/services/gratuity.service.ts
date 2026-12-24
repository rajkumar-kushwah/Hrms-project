import createHttpError from "http-errors";
import { Decimal } from "decimal.js";
import dayjs from "dayjs";
import utc from "dayjs/plugin/utc.js";
import type { GratuityExitReason, GratuityRule, GratuitySettlementStatus, Prisma } from "@prisma/client";

import { prisma } from "../config/db.js";
import { omitUndefined } from "../utilis/omitUndefined.js";
import {
    checkRuleDays,
    type CreateGratuityRuleInput,
    type CreateGratuitySettlementInput,
    type GetGratuityRulesInput,
    type GetGratuitySettlementsInput,
    type PayGratuitySettlementInput,
    type ReviewGratuitySettlementInput,
    type UpdateGratuityRuleInput,
    type UpdateGratuitySettlementInput,
    type CreateGratuityConfigurationInput,
    type GetGratuityConfigurationsInput,
    type UpdateGratuityConfigurationInput,
} from "../validations/gratuity.validation.js";

dayjs.extend(utc);

type Db = Prisma.TransactionClient;

// Ek employee ki ek hi live settlement ho sakti hai (cancel wali ginti nahi)
const LIVE: GratuitySettlementStatus[] = ["DRAFT", "SUBMITTED", "APPROVED", "PAID"];
const CANCELLABLE: GratuitySettlementStatus[] = ["DRAFT", "SUBMITTED", "APPROVED"];
const DELETABLE: GratuitySettlementStatus[] = ["DRAFT", "CANCELLED"];

// Death ya disability me minimum service ki shart nahi lagti
const EXEMPT_FROM_MIN_SERVICE: GratuityExitReason[] = ["DEATH", "DISABILITY"];

const appendNote = (current: string | null, line: string) => [current, line].filter(Boolean).join("\n");
const dec = (value: Prisma.Decimal | number) => new Decimal(value.toString());


// Calculation (ek hi jagah, preview / create / update / submit sab yahi use karte hain)


type RuleParams = Pick<GratuityRule, "minServiceYears" | "wageDays" | "monthDays" | "percent" | "ceilingAmount">;

interface CalcInput {
    wagesBase: number;
    joiningDate: Date;
    exitDate: Date;
    exitReason: GratuityExitReason;
}

export const calcGratuity = (input: CalcInput, rule: RuleParams) => {
    const joining = dayjs.utc(input.joiningDate);
    const exit = dayjs.utc(input.exitDate);

    const fullYears = exit.diff(joining, "year");
    const leftoverMonths = exit.diff(joining.add(fullYears, "year"), "month", true);
    const yearsCounted = fullYears + (leftoverMonths > 6 ? 1 : 0); // 6 mahine se zyada = poora saal

    const serviceYears = exit.diff(joining, "year", true);
    const minServiceYears = Number(rule.minServiceYears);
    const eligible = EXEMPT_FROM_MIN_SERVICE.includes(input.exitReason) || serviceYears >= minServiceYears;

    // wages x (wageDays / monthDays) x saal x percent. Default: wages x 15 / 26 x saal
    const gross = new Decimal(input.wagesBase)
        .mul(rule.wageDays)
        .div(rule.monthDays)
        .mul(yearsCounted)
        .mul(dec(rule.percent))
        .div(100)
        .toDecimalPlaces(2);

    const ceiling = dec(rule.ceilingAmount);
    const payable = eligible ? Decimal.min(gross, ceiling) : new Decimal(0);

    return {
        eligible,
        serviceYears: Math.round(serviceYears * 100) / 100,
        minServiceYears,
        yearsCounted,
        grossAmount: gross.toNumber(),
        payableAmount: payable.toNumber(),
        ceilingApplied: eligible && gross.greaterThan(ceiling),
    };
};

interface PrepareInput {
    employeeId: string;
    ruleId: string;
    exitDate: Date;
    exitReason: GratuityExitReason;
}

// Employee aur rule check karke calculation deta hai
const prepareCalculation = async (companyId: string, input: PrepareInput, db: Db = prisma,) => {
    const employee = await db.user.findFirst({
        where: {
            id: input.employeeId,
            companyId,
        },
        select: {
            id: true, joiningDate: true, basicSalary: true, dearnessAllowance: true,
        },
    });

    if (!employee) {
        throw createHttpError(400, "Employee not found in this company",);
    }

    if (!employee.joiningDate) {
        throw createHttpError(400, "Employee joining date is missing. Update the employee profile first",);
    }

    if (employee.joiningDate > input.exitDate) {
        throw createHttpError(400, "Exit date cannot be before the joining date",);
    }

    const rule = await db.gratuityRule.findFirst({
        where: {
            id: input.ruleId,
            companyId,
            isActive: true,
        },
    });

    if (!rule) {
        throw createHttpError(400, "Gratuity rule not found or inactive",);
    }

    // Salary calculation: Basic Salary + DA
    const basicSalary = dec(employee.basicSalary ?? 0);

    const dearnessAllowance = dec(employee.dearnessAllowance ?? 0,);

    const wagesBase = basicSalary.plus(dearnessAllowance);

    if (!wagesBase.greaterThan(0)) {
        throw createHttpError(400, "Employee Basic Salary and DA are missing or zero",);
    }

    const calc = calcGratuity({ ...input, joiningDate: employee.joiningDate, wagesBase: wagesBase.toNumber() },
        rule,
    );

    return {
        ...calc,
        rule,
        joiningDate: employee.joiningDate,

        basicSalary: basicSalary.toNumber(),

        dearnessAllowance: dearnessAllowance.toNumber(),

        wagesBase: wagesBase.toNumber(),
    };
};

type Calculation = Awaited<ReturnType<typeof prepareCalculation>>;

const assertEligible = (calc: Calculation) => {
    if (!calc.eligible) {
        throw createHttpError(400, `Employee has ${calc.serviceYears} years of service, but this rule needs at least ${calc.minServiceYears}`,);
    }
};

// Settlement me jo snapshot save hota hai
const snapshot = (calc: Calculation) => ({
    joiningDate: calc.joiningDate,
    wagesBase: calc.wagesBase,
    yearsCounted: calc.yearsCounted,
    grossAmount: calc.grossAmount,
    payableAmount: calc.payableAmount,
});




// =============================================================================
// Gratuity Configurations
// =============================================================================

const configurationInclude = {
    _count: {
        select: {
            rules: true,
        },
    },
} satisfies Prisma.GratuityConfigurationInclude;

const findConfiguration = async (
    companyId: string,
    id: string,
) => {
    const configuration = await prisma.gratuityConfiguration.findFirst({
        where: { id, companyId },
        include: configurationInclude,
    });

    if (!configuration) {
        throw createHttpError(404, "Gratuity configuration not found");
    }

    return configuration;
};

const assertUniqueConfigurationName = async (
    companyId: string,
    name: string,
    ignoreId?: string,
) => {
    const existing = await prisma.gratuityConfiguration.findFirst({
        where: {
            companyId,
            name: { equals: name, mode: "insensitive" },
            ...(ignoreId ? { id: { not: ignoreId } } : {}),
        },
        select: { id: true },
    });

    if (existing) {
        throw createHttpError(
            409,
            "A gratuity configuration with this name already exists",
        );
    }
};

export const createGratuityConfigurationService = async (
    companyId: string,
    data: CreateGratuityConfigurationInput,
) => {
    await assertUniqueConfigurationName(companyId, data.name);

    return prisma.gratuityConfiguration.create({
        data: {
            companyId,
            name: data.name,
            contractType: data.contractType,
            startDate: data.startDate ? new Date(data.startDate) : null,
            endDate: data.endDate ? new Date(data.endDate) : null,
        },
        include: configurationInclude,
    });
};

export const getGratuityConfigurationsService = async (
    companyId: string,
    filters: GetGratuityConfigurationsInput,
) => {
    const {
        page,
        limit,
        search,
        status,
        contractType,
        sortBy,
        sortOrder,
    } = filters;

    const where: Prisma.GratuityConfigurationWhereInput = {
        companyId,
        ...(status !== "ALL"
            ? { isActive: status === "ACTIVE" }
            : {}),
        ...(contractType ? { contractType } : {}),
        ...(search
            ? {
                name: {
                    contains: search,
                    mode: "insensitive",
                },
            }
            : {}),
    };

    const [total, data] = await prisma.$transaction([
        prisma.gratuityConfiguration.count({ where }),
        prisma.gratuityConfiguration.findMany({
            where,
            orderBy: [
                { [sortBy]: sortOrder },
                { id: "asc" },
            ],
            skip: (page - 1) * limit,
            take: limit,
            include: configurationInclude,
        }),
    ]);

    return {
        data,
        pagination: {
            page,
            limit,
            total,
            totalPages: Math.ceil(total / limit),
        },
    };
};

export const getGratuityConfigurationByIdService = (
    companyId: string,
    id: string,
) => findConfiguration(companyId, id);

export const updateGratuityConfigurationService = async (
    companyId: string,
    id: string,
    data: UpdateGratuityConfigurationInput,
) => {
    const configuration = await findConfiguration(companyId, id);

    if (data.name) {
        await assertUniqueConfigurationName(companyId, data.name, id);
    }

    const contractType = data.contractType ?? configuration.contractType;
    const startDate = data.startDate !== undefined
        ? data.startDate
        : configuration.startDate?.toISOString().slice(0, 10) ?? null;
    const endDate = data.endDate !== undefined
        ? data.endDate
        : configuration.endDate?.toISOString().slice(0, 10) ?? null;

    if (contractType === "LIMITED") {
        if (!startDate || !endDate) {
            throw createHttpError(
                400,
                "Start date and end date are required for limited configuration",
            );
        }

        if (endDate < startDate) {
            throw createHttpError(
                400,
                "End date cannot be before start date",
            );
        }
    }

    return prisma.gratuityConfiguration.update({
        where: { id },
        data: {
            ...(data.name !== undefined ? { name: data.name } : {}),
            ...(data.contractType !== undefined
                ? { contractType: data.contractType }
                : {}),
            ...(data.startDate !== undefined
                ? { startDate: data.startDate ? new Date(data.startDate) : null }
                : {}),
            ...(data.endDate !== undefined
                ? { endDate: data.endDate ? new Date(data.endDate) : null }
                : {}),
        },
        include: configurationInclude,
    });
};

export const updateGratuityConfigurationStatusService = async (
    companyId: string,
    id: string,
    isActive: boolean,
) => {
    const configuration = await findConfiguration(companyId, id);

    if (!isActive) {
        const activeRules = await prisma.gratuityRule.count({
            where: {
                companyId,
                configurationId: id,
                isActive: true,
            },
        });

        if (activeRules > 0) {
            throw createHttpError(
                409,
                "Deactivate the linked active gratuity rules before deactivating this configuration",
            );
        }
    }

    return prisma.gratuityConfiguration.update({
        where: { id },
        data: { isActive },
        include: configurationInclude,
    });
};



// Rules


const ruleInclude = {
    _count: { select: { settlements: true } },
} satisfies Prisma.GratuityRuleInclude;

const findRule = async (companyId: string, id: string, db: Db = prisma) => {
    const rule = await db.gratuityRule.findFirst({ where: { id, companyId } });
    if (!rule) throw createHttpError(404, "Gratuity rule not found");
    return rule;
};

const assertUniqueRuleName = async (companyId: string, name: string, ignoreId?: string) => {
    const existing = await prisma.gratuityRule.findFirst({
        where: {
            companyId,
            name: { equals: name, mode: "insensitive" },
            ...(ignoreId ? { id: { not: ignoreId } } : {}),
        },
        select: { id: true },
    });
    if (existing) throw createHttpError(409, "A gratuity rule with this name already exists");
};

export const createGratuityRuleService = async (
    companyId: string,
    data: CreateGratuityRuleInput,
) => {
    await assertUniqueRuleName(companyId, data.name);

    const configuration = await prisma.gratuityConfiguration.findFirst({
        where: {
            id: data.configurationId,
            companyId,
            isActive: true,
        },
        select: {
            id: true,
        },
    });

    if (!configuration) {
        throw createHttpError(
            400,
            "Selected gratuity configuration not found or inactive",
        );
    }

    return prisma.gratuityRule.create({
        data: {
            ...omitUndefined(data),
            companyId,
            configurationId: configuration.id,
        },
        include: ruleInclude,
    });
};

export const getGratuityRulesService = async (companyId: string, filters: GetGratuityRulesInput,
) => {
    const { page, limit, sortBy, sortOrder, search, status, contractType, configurationId, } = filters;

    const where: Prisma.GratuityRuleWhereInput = {
        companyId,
        ...(configurationId ? { configurationId } : {}),
        ...(contractType ? { contractType } : {}),
        ...(status !== "ALL" ? { isActive: status === "ACTIVE" } : {}),
        ...(search ? {
            name: { contains: search, mode: "insensitive", },
        } : {}),
    };

    const [total, data] = await prisma.$transaction([
        prisma.gratuityRule.count({ where }),
        prisma.gratuityRule.findMany({
            where,
            orderBy: [
                { [sortBy]: sortOrder } as Prisma.GratuityRuleOrderByWithRelationInput,
                { id: "asc" },
            ],
            skip: (page - 1) * limit,
            take: limit,
            include: ruleInclude,
        }),
    ]);

    return {
        data,
        pagination: {
            page,
            limit,
            total,
            totalPages: Math.ceil(total / limit),
        },
    };
};

export const getGratuityRuleByIdService = async (companyId: string, id: string) => {
    const rule = await prisma.gratuityRule.findFirst({ where: { id, companyId }, include: ruleInclude });
    if (!rule) throw createHttpError(404, "Gratuity rule not found");
    return rule;
};

export const updateGratuityRuleService = async (companyId: string, id: string, data: UpdateGratuityRuleInput) => {
    const rule = await findRule(companyId, id);

    const message = checkRuleDays({
        wageDays: data.wageDays ?? rule.wageDays,
        monthDays: data.monthDays ?? rule.monthDays,
    });
    if (message) throw createHttpError(400, message);

    if (data.name) await assertUniqueRuleName(companyId, data.name, id);

    // Purani settlements ka snapshot save hai, rule badalne se unka amount nahi badalta
    return prisma.gratuityRule.update({ where: { id }, data: omitUndefined(data), include: ruleInclude });
};

export const updateGratuityRuleStatusService = async (companyId: string, id: string, isActive: boolean) => {
    await findRule(companyId, id);
    return prisma.gratuityRule.update({ where: { id }, data: { isActive }, include: ruleInclude });
};

export const deleteGratuityRuleService = async (companyId: string, id: string) => {
    const rule = await prisma.gratuityRule.findFirst({ where: { id, companyId }, include: ruleInclude });
    if (!rule) throw createHttpError(404, "Gratuity rule not found");

    if (rule._count.settlements > 0) {
        throw createHttpError(409, "Rule is used in settlements and cannot be deleted. Deactivate it instead.");
    }

    await prisma.gratuityRule.delete({ where: { id } });
};


// Settlements


const settlementInclude = {
    employee: {
        select: {
            id: true,
            name: true,
            email: true,
            employeeCode: true,
            designation: true,
            employmentType: true,
            branch: { select: { name: true } },
        },
    },
    rule: { select: { id: true, name: true, contractType: true, minServiceYears: true } },
    reviewedBy: { select: { id: true, name: true, email: true } },
} satisfies Prisma.GratuitySettlementInclude;

const findSettlement = async (companyId: string, id: string, db: Db = prisma) => {
    const settlement = await db.gratuitySettlement.findFirst({
        where: { id, companyId },
        include: settlementInclude,
    });
    if (!settlement) throw createHttpError(404, "Gratuity settlement not found");
    return settlement;
};

// GRT-0001, GRT-0002... Lock isliye ki do request ek saath aayein to line se chalein
const nextSettlementCode = async (tx: Db, companyId: string) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('gratuity_settlement'), hashtext(${companyId}))`;

    const last = await tx.gratuitySettlement.findFirst({
        where: { companyId, settlementCode: { startsWith: "GRT-" } },
        orderBy: { createdAt: "desc" }, // string sort 10000 ke baad toot jata hai
        select: { settlementCode: true },
    });

    const lastNumber = last ? Number.parseInt(last.settlementCode.slice(4), 10) || 0 : 0;
    return `GRT-${String(lastNumber + 1).padStart(4, "0")}`;
};

// Form me amount dikhane ke liye. Kuch save nahi hota
export const previewGratuityService = async (
    companyId: string,
    data: CreateGratuitySettlementInput,
) => {
    const calc = await prepareCalculation(
        companyId,
        {
            employeeId: data.employeeId,
            ruleId: data.ruleId,
            exitDate: new Date(data.exitDate),
            exitReason: data.exitReason,
        },
    );

    return {
        eligible: calc.eligible,

        joiningDate: calc.joiningDate,

        ruleName: calc.rule.name,

        basicSalary: calc.basicSalary,

        dearnessAllowance: calc.dearnessAllowance,

        wagesBase: calc.wagesBase,

        serviceYears: calc.serviceYears,

        minServiceYears: calc.minServiceYears,

        yearsCounted: calc.yearsCounted,

        grossAmount: calc.grossAmount,

        payableAmount: calc.payableAmount,

        ceilingApplied: calc.ceilingApplied,
    };
};

export const createGratuitySettlementService = (companyId: string, data: CreateGratuitySettlementInput) =>
    prisma.$transaction(async (tx) => {
        const code = await nextSettlementCode(tx, companyId); // sabse pehle lock

        const calc = await prepareCalculation(
            companyId,
            {
                employeeId: data.employeeId,
                ruleId: data.ruleId,
                exitDate: new Date(data.exitDate),
                exitReason: data.exitReason,
            },
            tx,
        );
        assertEligible(calc);

        const live = await tx.gratuitySettlement.findFirst({
            where: { companyId, employeeId: data.employeeId, status: { in: LIVE } },
            select: { settlementCode: true },
        });
        if (live) {
            throw createHttpError(409, `This employee already has a gratuity settlement (${live.settlementCode})`);
        }

        return tx.gratuitySettlement.create({
            data: {
                companyId,
                employeeId: data.employeeId,
                ruleId: data.ruleId,
                settlementCode: code,
                status: "DRAFT",
                exitDate: new Date(data.exitDate),
                exitReason: data.exitReason,
                notes: data.notes ?? null,
                ...snapshot(calc),
            },
            include: settlementInclude,
        });
    });

export const getGratuitySettlementsService = async (companyId: string, filters: GetGratuitySettlementsInput) => {
    const { page, limit, sortBy, sortOrder, search, status, employeeId, ruleId } = filters;

    const match = search ? ({ contains: search, mode: "insensitive" } as const) : undefined;

    const where: Prisma.GratuitySettlementWhereInput = {
        companyId,
        ...(employeeId ? { employeeId } : {}),
        ...(ruleId ? { ruleId } : {}),
        ...(status !== "ALL" ? { status } : {}),
        ...(match
            ? {
                OR: [
                    { settlementCode: match },
                    { employee: { name: match } },
                    { employee: { employeeCode: match } },
                ],
            }
            : {}),
    };

    const [total, data] = await prisma.$transaction([
        prisma.gratuitySettlement.count({ where }),
        prisma.gratuitySettlement.findMany({
            where,
            orderBy: [{ [sortBy]: sortOrder } as Prisma.GratuitySettlementOrderByWithRelationInput, { id: "asc" }],
            skip: (page - 1) * limit,
            take: limit,
            include: settlementInclude,
        }),
    ]);

    return { data, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } };
};

export const getGratuitySettlementByIdService = (companyId: string, id: string) =>
    findSettlement(companyId, id);

export const updateGratuitySettlementService = (
    companyId: string,
    id: string,
    data: UpdateGratuitySettlementInput,
) =>
    prisma.$transaction(async (tx) => {
        const settlement = await findSettlement(companyId, id, tx);

        if (settlement.status !== "DRAFT") {
            throw createHttpError(400, "Only draft settlements can be edited");
        }

        const input: PrepareInput = {
            employeeId: settlement.employeeId,
            ruleId: data.ruleId ?? settlement.ruleId,
            exitDate: data.exitDate ? new Date(data.exitDate) : settlement.exitDate,
            exitReason: data.exitReason ?? settlement.exitReason,
        };

        const calc = await prepareCalculation(companyId, input, tx);
        assertEligible(calc);

        return tx.gratuitySettlement.update({
            where: { id },
            data: omitUndefined({
                ruleId: input.ruleId,
                exitDate: input.exitDate,
                exitReason: input.exitReason,
                notes: data.notes,
                ...snapshot(calc),
            }),
            include: settlementInclude,
        });
    });

// DRAFT -> SUBMITTED. Submit par dobara hisaab, taaki rule ya employee badla ho to latest data jaye
export const submitGratuitySettlementService = (companyId: string, id: string) =>
    prisma.$transaction(async (tx) => {
        const settlement = await findSettlement(companyId, id, tx);

        if (settlement.status !== "DRAFT") {
            throw createHttpError(400, "Only draft settlements can be submitted");
        }

        const calc = await prepareCalculation(
            companyId,
            {
                employeeId: settlement.employeeId,
                ruleId: settlement.ruleId,
                exitDate: settlement.exitDate,
                exitReason: settlement.exitReason,
            },
            tx,
        );
        assertEligible(calc);

        return tx.gratuitySettlement.update({
            where: { id },
            data: { status: "SUBMITTED", submittedAt: new Date(), ...snapshot(calc) },
            include: settlementInclude,
        });
    });

// SUBMITTED -> APPROVED ya CANCELLED (reject)
export const reviewGratuitySettlementService = (
    companyId: string,
    id: string,
    reviewedById: string,
    data: ReviewGratuitySettlementInput,
) =>
    prisma.$transaction(async (tx) => {
        const settlement = await findSettlement(companyId, id, tx);

        if (settlement.status !== "SUBMITTED") {
            throw createHttpError(400, "Only submitted settlements can be reviewed");
        }
        if (settlement.employeeId === reviewedById) {
            throw createHttpError(403, "You cannot review your own gratuity settlement");
        }

        if (data.action === "REJECT") {
            return tx.gratuitySettlement.update({
                where: { id },
                data: {
                    status: "CANCELLED",
                    rejectionReason: data.rejectionReason,
                    reviewedById,
                    reviewedAt: new Date(),
                },
                include: settlementInclude,
            });
        }

        return tx.gratuitySettlement.update({
            where: { id },
            data: {
                status: "APPROVED",
                rejectionReason: null,
                reviewedById,
                reviewedAt: new Date(),
                ...(data.comments ? { notes: appendNote(settlement.notes, `Approval note: ${data.comments}`) } : {}),
            },
            include: settlementInclude,
        });
    });

// APPROVED -> PAID
export const payGratuitySettlementService = async (
    companyId: string,
    id: string,
    data: PayGratuitySettlementInput,
) => {
    const settlement = await findSettlement(companyId, id);

    if (settlement.status !== "APPROVED") {
        throw createHttpError(400, "Only approved settlements can be marked as paid");
    }

    return prisma.gratuitySettlement.update({
        where: { id },
        data: omitUndefined({
            status: "PAID" as const,
            paidAt: data.paidAt ? new Date(data.paidAt) : new Date(),
            paymentRef: data.paymentRef,
        }),
        include: settlementInclude,
    });
};

export const cancelGratuitySettlementService = (companyId: string, id: string, reason: string) =>
    prisma.$transaction(async (tx) => {
        const settlement = await findSettlement(companyId, id, tx);

        if (!CANCELLABLE.includes(settlement.status)) {
            throw createHttpError(400, "This settlement cannot be cancelled");
        }

        return tx.gratuitySettlement.update({
            where: { id },
            data: {
                status: "CANCELLED",
                notes: appendNote(settlement.notes, `Cancellation reason: ${reason}`),
            },
            include: settlementInclude,
        });
    });

export const deleteGratuitySettlementService = (companyId: string, id: string) =>
    prisma.$transaction(async (tx) => {
        const settlement = await findSettlement(companyId, id, tx);

        if (!DELETABLE.includes(settlement.status)) {
            throw createHttpError(400, "Only draft or cancelled settlements can be deleted");
        }

        await tx.gratuitySettlement.delete({ where: { id } });
    });