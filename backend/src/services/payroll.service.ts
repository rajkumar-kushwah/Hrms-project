import dayjs, { type Dayjs } from "dayjs";
import minMax from "dayjs/plugin/minMax.js";
import { Decimal } from "decimal.js";
import createHttpError from "http-errors";
import pLimit from "p-limit";

import { prisma } from "../config/db.js";
import { getLockedPayrollIfExists } from "./Payrollstatus.service.js";
import { getUserDisplayName, isEmployeeRole } from "../utilis/roleUtils.js";

dayjs.extend(minMax);


// Types and constants


export interface PayrollInput {
    userId: string;
    companyId: string;
    month: number;
    year: number;
    endDate?: Date | undefined; // FNF: last working day tak hi hisaab
    persist?: boolean | undefined; // false = Payroll row save nahi hoti
    allowInactive?: boolean | undefined; // FNF: exit ke baad bhi chale
}

type SalaryHistoryItem = {
    effectiveDate: Date;
    previousData: unknown;
    newData: unknown;
    createdAt: Date;
};

type LeaveDayType = "PAID" | "UNPAID";
type DayKeys = Set<string>;

const MONEY_PRECISION = 2;
const PAYROLL_CONCURRENCY = 5;
const PRESENT_STATUSES = new Set(["Present", "Late"]);
const HALF_DAY_STATUS = "Half-day";


// Helpers


const money = (value: Decimal.Value): Decimal =>
    new Decimal(value).toDecimalPlaces(MONEY_PRECISION, Decimal.ROUND_HALF_UP);

const toNumber = (value: Decimal): number => Number(value.toFixed(MONEY_PRECISION));

const dateKey = (date: Date | Dayjs): string => dayjs(date).format("YYYY-MM-DD");

const isValidPeriod = (month: number, year: number): boolean =>
    Number.isInteger(month) && month >= 1 && month <= 12 && Number.isInteger(year) && year >= 2000;

const getMonthRange = (month: number, year: number) => {
    if (!isValidPeriod(month, year)) {
        throw createHttpError(400, "Invalid payroll month or year");
    }

    const start = dayjs(new Date(year, month - 1, 1)).startOf("month");

    return { start, end: start.endOf("month"), totalDaysInMonth: start.daysInMonth() };
};

// from se to tak har din (dono shamil)
const eachDay = (from: Dayjs, to: Dayjs): Dayjs[] => {
    const days: Dayjs[] = [];

    for (let day = from.startOf("day"); !day.isAfter(to, "day"); day = day.add(1, "day")) {
        days.push(day);
    }

    return days;
};

const parseWeekOffDays = (value: unknown): number[] => {
    if (!Array.isArray(value)) return [0];

    const days = value.filter(
        (day): day is number => typeof day === "number" && Number.isInteger(day) && day >= 0 && day <= 6,
    );

    return [...new Set(days)];
};

const isWeekOff = (date: Dayjs, weekOffDays: number[]) => weekOffDays.includes(date.day());


// Holidays


const getCompanyHolidayDates = async (companyId: string, start: Dayjs, end: Dayjs): Promise<DayKeys> => {
    const holidays = await prisma.holiday.findMany({
        where: {
            companyId,
            isActive: true,
            startDate: { lte: end.toDate() },
            endDate: { gte: start.toDate() },
        },
        select: { startDate: true, endDate: true },
    });

    const dates: DayKeys = new Set();

    for (const { startDate, endDate } of holidays) {
        if (!startDate || !endDate) continue;

        const from = dayjs.max([dayjs(startDate).startOf("day"), start]) ?? start;
        const to = dayjs.min([dayjs(endDate).startOf("day"), end]) ?? end;

        for (const day of eachDay(from, to)) dates.add(dateKey(day));
    }

    return dates;
};


// Salary history (increment ke baad salary badalti hai)


// effectiveDate aur createdAt ke hisaab se purane se naya
const getEmployeeSalaryHistory = (userId: string, companyId: string): Promise<SalaryHistoryItem[]> =>
    prisma.employeeCareerHistory.findMany({
        where: {
            employeeId: userId,
            companyId,
            upgrade: { is: { status: "APPLIED", changedFields: { has: "grossSalary" } } },
        },
        select: { effectiveDate: true, previousData: true, newData: true, createdAt: true },
        orderBy: [{ effectiveDate: "asc" }, { createdAt: "asc" }],
    });

const getSalaryValue = (data: unknown): number | null => {
    if (!data || typeof data !== "object") return null;

    const salary = (data as { grossSalary?: unknown }).grossSalary;

    return typeof salary === "number" && Number.isFinite(salary) && salary >= 0 ? salary : null;
};

// Mahine ke pehle din ki salary: latest se peeche ki taraf badlav ulte karte jao
const getSalaryAtMonthStart = (latestSalary: number, start: Dayjs, history: SalaryHistoryItem[]): number => {
    const changesFromMonthStart = history
        .filter((item) => !dayjs(item.effectiveDate).isBefore(start, "day"))
        .reverse();

    return changesFromMonthStart.reduce((salary, item) => getSalaryValue(item.previousData) ?? salary, latestSalary);
};


// Attendance and leave


const getAttendanceMap = async (userId: string, companyId: string, start: Dayjs, end: Dayjs) => {
    const records = await prisma.attendance.findMany({
        where: { userId, companyId, date: { gte: start.toDate(), lte: end.endOf("day").toDate() } },
        orderBy: { date: "asc" },
    });

    const attendanceMap = new Map<string, (typeof records)[number]>();

    for (const record of records) {
        const key = dateKey(record.date);
        if (!attendanceMap.has(key)) attendanceMap.set(key, record); // ek din ka pehla record
    }

    return attendanceMap;
};

// Sirf working din gine jate hain: weekly off, holiday aur attendance wale din chhodkar
const summariseAttendance = (attendanceMap: Map<string, { status: string }>, workingKeys: DayKeys) => {
    const presentKeys: DayKeys = new Set();
    const halfDayKeys: DayKeys = new Set();

    for (const [key, { status }] of attendanceMap) {
        if (!workingKeys.has(key)) continue;

        if (PRESENT_STATUSES.has(status)) presentKeys.add(key);
        else if (status === HALF_DAY_STATUS) halfDayKeys.add(key);
    }

    return { presentKeys, halfDayKeys };
};

interface LeaveInput {
    userId: string;
    companyId: string;
    start: Dayjs;
    end: Dayjs;
    weekOffDays: number[];
    holidayDates: DayKeys;
    attendanceMap: Map<string, unknown>;
}

const getLeaveDayMap = async ({
    userId,
    companyId,
    start,
    end,
    weekOffDays,
    holidayDates,
    attendanceMap,
}: LeaveInput): Promise<Map<string, LeaveDayType>> => {
    const leaves = await prisma.leaveRequest.findMany({
        where: {
            userId,
            companyId,
            status: "Approved",
            startDate: { lte: end.endOf("day").toDate() },
            endDate: { gte: start.toDate() },
        },
        include: { leaveType: { select: { isPaid: true } } },
        orderBy: { startDate: "asc" },
    });

    const leaveDays = new Map<string, LeaveDayType>();

    for (const leave of leaves) {
        const from = dayjs.max([dayjs(leave.startDate).startOf("day"), start]) ?? start;
        const to = dayjs.min([dayjs(leave.endDate).startOf("day"), end]) ?? end;
        const type: LeaveDayType = leave.leaveType.isPaid ? "PAID" : "UNPAID";

        for (const day of eachDay(from, to)) {
            const key = dateKey(day);

            if (isWeekOff(day, weekOffDays) || holidayDates.has(key) || attendanceMap.has(key)) continue;

            // Do leaves overlap karein to unpaid pehle
            if (type === "UNPAID" || !leaveDays.has(key)) leaveDays.set(key, type);
        }
    }

    return leaveDays;
};


// Salary: earned aur deduction ek hi loop me


interface SalaryInput {
    days: Dayjs[];
    weekOffDays: number[];
    holidayDates: DayKeys;
    monthSalaryDays: number;
    openingSalary: number;
    changes: SalaryHistoryItem[]; // is period ke andar ke badlav, purane se naya
    presentKeys: DayKeys;
    halfDayKeys: DayKeys;
    paidLeaveKeys: DayKeys;
    unpaidLeaveKeys: DayKeys;
}

const computeSalary = ({
    days,
    weekOffDays,
    holidayDates,
    monthSalaryDays,
    openingSalary,
    changes,
    presentKeys,
    halfDayKeys,
    paidLeaveKeys,
    unpaidLeaveKeys,
}: SalaryInput) => {
    let currentSalary = openingSalary;
    let earned = new Decimal(0);
    let deduction = new Decimal(0);
    let next = 0;

    for (const day of days) {
        // Is din tak jo salary badlav lagu ho chuke hain
        let change = changes[next];
        while (change && !dayjs(change.effectiveDate).isAfter(day, "day")) {
            currentSalary = getSalaryValue(change.newData) ?? currentSalary;
            change = changes[++next];
        }

        if (isWeekOff(day, weekOffDays)) continue;

        const key = dateKey(day);
        const dailyRate = new Decimal(currentSalary).div(monthSalaryDays);

        earned = earned.plus(dailyRate); // paid holiday bhi shamil

        if (holidayDates.has(key)) continue;

        if (halfDayKeys.has(key)) {
            deduction = deduction.plus(dailyRate.mul(0.5));
        } else if (unpaidLeaveKeys.has(key) || (!presentKeys.has(key) && !paidLeaveKeys.has(key))) {
            // unpaid leave, ya na attendance na paid leave = absent
            deduction = deduction.plus(dailyRate);
        }
    }

    return { grossSalary: currentSalary, earned, deduction };
};


// Response helpers


type PayrollUser = {
    name: string | null;
    profilePhoto: string | null;
    profilePhotoId: string | null;
    employeeCode: string | null;
    designation: string | null;
};

const toUserInfo = (userId: string, user: PayrollUser) => ({
    id: userId,
    name: getUserDisplayName(user),
    profilePhoto: user.profilePhoto,
    profilePhotoId: user.profilePhotoId,
    employeeCode: user.employeeCode,
    designation: user.designation,
});

type LockedPayroll = NonNullable<Awaited<ReturnType<typeof getLockedPayrollIfExists>>>;

const getLockedPayrollResponse = (
    userId: string,
    user: PayrollUser,
    month: number,
    year: number,
    locked: LockedPayroll,
    monthWeekOffCount: number,
) => {
    const perDaySalary = money(locked.perDaySalary);

    const totalUnpaidDays = perDaySalary.greaterThan(0)
        ? money(new Decimal(locked.unpaidDeduction).div(perDaySalary))
        : new Decimal(0);

    return {
        userId,
        user: toUserInfo(userId, user),
        month,
        year,
        totalDaysInMonth: locked.totalDaysInMonth,
        elapsedCalendarDays: locked.elapsedCalendarDays,
        monthSalaryDays: locked.workingDays,
        monthWeekOffCount,
        weekOffCount: Math.max(locked.elapsedCalendarDays - locked.payableDays - Number(totalUnpaidDays), 0),
        totalWorkingDays: locked.workingDays,
        workingDays: locked.workingDays,
        holidayDays: locked.holidayDays,
        presentDays: locked.presentDays,
        paidLeaveDays: locked.paidLeaveDays,
        unpaidLeaveDays: locked.unpaidLeaveDays,
        absentDays: locked.absentDays,
        payableDays: locked.payableDays,
        grossSalary: locked.grossSalary,
        earnedSalary: locked.earnedSalary,
        perDaySalary: locked.perDaySalary,
        totalUnpaidDays: Number(totalUnpaidDays),
        deductionAmount: locked.unpaidDeduction,
        netSalary: locked.netSalary,
        status: locked.status,
    };
};


// Calculate employee payroll


export const calculateEmployeePayroll = async ({
    userId,
    companyId,
    month,
    year,
    endDate,
    persist = true,
    allowInactive = false,
}: PayrollInput) => {
    const { start, end, totalDaysInMonth } = getMonthRange(month, year);
    const today = dayjs().endOf("day");

    if (start.isAfter(today, "day")) {
        throw createHttpError(400, "Future month payroll cannot be generated");
    }

    // Mahine ka end, aaj, aur (FNF me) last working day: jo sabse pehle ho
    const limits = [end, today, ...(endDate ? [dayjs(endDate).endOf("day")] : [])];
    const calculationEnd = dayjs.min(limits) ?? end;

    if (calculationEnd.isBefore(start, "day")) {
        throw createHttpError(400, "Payroll end date is before the start of the month");
    }

    // 1. Employee
    const user = await prisma.user.findFirst({
        where: { id: userId, companyId },
        select: {
            grossSalary: true,
            name: true,
            profilePhoto: true,
            profilePhotoId: true,
            employeeCode: true,
            designation: true,
            isActive: true,
            role: { select: { name: true } },
        },
    });

    if (!user) throw createHttpError(404, "Employee not found");
    if (!isEmployeeRole(user.role)) throw createHttpError(400, "Payroll is only available for employees");
    if (user.grossSalary === null || user.grossSalary === undefined) {
        throw createHttpError(400, "Gross salary not found");
    }
    if (!user.isActive && !allowInactive) throw createHttpError(400, "Employee is inactive");

    const latestSalary = Number(user.grossSalary);

    if (!Number.isFinite(latestSalary) || latestSalary < 0) {
        throw createHttpError(400, "Employee salary is invalid");
    }

    // 2. Company settings
    const companySettings = await prisma.companySettings.findUnique({
        where: { companyId },
        select: { weekOffDays: true },
    });

    if (!companySettings) throw createHttpError(400, "Company settings not found");

    const weekOffDays = parseWeekOffDays(companySettings.weekOffDays);

    // 3. Poore mahine ke salary days (holiday paid hai, sirf weekly off nahi)
    const monthWeekOffCount = eachDay(start, end).filter((day) => isWeekOff(day, weekOffDays)).length;
    const monthSalaryDays = totalDaysInMonth - monthWeekOffCount;

    if (monthSalaryDays <= 0) throw createHttpError(400, "No payable salary days found in this month");

    // 4. Ab tak ke din
    const elapsedDays = eachDay(start, calculationEnd);
    const elapsedCalendarDays = elapsedDays.length;
    const weekOffCount = elapsedDays.filter((day) => isWeekOff(day, weekOffDays)).length;
    const elapsedPayableDays = elapsedCalendarDays - weekOffCount;

    // 5. Confirm ho chuki payroll wahi wapas
    const locked = await getLockedPayrollIfExists(userId, companyId, month, year);

    if (locked) {
        return getLockedPayrollResponse(userId, user, month, year, locked, monthWeekOffCount);
    }

    // 6. Holidays aur working days
    const holidayDates = await getCompanyHolidayDates(companyId, start, calculationEnd);

    const nonWeekOffDays = elapsedDays.filter((day) => !isWeekOff(day, weekOffDays));
    const workingKeys: DayKeys = new Set(
        nonWeekOffDays.map(dateKey).filter((key) => !holidayDates.has(key)),
    );
    const totalWorkingDays = workingKeys.size;
    const holidayDays = nonWeekOffDays.length - totalWorkingDays;

    // 7. Attendance
    const attendanceMap = await getAttendanceMap(userId, companyId, start, calculationEnd);
    const { presentKeys, halfDayKeys } = summariseAttendance(attendanceMap, workingKeys);

    // 8. Approved leaves
    const leaveDayMap = await getLeaveDayMap({
        userId,
        companyId,
        start,
        end: calculationEnd,
        weekOffDays,
        holidayDates,
        attendanceMap,
    });

    const paidLeaveKeys: DayKeys = new Set();
    const unpaidLeaveKeys: DayKeys = new Set();

    for (const [key, type] of leaveDayMap) {
        (type === "PAID" ? paidLeaveKeys : unpaidLeaveKeys).add(key);
    }

    const presentDays = presentKeys.size;
    const halfDays = halfDayKeys.size;
    const paidLeaveDays = paidLeaveKeys.size;
    const unpaidLeaveDays = unpaidLeaveKeys.size;

    const absentDays = Math.max(
        totalWorkingDays - (presentDays + halfDays + paidLeaveDays + unpaidLeaveDays),
        0,
    );

    // 9. Salary history aur din-ba-din hisaab
    const salaryHistory = await getEmployeeSalaryHistory(userId, companyId);

    const { grossSalary, earned, deduction } = computeSalary({
        days: elapsedDays,
        weekOffDays,
        holidayDates,
        monthSalaryDays,
        openingSalary: getSalaryAtMonthStart(latestSalary, start, salaryHistory),
        changes: salaryHistory.filter(
            (item) =>
                !dayjs(item.effectiveDate).isBefore(start, "day") &&
                !dayjs(item.effectiveDate).isAfter(calculationEnd, "day"),
        ),
        presentKeys,
        halfDayKeys,
        paidLeaveKeys,
        unpaidLeaveKeys,
    });

    // 10. Totals
    const perDaySalary = new Decimal(grossSalary).div(monthSalaryDays);
    const totalUnpaidDays = new Decimal(unpaidLeaveDays).plus(absentDays).plus(new Decimal(halfDays).mul(0.5));
    const netSalary = Decimal.max(earned.minus(deduction), 0);
    const payableDays = Math.max(elapsedPayableDays - Number(totalUnpaidDays), 0);

    // 11. Save (FNF me persist = false: Payroll table me kuch nahi jata)
    const payrollData = {
        grossSalary: toNumber(money(grossSalary)),
        workingDays: monthSalaryDays,
        holidayDays,
        presentDays,
        halfDays,
        paidLeaveDays,
        unpaidLeaveDays,
        absentDays,
        unpaidDeduction: toNumber(money(deduction)),
        netSalary: toNumber(money(netSalary)),
        totalDaysInMonth,
        elapsedCalendarDays,
        payableDays,
        earnedSalary: toNumber(money(earned)),
        perDaySalary: toNumber(money(perDaySalary)),
    };

    const result = persist
        ? await prisma.payroll.upsert({
              where: { userId_month_year: { userId, month, year } },
              update: payrollData,
              create: { userId, month, year, ...payrollData, status: "DRAFT" },
          })
        : { ...payrollData, status: "DRAFT" as const };

    return {
        userId,
        user: toUserInfo(userId, user),

        month,
        year,

        totalDaysInMonth,
        elapsedCalendarDays,

        calculationStartDate: dateKey(start),
        calculationEndDate: dateKey(calculationEnd),

        weekOffDays,
        monthWeekOffCount,
        weekOffCount,

        monthSalaryDays,
        workingDays: monthSalaryDays,

        holidayDays,
        totalWorkingDays,
        elapsedPayableDays,

        presentDays,
        halfDays,
        paidLeaveDays,
        unpaidLeaveDays,
        absentDays,

        payableDays,

        grossSalary: result.grossSalary,
        earnedSalary: result.earnedSalary,
        perDaySalary: result.perDaySalary,

        totalUnpaidDays: Number(totalUnpaidDays.toFixed(2)),

        deductionAmount: result.unpaidDeduction,
        netSalary: result.netSalary,
        status: result.status,
    };
};


// Payroll summary


export const getPayrollSummary = async (
    companyId: string | null,
    month: number,
    year: number,
    userId?: string,
) => {
    if (!companyId) throw createHttpError(400, "Company ID is required");
    if (!isValidPeriod(month, year)) throw createHttpError(400, "Invalid payroll month or year");

    const roles = await prisma.role.findMany({ select: { id: true, name: true } });
    const employeeRoleIds = roles.filter(isEmployeeRole).map((role) => role.id);

    if (!employeeRoleIds.length) return [];

    const monthEnd = dayjs(new Date(year, month - 1, 1)).endOf("month").toDate();

    const employees = await prisma.user.findMany({
        where: {
            companyId,
            isActive: true,
            roleId: { in: employeeRoleIds },
            // Jiska FNF chal raha hai, uski salary FNF se jayegi, normal payroll se nahi
            fnfSettlements: {
                none: { status: { not: "CANCELLED" }, lastWorkingDate: { lte: monthEnd } },
            },
            ...(userId ? { id: userId } : {}),
        },
        select: { id: true },
        orderBy: { name: "asc" },
    });

    // Ek saath sab nahi, 5-5 ka batch (bade company me DB connections khatam na hon)
    const limit = pLimit(PAYROLL_CONCURRENCY);

    return Promise.all(
        employees.map((employee) =>
            limit(() => calculateEmployeePayroll({ userId: employee.id, companyId, month, year })),
        ),
    );
};


// Single employee payroll detail


export const getEmployeePayrollDetail = (
    userId: string,
    companyId: string | null,
    month: number,
    year: number,
) => {
    if (!companyId) throw createHttpError(400, "Company ID is required");
    if (!isValidPeriod(month, year)) throw createHttpError(400, "Invalid payroll month or year");

    return calculateEmployeePayroll({ userId, companyId, month, year });
};


// Salary update


// Salary badlav Employee Upgrade se hi hota hai.
// Agar koi purana controller ise import karta hai to abhi rakho, baad me hata dena.
export const updateEmployeeSalary = async (
    _userId: string,
    _companyId: string | null,
    _grossSalary: number,
): Promise<never> => {
    throw createHttpError(400, "Direct salary updates are not allowed. Please use Employee Upgrade.");
};