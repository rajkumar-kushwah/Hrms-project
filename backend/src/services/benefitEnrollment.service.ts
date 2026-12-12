import createHttpError from "http-errors";
import type { BenefitEnrollmentStatus, BenefitPlan, Prisma } from "@prisma/client";

import { prisma } from "../config/db.js";
import { omitUndefined } from "../utilis/omitUndefined.js";
import type {
    CreateBenefitEnrollmentInput,
    DependentInput,
    GetBenefitEnrollmentsInput,
    ReviewBenefitEnrollmentInput,
    UpdateBenefitEnrollmentInput,
} from "../validations/benefitEnrollment.validation.js";
import dayjs from "dayjs";
import utc from "dayjs/plugin/utc.js";

dayjs.extend(utc);

type Db = Prisma.TransactionClient;


// Constants & helpers




// Is status me kya allowed hai (ek jagah, sab functions yahin se padhte hain)
const EDITABLE: BenefitEnrollmentStatus[] = ["DRAFT", "PENDING"];
const CANCELLABLE: BenefitEnrollmentStatus[] = ["DRAFT", "PENDING", "ACTIVE"];
const DELETABLE: BenefitEnrollmentStatus[] = ["DRAFT", "REJECTED", "CANCELLED"];
const OPEN: BenefitEnrollmentStatus[] = ["DRAFT", "PENDING", "ACTIVE"]; // duplicate check ke liye

const PARENT_RELATIONS = new Set(["FATHER", "MOTHER", "FATHER_IN_LAW", "MOTHER_IN_LAW"]);

const startOfToday = () => dayjs.utc().startOf("day").toDate();
const addDays = (date: Date, days: number) => dayjs.utc(date).add(days, "day").toDate();
const isoDate = (date: Date) => dayjs.utc(date).format("YYYY-MM-DD");

const appendNote = (current: string | null, line: string) => [current, line].filter(Boolean).join("\n");

// "Full Time" / "full-time" / "FULL_TIME" teeno ek hi maane jayein
const normalizeType = (value: string) => value.trim().toUpperCase().replace(/[\s-]+/g, "_");

const enrollmentInclude = {
    employee: {
        select: {
            id: true,
            name: true,
            email: true,
            employeeCode: true,
            designation: true,
            employmentType: true,
            joiningDate: true,
            branch: { select: { name: true } },
        },
    },
    plan: {
        include: {
            provider: { select: { id: true, name: true, code: true, providerType: true } },
        },
    },
    dependents: true,
    createdBy: { select: { id: true, name: true, email: true } },
    reviewedBy: { select: { id: true, name: true, email: true } },
} satisfies Prisma.BenefitEnrollmentInclude;

const searchFields = (search: string): Prisma.BenefitEnrollmentWhereInput[] => {
    const match = { contains: search, mode: "insensitive" } as const;
    return [
        { enrollmentCode: match },
        { employee: { name: match } },
        { employee: { employeeCode: match } },
        { plan: { name: match } },
    ];
};

const buildWhere = (
    companyId: string,
    { employeeId, planId, status, search }: GetBenefitEnrollmentsInput,
): Prisma.BenefitEnrollmentWhereInput => ({
    companyId,
    ...(employeeId ? { employeeId } : {}),
    ...(planId ? { planId } : {}),
    ...(status !== "ALL" ? { status } : {}),
    ...(search ? { OR: searchFields(search) } : {}),
});

const findEnrollment = async (companyId: string, id: string, db: Db = prisma) => {
    const enrollment = await db.benefitEnrollment.findFirst({
        where: { id, companyId },
        include: enrollmentInclude,
    });
    if (!enrollment) throw createHttpError(404, "Benefit enrollment not found");
    return enrollment;
};

// ENR-0001, ENR-0002... Lock isliye ki do HR ek saath enroll karein to line se chalein
const nextEnrollmentCode = async (tx: Db, companyId: string) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('benefit_enrollment'), hashtext(${companyId}))`;

    const last = await tx.benefitEnrollment.findFirst({
        where: { companyId, enrollmentCode: { startsWith: "ENR-" } },
        orderBy: { createdAt: "desc" }, // string sort 10000 ke baad toot jata hai
        select: { enrollmentCode: true },
    });

    const lastNumber = last ? Number.parseInt(last.enrollmentCode.slice(4), 10) || 0 : 0;
    return `ENR-${String(lastNumber + 1).padStart(4, "0")}`;
};


// Validations (create, update aur approve teeno yahi use karte hain)


const validateEmployee = async (companyId: string, employeeId: string, db: Db) => {
    const employee = await db.user.findFirst({
        where: { id: employeeId, companyId, isActive: true, employmentStatus: "ACTIVE" },
        select: { id: true, joiningDate: true, employmentType: true },
    });
    if (!employee) throw createHttpError(400, "Employee not found or inactive in this company");
    return employee;
};

const validatePlan = async (companyId: string, planId: string, db: Db) => {
    const plan = await db.benefitPlan.findFirst({
        where: { id: planId, companyId, isActive: true, provider: { isActive: true } },
    });
    if (!plan) throw createHttpError(400, "Benefit plan not found or inactive");
    return plan;
};

const validateEligibility = (
    employee: { joiningDate: Date | null; employmentType: string | null },
    plan: Pick<BenefitPlan, "minTenureDays" | "eligibleEmployeeTypes">,
    enrollmentDate: Date,
) => {
    if (plan.eligibleEmployeeTypes.length > 0) {
        const allowed = plan.eligibleEmployeeTypes.map(normalizeType);
        const type = employee.employmentType ? normalizeType(employee.employmentType) : null;

        if (!type || !allowed.includes(type)) {
            throw createHttpError(400, "Employee employment type is not eligible for this plan");
        }
    }

    if (plan.minTenureDays > 0) {
        if (!employee.joiningDate) {
            throw createHttpError(400, "Employee joining date is required to verify eligibility");
        }

        const tenureDays = dayjs.utc(enrollmentDate).diff(dayjs.utc(employee.joiningDate), "day");
        if (tenureDays < plan.minTenureDays) {
            throw createHttpError(
                400,
                `Employee must complete ${plan.minTenureDays} days of service (completed ${Math.max(tenureDays, 0)})`,
            );
        }
    }
};

const assertCoverageDates = (
    plan: Pick<BenefitPlan, "waitingPeriodDays" | "policyStartDate" | "policyEndDate">,
    enrollmentDate: Date,
    effectiveDate: Date,
    endDate: Date | null,
) => {
    const earliest = addDays(enrollmentDate, plan.waitingPeriodDays);
    if (effectiveDate < earliest) {
        throw createHttpError(
            400,
            `Coverage cannot start before ${isoDate(earliest)} (${plan.waitingPeriodDays}-day waiting period)`,
        );
    }
    if (plan.policyStartDate && effectiveDate < plan.policyStartDate) {
        throw createHttpError(400, "Coverage start date is before the policy start date");
    }
    if (plan.policyEndDate && effectiveDate > plan.policyEndDate) {
        throw createHttpError(400, "Coverage start date is after the policy end date");
    }
    if (endDate) {
        if (endDate < effectiveDate) {
            throw createHttpError(400, "End date must be after or equal to effective date");
        }
        if (plan.policyEndDate && endDate > plan.policyEndDate) {
            throw createHttpError(400, "Enrollment end date cannot exceed policy end date");
        }
    }
};

const validateDependents = (
    dependents: DependentInput[],
    plan: Pick<
        BenefitPlan,
        "coverageType" | "coversSpouse" | "coversChildren" | "coversParents" | "maxSpouse" | "maxChildren" | "maxParents"
    >,
) => {
    const covered = dependents.filter((dependent) => dependent.isCovered);
    if (covered.length === 0) return;

    if (plan.coverageType === "INDIVIDUAL") {
        throw createHttpError(400, "This is an individual plan and does not cover dependents");
    }
    if (covered.some((dependent) => dependent.relationship === "OTHER")) {
        throw createHttpError(400, "Relationship 'Other' cannot be covered under this plan");
    }

    const groups = [
        {
            label: "spouse",
            allowed: plan.coversSpouse,
            max: plan.maxSpouse,
            count: covered.filter((d) => d.relationship === "SPOUSE").length,
        },
        {
            label: "children",
            allowed: plan.coversChildren,
            max: plan.maxChildren,
            count: covered.filter((d) => d.relationship === "CHILD").length,
        },
        {
            label: "parents",
            allowed: plan.coversParents,
            max: plan.maxParents,
            count: covered.filter((d) => PARENT_RELATIONS.has(d.relationship)).length,
        },
    ];

    for (const group of groups) {
        if (group.count === 0) continue;
        if (!group.allowed) throw createHttpError(400, `This plan does not cover ${group.label}`);
        if (group.count > group.max) {
            throw createHttpError(400, `This plan allows at most ${group.max} ${group.label}`);
        }
    }
};

const assertNoDuplicate = async (tx: Db, companyId: string, employeeId: string, planId: string) => {
    const existing = await tx.benefitEnrollment.findFirst({
        where: { companyId, employeeId, planId, status: { in: OPEN } },
        select: { id: true },
    });
    if (existing) {
        throw createHttpError(409, "Employee already has a pending or active enrollment for this plan");
    }
};

// Premium ka snapshot. Decimal se, taaki paise me rounding galti na ho
const splitPremium = (plan: Pick<BenefitPlan, "premiumPerEmployee" | "employerSharePercent">) => {
    const total = plan.premiumPerEmployee;
    const employer = total.mul(plan.employerSharePercent).div(100).toDecimalPlaces(2);

    return {
        totalPremium: total,
        employerContribution: employer,
        employeeContribution: total.minus(employer),
    };
};

const toDependentData = (dependent: DependentInput) => ({
    firstName: dependent.firstName,
    lastName: dependent.lastName ?? null,
    relationship: dependent.relationship,
    dateOfBirth: new Date(dependent.dateOfBirth),
    gender: dependent.gender ?? null,
    isCovered: dependent.isCovered,
});


// Services


export const createBenefitEnrollmentService = (
    companyId: string,
    createdById: string,
    data: CreateBenefitEnrollmentInput,
) =>
    prisma.$transaction(async (tx) => {
        // Sabse pehle lock: iske baad ke saare checks aur insert line se chalte hain
        const code = await nextEnrollmentCode(tx, companyId);

        const enrollmentDate = data.enrollmentDate ? new Date(data.enrollmentDate) : startOfToday();
        const effectiveDate = new Date(data.effectiveDate);
        const endDate = data.endDate ? new Date(data.endDate) : null;

        const employee = await validateEmployee(companyId, data.employeeId, tx);
        const plan = await validatePlan(companyId, data.planId, tx);

        validateEligibility(employee, plan, enrollmentDate);
        assertCoverageDates(plan, enrollmentDate, effectiveDate, endDate);
        validateDependents(data.dependents, plan);
        await assertNoDuplicate(tx, companyId, data.employeeId, data.planId);

        return tx.benefitEnrollment.create({
            data: {
                companyId,
                employeeId: data.employeeId,
                planId: data.planId,
                enrollmentCode: code,
                enrollmentType: data.enrollmentType,
                status: "PENDING",
                enrollmentDate,
                effectiveDate,
                endDate: endDate ?? plan.policyEndDate, // na diya to policy ke saath khatam
                ...splitPremium(plan),
                premiumFrequency: plan.premiumFrequency,
                currency: plan.currency,
                notes: data.notes ?? null,
                createdById,
                dependents: { create: data.dependents.map(toDependentData) },
            },
            include: enrollmentInclude,
        });
    });

export const getBenefitEnrollmentsService = async (companyId: string, filters: GetBenefitEnrollmentsInput) => {
    const { page, limit, sortBy, sortOrder } = filters;
    const where = buildWhere(companyId, filters);

    const [total, data] = await prisma.$transaction([
        prisma.benefitEnrollment.count({ where }),
        prisma.benefitEnrollment.findMany({
            where,
            orderBy: [{ [sortBy]: sortOrder } as Prisma.BenefitEnrollmentOrderByWithRelationInput, { id: "asc" }],
            skip: (page - 1) * limit,
            take: limit,
            include: enrollmentInclude,
        }),
    ]);

    return {
        data,
        pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
};

export const getBenefitEnrollmentByIdService = (companyId: string, id: string) =>
    findEnrollment(companyId, id);

export const updateBenefitEnrollmentService = (
    companyId: string,
    id: string,
    data: UpdateBenefitEnrollmentInput,
) =>
    prisma.$transaction(async (tx) => {
        const enrollment = await findEnrollment(companyId, id, tx);

        if (!EDITABLE.includes(enrollment.status)) {
            throw createHttpError(400, "Only draft or pending enrollments can be updated");
        }

        const plan = await validatePlan(companyId, enrollment.planId, tx);

        const effectiveDate = data.effectiveDate ? new Date(data.effectiveDate) : enrollment.effectiveDate;
        const endDate =
            data.endDate === undefined
                ? enrollment.endDate
                : data.endDate
                    ? new Date(data.endDate)
                    : plan.policyEndDate; // clear kiya to policy end tak

        validateEligibility(enrollment.employee, plan, enrollment.enrollmentDate);
        assertCoverageDates(plan, enrollment.enrollmentDate, effectiveDate, endDate);

        if (data.dependents) {
            validateDependents(data.dependents, plan);

            await tx.benefitDependent.deleteMany({ where: { enrollmentId: id } });
            await tx.benefitDependent.createMany({
                data: data.dependents.map((dependent) => ({ ...toDependentData(dependent), enrollmentId: id })),
            });
        }

        return tx.benefitEnrollment.update({
            where: { id },
            data: omitUndefined({
                effectiveDate: data.effectiveDate ? effectiveDate : undefined,
                endDate: data.endDate === undefined ? undefined : endDate,
                notes: data.notes,
            }),
            include: enrollmentInclude,
        });
    });

    
export const reviewBenefitEnrollmentService = (
    companyId: string,
    id: string,
    reviewedById: string,
    data: ReviewBenefitEnrollmentInput,
) =>
    prisma.$transaction(async (tx) => {
        const enrollment = await findEnrollment(companyId, id, tx);

        if (enrollment.status !== "PENDING") {
            throw createHttpError(400, "Only pending enrollments can be reviewed");
        }

        if (data.action === "REJECT") {
            return tx.benefitEnrollment.update({
                where: { id },
                data: {
                    status: "REJECTED",
                    rejectionReason: data.rejectionReason,
                    reviewedById,
                    reviewedAt: new Date(),
                },
                include: enrollmentInclude,
            });
        }

        // Approve: create ke baad employee ya plan badal gaya ho sakta hai
        await validateEmployee(companyId, enrollment.employeeId, tx);
        const plan = await validatePlan(companyId, enrollment.planId, tx);

        // Enrollment ki apni end date (na ho to policy ki) nikal chuki ho to approve nahi
        const lastDay = enrollment.endDate ?? plan.policyEndDate;
        if (lastDay && lastDay < startOfToday()) {
            throw createHttpError(400, "This coverage period has already ended, so the enrollment cannot be approved");
        }

        return tx.benefitEnrollment.update({
            where: { id },
            data: {
                status: "ACTIVE", // coverage ki shuruaat effectiveDate se maani jayegi
                rejectionReason: null,
                reviewedById,
                reviewedAt: new Date(),
                ...(data.comments ? { notes: appendNote(enrollment.notes, `Approval note: ${data.comments}`) } : {}),
            },
            include: enrollmentInclude,
        });
    });


export const cancelBenefitEnrollmentService = (companyId: string, id: string, reason: string) =>
    prisma.$transaction(async (tx) => {
        const enrollment = await findEnrollment(companyId, id, tx);

        if (!CANCELLABLE.includes(enrollment.status)) {
            throw createHttpError(400, "This enrollment cannot be cancelled");
        }

        return tx.benefitEnrollment.update({
            where: { id },
            data: {
                status: "CANCELLED",
                notes: appendNote(enrollment.notes, `Cancellation reason: ${reason}`),
            },
            include: enrollmentInclude,
        });
    });

export const deleteBenefitEnrollmentService = (companyId: string, id: string) =>
    prisma.$transaction(async (tx) => {
        const enrollment = await findEnrollment(companyId, id, tx);

        if (!DELETABLE.includes(enrollment.status)) {
            throw createHttpError(400, "Only draft, rejected or cancelled enrollments can be deleted");
        }

        await tx.benefitEnrollment.delete({ where: { id } });
    });