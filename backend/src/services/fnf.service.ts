import createHttpError from "http-errors";
import dayjs from "dayjs";
import utc from "dayjs/plugin/utc.js";
import { Decimal } from "decimal.js";
import type {
    FnfLineCategory,
    FnfLineType,
    FnfStatus,
    GratuityExitReason,
    Prisma,
} from "@prisma/client";

import { prisma } from "../config/db.js";
import { omitUndefined } from "../utilis/omitUndefined.js";
import { calculateEmployeePayroll } from "./payroll.service.js";
import {
    checkExitRules,
    type CreateFnfInput,
    type FnfLineInput,
    type GetFnfListInput,
    type PayFnfInput,
    type ReviewFnfInput,
    type UpdateFnfInput,
} from "../validations/fnf.validation.js";

dayjs.extend(utc);

type Db = Prisma.TransactionClient;

// =============================================================================
// Constants
// =============================================================================

const LIVE: FnfStatus[] = ["DRAFT", "SUBMITTED", "APPROVED", "PAID"];
const CANCELLABLE: FnfStatus[] = ["DRAFT", "SUBMITTED", "APPROVED"];
const DELETABLE: FnfStatus[] = ["DRAFT", "CANCELLED"];

// Company policy ke defaults. Baad me company settings me le jana
const POLICY = {
    leaveEncashmentDivisor: 26, // (Basic + DA) / 26 x din
    noticeRecoveryDivisor: 30, // Gross / 30 x kam bache din
    wagesDueWorkingDays: 2, // Code on Wages: last working day ke 2 working days
    gratuityDueDays: 30, // gratuity ka apna 30 din ka rule
};

const CATEGORY_LABEL: Record<FnfLineCategory, string> = {
    LAST_SALARY: "Last salary",
    LEAVE_ENCASHMENT: "Leave encashment",
    GRATUITY: "Gratuity",
    BONUS: "Bonus",
    INCENTIVE: "Incentive",
    NOTICE_RECOVERY: "Notice period recovery",
    ADVANCE_RECOVERY: "Advance recovery",
    ASSET_RECOVERY: "Asset recovery",
    TAX_ADJUSTMENT: "Tax adjustment",
    OTHER: "Other",
};

const CATEGORY_TYPE: Partial<Record<FnfLineCategory, FnfLineType>> = {
    LEAVE_ENCASHMENT: "EARNING",
    BONUS: "EARNING",
    INCENTIVE: "EARNING",
    ADVANCE_RECOVERY: "DEDUCTION",
    ASSET_RECOVERY: "DEDUCTION",
    TAX_ADJUSTMENT: "DEDUCTION",
};

const dec = (value: Prisma.Decimal | Decimal | number | string) => new Decimal(value.toString());
const isoDate = (date: Date) => dayjs.utc(date).format("YYYY-MM-DD");
const appendNote = (current: string | null, line: string) => [current, line].filter(Boolean).join("\n");

interface LineDraft {
    type: FnfLineType;
    category: FnfLineCategory;
    label: string;
    days: number | null;
    amount: number;
    isAuto: boolean;
    paidSeparately: boolean;
    sourceId: string | null;
    notes: string | null;
}

// =============================================================================
// Read helpers
// =============================================================================

const fnfInclude = {
    employee: {
        select: {
            id: true,
            name: true,
            email: true,
            employeeCode: true,
            designation: true,
            joiningDate: true,
            branch: { select: { name: true } },
        },
    },
    reviewedBy: { select: { id: true, name: true, email: true } },
    lines: { orderBy: [{ type: "asc" }, { createdAt: "asc" }] },
} satisfies Prisma.FnfSettlementInclude;

// Gratuity ki settlement ka status saath me dikhane ke liye
const getFnf = async (companyId: string, id: string, db: Db | typeof prisma = prisma) => {
    const fnf = await db.fnfSettlement.findFirst({ where: { id, companyId }, include: fnfInclude });
    if (!fnf) throw createHttpError(404, "FNF settlement not found");

    const gratuityLine = fnf.lines.find((line) => line.category === "GRATUITY");
    const gratuity = gratuityLine?.sourceId
        ? await db.gratuitySettlement.findFirst({
              where: { id: gratuityLine.sourceId, companyId },
              select: { id: true, settlementCode: true, status: true, payableAmount: true, paidAt: true },
          })
        : null;

    return { ...fnf, gratuity };
};

// PRV-0001 jaisa code. Lock isliye ki do request ek saath aayein to line se chalein
const nextFnfCode = async (tx: Db, companyId: string) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('fnf_settlement'), hashtext(${companyId}))`;

    const last = await tx.fnfSettlement.findFirst({
        where: { companyId, fnfCode: { startsWith: "FNF-" } },
        orderBy: { createdAt: "desc" },
        select: { fnfCode: true },
    });

    const lastNumber = last ? Number.parseInt(last.fnfCode.slice(4), 10) || 0 : 0;
    return `FNF-${String(lastNumber + 1).padStart(4, "0")}`;
};

const findDraft = async (tx: Db, companyId: string, id: string) => {
    const fnf = await tx.fnfSettlement.findFirst({
        where: { id, companyId },
        select: { id: true, employeeId: true, status: true },
    });
    if (!fnf) throw createHttpError(404, "FNF settlement not found");
    if (fnf.status !== "DRAFT") throw createHttpError(400, "Only draft settlements can be edited");
    return fnf;
};

// =============================================================================
// Due dates (weekly off aur holidays chhodkar working days)
// =============================================================================

const addWorkingDays = async (companyId: string, from: Date, count: number) => {
    const start = dayjs.utc(from);

    const [settings, holidays] = await Promise.all([
        prisma.companySettings.findUnique({ where: { companyId }, select: { weekOffDays: true } }),
        prisma.holiday.findMany({
            where: {
                companyId,
                isActive: true,
                startDate: { lte: start.add(45, "day").toDate() },
                endDate: { gte: start.toDate() },
            },
            select: { startDate: true, endDate: true },
        }),
    ]);

    const weekOff = settings?.weekOffDays ?? [0];
    const holidayKeys = new Set<string>();

    for (const holiday of holidays) {
        if (!holiday.startDate || !holiday.endDate) continue;
        const last = dayjs.utc(holiday.endDate);
        for (let d = dayjs.utc(holiday.startDate); !d.isAfter(last, "day"); d = d.add(1, "day")) {
            holidayKeys.add(d.format("YYYY-MM-DD"));
        }
    }

    let date = start;
    let remaining = count;

    for (let i = 0; i < 60 && remaining > 0; i++) {
        date = date.add(1, "day");
        if (!weekOff.includes(date.day()) && !holidayKeys.has(date.format("YYYY-MM-DD"))) remaining--;
    }

    return date.toDate();
};

const computeDueDates = async (companyId: string, lastWorkingDate: Date) => ({
    wagesDueDate: await addWorkingDays(companyId, lastWorkingDate, POLICY.wagesDueWorkingDays),
    gratuityDueDate: dayjs.utc(lastWorkingDate).add(POLICY.gratuityDueDays, "day").toDate(),
});

// =============================================================================
// Auto lines: last salary, notice recovery, gratuity
// =============================================================================

interface AutoInput {
    employeeId: string;
    exitReason: GratuityExitReason;
    lastWorkingDate: Date;
    noticePeriodDays: number;
    noticeServedDays: number;
    waiveNoticeRecovery: boolean;
}

// Sirf padhta hai, kuch save nahi karta. Isliye transaction se bahar chalta hai
const computeAutoLines = async (companyId: string, input: AutoInput) => {
    const lines: LineDraft[] = [];
    const warnings: string[] = [];
    const lwd = dayjs.utc(input.lastWorkingDate);

    const user = await prisma.user.findFirst({
        where: { id: input.employeeId, companyId },
        select: { grossSalary: true },
    });

    // 1. Last salary: payroll service se, last working day tak, bina save kiye
    try {
        const payroll = await calculateEmployeePayroll({
            userId: input.employeeId,
            companyId,
            month: lwd.month() + 1,
            year: lwd.year(),
            // payroll service local dayjs use karti hai, isliye local midnight
            endDate: dayjs(lwd.format("YYYY-MM-DD")).toDate(),
            persist: false,
            allowInactive: true,
        });

        if (payroll.status !== "DRAFT") {
            warnings.push(
                `Payroll for ${lwd.format("MMM YYYY")} is already ${payroll.status.toLowerCase()}. Last salary was not added. Add an adjustment line if needed.`,
            );
        } else if (payroll.netSalary > 0) {
            lines.push({
                type: "EARNING",
                category: "LAST_SALARY",
                label: `Salary for ${lwd.format("MMM YYYY")} up to ${lwd.format("DD MMM")}`,
                days: payroll.payableDays,
                amount: dec(payroll.netSalary).toDecimalPlaces(2).toNumber(),
                isAuto: true,
                paidSeparately: false,
                sourceId: null,
                notes: null,
            });
        }
    } catch (error) {
        const reason = error instanceof Error ? error.message : "unknown error";
        warnings.push(`Last salary could not be calculated (${reason}). Add it as an 'Other' earning.`);
    }

    // 2. Notice recovery: sirf resignation me, jab notice poora na kiya ho
    const shortfall = input.noticePeriodDays - input.noticeServedDays;
    if (input.exitReason === "RESIGNATION" && !input.waiveNoticeRecovery && shortfall > 0) {
        if (user?.grossSalary == null || user.grossSalary <= 0) {
            warnings.push("Employee gross salary is missing, so notice recovery could not be calculated.");
        } else {
            lines.push({
                type: "DEDUCTION",
                category: "NOTICE_RECOVERY",
                label: `Notice recovery (${shortfall} days short)`,
                days: shortfall,
                amount: dec(user.grossSalary).div(POLICY.noticeRecoveryDivisor).mul(shortfall).toDecimalPlaces(2).toNumber(),
                isAuto: true,
                paidSeparately: false,
                sourceId: null,
                notes: null,
            });
        }
    }

    // 3. Gratuity: employee ki live settlement se (amount wahin se aata hai)
    const gratuity = await prisma.gratuitySettlement.findFirst({
        where: {
            companyId,
            employeeId: input.employeeId,
            status: { in: ["DRAFT", "SUBMITTED", "APPROVED", "PAID"] },
        },
        select: { id: true, settlementCode: true, payableAmount: true, exitDate: true },
    });

    if (!gratuity) {
        warnings.push("No gratuity settlement found. If the employee is eligible, create one in Gratuity Settlements and refresh.");
    } else {
        if (isoDate(gratuity.exitDate) !== lwd.format("YYYY-MM-DD")) {
            warnings.push(`Gratuity ${gratuity.settlementCode} uses exit date ${isoDate(gratuity.exitDate)}, which differs from the last working day.`);
        }
        if (dec(gratuity.payableAmount).greaterThan(0)) {
            lines.push({
                type: "EARNING",
                category: "GRATUITY",
                label: `Gratuity (${gratuity.settlementCode})`,
                days: null,
                amount: dec(gratuity.payableAmount).toNumber(),
                isAuto: true,
                paidSeparately: true,
                sourceId: gratuity.id,
                notes: null,
            });
        }
    }

    return { lines, warnings };
};

// Auto lines hata kar naye likhta hai, manual lines ko haath nahi lagata
const replaceAutoLines = async (tx: Db, fnfId: string, lines: LineDraft[]) => {
    await tx.fnfLine.deleteMany({ where: { fnfId, isAuto: true } });
    if (lines.length) await tx.fnfLine.createMany({ data: lines.map((line) => ({ ...line, fnfId })) });
    return recomputeTotals(tx, fnfId);
};

// Wages (2 din) aur gratuity (30 din) ko alag rakhta hai
const recomputeTotals = async (tx: Db, fnfId: string) => {
    const lines = await tx.fnfLine.findMany({
        where: { fnfId },
        select: { type: true, amount: true, paidSeparately: true },
    });

    let wagesEarnings = new Decimal(0);
    let deductions = new Decimal(0);
    let gratuity = new Decimal(0);

    for (const line of lines) {
        const amount = dec(line.amount);
        if (line.paidSeparately) gratuity = gratuity.plus(amount);
        else if (line.type === "EARNING") wagesEarnings = wagesEarnings.plus(amount);
        else deductions = deductions.plus(amount);
    }

    const wagesNet = wagesEarnings.minus(deductions);

    await tx.fnfSettlement.update({
        where: { id: fnfId },
        data: {
            totalEarnings: wagesEarnings.plus(gratuity).toFixed(2),
            totalDeductions: deductions.toFixed(2),
            wagesNet: wagesNet.toFixed(2),
            gratuityAmount: gratuity.toFixed(2),
            netPayable: wagesNet.plus(gratuity).toFixed(2),
        },
    });

    return wagesNet;
};

// =============================================================================
// Manual lines
// =============================================================================

const resolveManualLine = async (tx: Db, companyId: string, employeeId: string, input: FnfLineInput) => {
    const type: FnfLineType = CATEGORY_TYPE[input.category] ?? input.type ?? "EARNING";
    let amount = input.amount ?? 0;
    let days: number | null = null;

    if (input.category === "LEAVE_ENCASHMENT") {
        const user = await tx.user.findFirst({
            where: { id: employeeId, companyId },
            select: { basicSalary: true, dearnessAllowance: true },
        });
        const wages = dec(user?.basicSalary ?? 0).plus(dec(user?.dearnessAllowance ?? 0));
        if (!wages.greaterThan(0)) {
            throw createHttpError(400, "Employee Basic Salary and DA are missing or zero");
        }

        days = input.days ?? 0;
        amount = wages.div(POLICY.leaveEncashmentDivisor).mul(days).toDecimalPlaces(2).toNumber();
    }

    const base = CATEGORY_LABEL[input.category];
    const label = input.label || (days !== null ? `${base} (${days} days)` : base);

    return { type, category: input.category, label, days, amount, notes: input.notes ?? null };
};

export const addFnfLineService = (companyId: string, id: string, input: FnfLineInput) =>
    prisma.$transaction(async (tx) => {
        const fnf = await findDraft(tx, companyId, id);
        const line = await resolveManualLine(tx, companyId, fnf.employeeId, input);

        await tx.fnfLine.create({
            data: { fnfId: id, ...line, isAuto: false, paidSeparately: false, sourceId: null },
        });
        await recomputeTotals(tx, id);

        return getFnf(companyId, id, tx);
    });

const findManualLine = async (tx: Db, fnfId: string, lineId: string) => {
    const line = await tx.fnfLine.findFirst({ where: { id: lineId, fnfId } });
    if (!line) throw createHttpError(404, "FNF line not found");
    if (line.isAuto) {
        throw createHttpError(400, "Auto lines are recalculated. Change the exit details or refresh instead");
    }
    return line;
};

export const updateFnfLineService = (companyId: string, id: string, lineId: string, input: FnfLineInput) =>
    prisma.$transaction(async (tx) => {
        const fnf = await findDraft(tx, companyId, id);
        await findManualLine(tx, id, lineId);

        const line = await resolveManualLine(tx, companyId, fnf.employeeId, input);
        await tx.fnfLine.update({ where: { id: lineId }, data: line });
        await recomputeTotals(tx, id);

        return getFnf(companyId, id, tx);
    });

export const deleteFnfLineService = (companyId: string, id: string, lineId: string) =>
    prisma.$transaction(async (tx) => {
        await findDraft(tx, companyId, id);
        await findManualLine(tx, id, lineId);

        await tx.fnfLine.delete({ where: { id: lineId } });
        await recomputeTotals(tx, id);

        return getFnf(companyId, id, tx);
    });

// =============================================================================
// Create / read / update
// =============================================================================

export const createFnfService = async (companyId: string, createdById: string, data: CreateFnfInput) => {
    const employee = await prisma.user.findFirst({
        where: { id: data.employeeId, companyId },
        select: { id: true, joiningDate: true },
    });
    if (!employee) throw createHttpError(400, "Employee not found in this company");

    const lastWorkingDate = new Date(data.lastWorkingDate);
    if (employee.joiningDate && lastWorkingDate < employee.joiningDate) {
        throw createHttpError(400, "Last working day cannot be before the joining date");
    }

    // Padhne wala kaam transaction se pehle
    const due = await computeDueDates(companyId, lastWorkingDate);
    const auto = await computeAutoLines(companyId, {
        employeeId: data.employeeId,
        exitReason: data.exitReason,
        lastWorkingDate,
        noticePeriodDays: data.noticePeriodDays,
        noticeServedDays: data.noticeServedDays,
        waiveNoticeRecovery: data.waiveNoticeRecovery,
    });

    return prisma.$transaction(async (tx) => {
        const code = await nextFnfCode(tx, companyId); // sabse pehle lock

        const live = await tx.fnfSettlement.findFirst({
            where: { companyId, employeeId: data.employeeId, status: { in: LIVE } },
            select: { fnfCode: true },
        });
        if (live) throw createHttpError(409, `This employee already has an FNF settlement (${live.fnfCode})`);

        const created = await tx.fnfSettlement.create({
            data: {
                companyId,
                employeeId: data.employeeId,
                fnfCode: code,
                exitReason: data.exitReason,
                resignationDate: new Date(data.resignationDate),
                lastWorkingDate,
                noticePeriodDays: data.noticePeriodDays,
                noticeServedDays: data.noticeServedDays,
                waiveNoticeRecovery: data.waiveNoticeRecovery,
                notes: data.notes ?? null,
                createdById,
                ...due,
            },
            select: { id: true },
        });

        await replaceAutoLines(tx, created.id, auto.lines);

        return { fnf: await getFnf(companyId, created.id, tx), warnings: auto.warnings };
    });
};

export const getFnfListService = async (companyId: string, filters: GetFnfListInput) => {
    const { page, limit, sortBy, sortOrder, search, status, employeeId } = filters;
    const match = search ? ({ contains: search, mode: "insensitive" } as const) : undefined;

    const where: Prisma.FnfSettlementWhereInput = {
        companyId,
        ...(employeeId ? { employeeId } : {}),
        ...(status !== "ALL" ? { status } : {}),
        ...(match
            ? { OR: [{ fnfCode: match }, { employee: { name: match } }, { employee: { employeeCode: match } }] }
            : {}),
    };

    const [total, data] = await prisma.$transaction([
        prisma.fnfSettlement.count({ where }),
        prisma.fnfSettlement.findMany({
            where,
            orderBy: [{ [sortBy]: sortOrder } as Prisma.FnfSettlementOrderByWithRelationInput, { id: "asc" }],
            skip: (page - 1) * limit,
            take: limit,
            include: {
                employee: fnfInclude.employee,
                reviewedBy: fnfInclude.reviewedBy,
            },
        }),
    ]);

    return { data, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } };
};

export const getFnfByIdService = (companyId: string, id: string) => getFnf(companyId, id);

// Update aur refresh dono yahi hain. Refresh = khaali data ke saath update
export const updateFnfService = async (companyId: string, id: string, data: UpdateFnfInput) => {
    const current = await getFnf(companyId, id);
    if (current.status !== "DRAFT") throw createHttpError(400, "Only draft settlements can be edited");

    const merged = {
        exitReason: data.exitReason ?? current.exitReason,
        resignationDate: data.resignationDate ?? isoDate(current.resignationDate),
        lastWorkingDate: data.lastWorkingDate ?? isoDate(current.lastWorkingDate),
        noticePeriodDays: data.noticePeriodDays ?? current.noticePeriodDays,
        noticeServedDays: data.noticeServedDays ?? current.noticeServedDays,
        waiveNoticeRecovery: data.waiveNoticeRecovery ?? current.waiveNoticeRecovery,
    };

    const message = checkExitRules(merged);
    if (message) throw createHttpError(400, message);

    const lastWorkingDate = new Date(merged.lastWorkingDate);
    if (current.employee.joiningDate && lastWorkingDate < current.employee.joiningDate) {
        throw createHttpError(400, "Last working day cannot be before the joining date");
    }

    const due = await computeDueDates(companyId, lastWorkingDate);
    const auto = await computeAutoLines(companyId, {
        employeeId: current.employeeId,
        exitReason: merged.exitReason,
        lastWorkingDate,
        noticePeriodDays: merged.noticePeriodDays,
        noticeServedDays: merged.noticeServedDays,
        waiveNoticeRecovery: merged.waiveNoticeRecovery,
    });

    return prisma.$transaction(async (tx) => {
        await findDraft(tx, companyId, id); // dobara check, beech me status badla ho to

        await tx.fnfSettlement.update({
            where: { id },
            data: omitUndefined({
                exitReason: data.exitReason,
                resignationDate: data.resignationDate ? new Date(data.resignationDate) : undefined,
                lastWorkingDate: data.lastWorkingDate ? lastWorkingDate : undefined,
                noticePeriodDays: data.noticePeriodDays,
                noticeServedDays: data.noticeServedDays,
                waiveNoticeRecovery: data.waiveNoticeRecovery,
                notes: data.notes,
                ...due,
            }),
        });

        await replaceAutoLines(tx, id, auto.lines);

        return { fnf: await getFnf(companyId, id, tx), warnings: auto.warnings };
    });
};

// =============================================================================
// Workflow: DRAFT -> SUBMITTED -> APPROVED -> PAID
// =============================================================================

export const submitFnfService = async (companyId: string, id: string) => {
    const current = await getFnf(companyId, id);
    if (current.status !== "DRAFT") throw createHttpError(400, "Only draft settlements can be submitted");

    if (dayjs.utc(current.lastWorkingDate).isAfter(dayjs.utc(), "day")) {
        throw createHttpError(400, "FNF can be submitted only on or after the last working day");
    }

    // Submit par latest data se dobara hisaab
    const auto = await computeAutoLines(companyId, {
        employeeId: current.employeeId,
        exitReason: current.exitReason,
        lastWorkingDate: current.lastWorkingDate,
        noticePeriodDays: current.noticePeriodDays,
        noticeServedDays: current.noticeServedDays,
        waiveNoticeRecovery: current.waiveNoticeRecovery,
    });

    return prisma.$transaction(async (tx) => {
        await findDraft(tx, companyId, id);

        const wagesNet = await replaceAutoLines(tx, id, auto.lines);
        if (wagesNet.lessThan(0)) {
            throw createHttpError(
                400,
                `Deductions exceed earnings by ${wagesNet.abs().toFixed(2)}. Reduce the deductions or recover the amount separately`,
            );
        }

        await tx.fnfSettlement.update({ where: { id }, data: { status: "SUBMITTED", submittedAt: new Date() } });

        return { fnf: await getFnf(companyId, id, tx), warnings: auto.warnings };
    });
};

export const reviewFnfService = (companyId: string, id: string, reviewedById: string, data: ReviewFnfInput) =>
    prisma.$transaction(async (tx) => {
        const fnf = await getFnf(companyId, id, tx);

        if (fnf.status !== "SUBMITTED") throw createHttpError(400, "Only submitted settlements can be reviewed");
        if (fnf.employeeId === reviewedById) throw createHttpError(403, "You cannot review your own FNF settlement");

        if (data.action === "REJECT") {
            await tx.fnfSettlement.update({
                where: { id },
                data: { status: "CANCELLED", rejectionReason: data.rejectionReason, reviewedById, reviewedAt: new Date() },
            });
        } else {
            await tx.fnfSettlement.update({
                where: { id },
                data: {
                    status: "APPROVED",
                    rejectionReason: null,
                    reviewedById,
                    reviewedAt: new Date(),
                    ...(data.comments ? { notes: appendNote(fnf.notes, `Approval note: ${data.comments}`) } : {}),
                },
            });
        }

        return getFnf(companyId, id, tx);
    });

// Sirf wages wala hissa paid hota hai. Gratuity apni settlement se paid hoti hai
export const payFnfService = async (companyId: string, id: string, data: PayFnfInput) => {
    const fnf = await getFnf(companyId, id);

    if (fnf.status !== "APPROVED") throw createHttpError(400, "Only approved settlements can be marked as paid");

    const paidAt = data.paidAt ? new Date(data.paidAt) : new Date();
    const paidDay = dayjs.utc(paidAt).startOf("day");

    if (paidDay.isBefore(dayjs.utc(fnf.lastWorkingDate))) {
        throw createHttpError(400, "Payment date cannot be before the last working day");
    }
    if (fnf.reviewedAt && paidDay.isBefore(dayjs.utc(fnf.reviewedAt).startOf("day"))) {
        throw createHttpError(400, "Payment date cannot be before the approval date");
    }

    await prisma.fnfSettlement.update({
        where: { id },
        data: { status: "PAID", paidAt, paymentRef: data.paymentRef, paymentMethod: data.paymentMethod ?? null },
    });

    return getFnf(companyId, id);
};

export const cancelFnfService = (companyId: string, id: string, reason: string) =>
    prisma.$transaction(async (tx) => {
        const fnf = await getFnf(companyId, id, tx);

        if (!CANCELLABLE.includes(fnf.status)) throw createHttpError(400, "This settlement cannot be cancelled");

        await tx.fnfSettlement.update({
            where: { id },
            data: { status: "CANCELLED", notes: appendNote(fnf.notes, `Cancellation reason: ${reason}`) },
        });

        return getFnf(companyId, id, tx);
    });

export const deleteFnfService = (companyId: string, id: string) =>
    prisma.$transaction(async (tx) => {
        const fnf = await getFnf(companyId, id, tx);

        if (!DELETABLE.includes(fnf.status)) throw createHttpError(400, "Only draft or cancelled settlements can be deleted");

        await tx.fnfSettlement.delete({ where: { id } }); // lines cascade se hat jati hain
    });