


import { prisma } from "../config/db.js";
import { getLockedPayrollIfExists } from "./Payrollstatus.service.js";
import { getUserDisplayName, isEmployeeRole } from "../utilis/roleUtils.js";

// ─────────────────────────────────────────────────────────────
// Helper: Date Key
// ─────────────────────────────────────────────────────────────

const getDateKey = (date: Date): string => {
    return `${date.getFullYear()}-${String(
        date.getMonth() + 1
    ).padStart(2, "0")}-${String(
        date.getDate()
    ).padStart(2, "0")}`;
};

// ─────────────────────────────────────────────────────────────
// Helper: Expand Holiday Date Range
// ─────────────────────────────────────────────────────────────

const getHolidayDateKeys = (
    holidayStart: Date,
    holidayEnd: Date,
    rangeStart: Date,
    rangeEnd: Date
): string[] => {
    const from = new Date(
        Math.max(holidayStart.getTime(), rangeStart.getTime())
    );

    const to = new Date(
        Math.min(holidayEnd.getTime(), rangeEnd.getTime())
    );

    from.setHours(0, 0, 0, 0);
    to.setHours(0, 0, 0, 0);

    const keys: string[] = [];

    for (
        const current = new Date(from);
        current <= to;
        current.setDate(current.getDate() + 1)
    ) {
        keys.push(getDateKey(current));
    }

    return keys;
};

const getEmployeeSalaryHistory = async (
    userId: string,
    companyId: string
) => {
    return prisma.employeeCareerHistory.findMany({
        where: {
            employeeId: userId,
            companyId,
            upgrade: {
                is: {
                    status: "APPLIED",
                    changedFields: {
                        has: "grossSalary",
                    },
                },
            },
        },
        select: {
            effectiveDate: true,
            previousData: true,
            newData: true,
            createdAt: true,
        },
        orderBy: [
            { effectiveDate: "asc" },
            { createdAt: "asc" },
        ],
    });
};

// ─────────────────────────────────────────────────────────────
// Calculate Employee Payroll
// ─────────────────────────────────────────────────────────────


const calculateEmployeePayroll = async (
    userId: string,
    companyId: string,
    month: number,
    year: number
) => {
    // 1. Employee

    const user = await prisma.user.findFirst({
        where: {
            id: userId,
            companyId,
        },
        select: {
            grossSalary: true,
            name: true,
            profilePhoto: true,
            profilePhotoId: true,
            employeeCode: true,
            designation: true,
            isActive: true,
            role: {
                select: {
                    name: true,
                },
            },
        },
    });

    if (!user) {
        throw new Error("Employee not found");
    }

    if (!isEmployeeRole(user.role)) {
        throw new Error("Payroll is only available for employees");
    }

    if (user.grossSalary === null || user.grossSalary === undefined) {
        throw new Error("Gross salary not found");
    }

    if (!user.isActive) {
        throw new Error("Employee is inactive");
    }

    // 2. Company Settings

    const companySettings = await prisma.companySettings.findUnique({
        where: {
            companyId,
        },
    });

    if (!companySettings) {
        throw new Error("Company settings not found");
    }

    const weekOffDays = companySettings.weekOffDays ?? [0];

    // 3. Month Date Range

    const startDate = new Date(year, month - 1, 1);
    startDate.setHours(0, 0, 0, 0);

    const endDate = new Date(year, month, 0);
    endDate.setHours(23, 59, 59, 999);

    const totalDaysInMonth = new Date(year, month, 0).getDate();

    // 4. Calculation End Date

    const today = new Date();
    today.setHours(23, 59, 59, 999);

    let calculationEndDate: Date;

    if (
        year === today.getFullYear() &&
        month === today.getMonth() + 1
    ) {
        calculationEndDate = new Date(today);
    } else if (new Date(year, month - 1, 1) > today) {
        calculationEndDate = new Date(year, month - 1, 0);
    } else {
        calculationEndDate = new Date(endDate);
    }

    calculationEndDate.setHours(23, 59, 59, 999);

    // 5. Full Month Week-Off / Salary Days

    let monthWeekOffCount = 0;

    const fullMonthLoop = new Date(startDate);

    while (fullMonthLoop <= endDate) {
        if (weekOffDays.includes(fullMonthLoop.getDay())) {
            monthWeekOffCount++;
        }

        fullMonthLoop.setDate(fullMonthLoop.getDate() + 1);
    }

    const monthSalaryDays = Math.max(
        totalDaysInMonth - monthWeekOffCount,
        0
    );

    // 6. Elapsed Calendar / Salary Days

    let elapsedCalendarDays = 0;
    let elapsedPayableDays = 0;
    let weekOffCount = 0;

    if (calculationEndDate >= startDate) {
        const currentDate = new Date(startDate);

        while (currentDate <= calculationEndDate) {
            elapsedCalendarDays++;

            if (weekOffDays.includes(currentDate.getDay())) {
                weekOffCount++;
            } else {
                elapsedPayableDays++;
            }

            currentDate.setDate(currentDate.getDate() + 1);
        }
    }

    // 7. Locked Payroll Check

    const locked = await getLockedPayrollIfExists(
        userId,
        month,
        year
    );

    if (locked) {
        return {
            userId,
            user: {
                id: userId,
                name: getUserDisplayName(user),
                profilePhoto: user.profilePhoto,
                profilePhotoId: user.profilePhotoId,
                employeeCode: user.employeeCode,
                designation: user.designation,
            },
            month,
            year,
            totalDaysInMonth: locked.totalDaysInMonth,
            elapsedCalendarDays: locked.elapsedCalendarDays,
            monthSalaryDays: locked.workingDays,
            monthWeekOffCount,
            weekOffCount,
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
            totalUnpaidDays:
                locked.perDaySalary > 0
                    ? Number(
                        (
                            locked.unpaidDeduction /
                            locked.perDaySalary
                        ).toFixed(2)
                    )
                    : 0,
            deductionAmount: locked.unpaidDeduction,
            netSalary: locked.netSalary,
            status: locked.status,
        };
    }

    // 8. Company Holidays

    const holidays = await prisma.holiday.findMany({
        where: {
            companyId,
            isActive: true,
            startDate: {
                lte: calculationEndDate,
            },
            endDate: {
                gte: startDate,
            },
        },
        select: {
            startDate: true,
            endDate: true,
            name: true,
        },
    });

    const holidayDates = new Set<string>();

    for (const holiday of holidays) {
        if (!holiday.startDate || !holiday.endDate) {
            continue;
        }

        const keys = getHolidayDateKeys(
            holiday.startDate,
            holiday.endDate,
            startDate,
            calculationEndDate
        );

        for (const key of keys) {
            holidayDates.add(key);
        }
    }

    // 9. Count Actual Working Days / Holidays

    let holidayDays = 0;
    let totalWorkingDays = 0;

    const loopDate = new Date(startDate);

    while (loopDate <= calculationEndDate) {
        const dayOfWeek = loopDate.getDay();
        const dateKey = getDateKey(loopDate);

        if (weekOffDays.includes(dayOfWeek)) {
            // Week-off excluded
        } else if (holidayDates.has(dateKey)) {
            holidayDays++;
        } else {
            totalWorkingDays++;
        }

        loopDate.setDate(loopDate.getDate() + 1);
    }

    // 10. Attendance Records

    const attendanceRecords = await prisma.attendance.findMany({
        where: {
            userId,
            companyId,
            date: {
                gte: startDate,
                lte: calculationEndDate,
            },
            punchInTime: {
                not: null,
            },
        },
    });

    const attendanceMap = new Map<
        string,
        (typeof attendanceRecords)[number]
    >();

    for (const attendance of attendanceRecords) {
        const key = getDateKey(new Date(attendance.date));

        if (!attendanceMap.has(key)) {
            attendanceMap.set(key, attendance);
        }
    }

    // 11. Present / Half-Day

    let presentDays = 0;
    let halfDays = 0;

    const presentDateKeys = new Set<string>();
    const halfDayDateKeys = new Set<string>();

    for (const [key, attendance] of attendanceMap) {
        const attendanceDate = new Date(attendance.date);

        if (
            attendanceDate < startDate ||
            attendanceDate > calculationEndDate
        ) {
            continue;
        }

        if (holidayDates.has(key)) {
            continue;
        }

        if (weekOffDays.includes(attendanceDate.getDay())) {
            continue;
        }

        if (
            attendance.status === "Present" ||
            attendance.status === "Late"
        ) {
            presentDays++;
            presentDateKeys.add(key);
        } else if (attendance.status === "Half-day") {
            halfDays++;
            halfDayDateKeys.add(key);
        }
    }

    // 12. Approved Leaves

    const approvedLeaves = await prisma.leaveRequest.findMany({
        where: {
            userId,
            companyId,
            status: "Approved",
            startDate: {
                lte: calculationEndDate,
            },
            endDate: {
                gte: startDate,
            },
        },
        include: {
            leaveType: {
                select: {
                    isPaid: true,
                    name: true,
                },
            },
        },
    });

    // 13. Employee Salary History

    const salaryHistory = await getEmployeeSalaryHistory(
        userId,
        companyId
    );

    // 14. Paid / Unpaid Leave

    let paidLeaveDays = 0;
    let unpaidLeaveDays = 0;

    const countedLeaveDates = new Set<string>();
    const unpaidLeaveDateKeys = new Set<string>();

    for (const leave of approvedLeaves) {
        const leaveStart = new Date(
            Math.max(
                leave.startDate.getTime(),
                startDate.getTime()
            )
        );

        const leaveEnd = new Date(
            Math.min(
                leave.endDate.getTime(),
                calculationEndDate.getTime()
            )
        );

        leaveStart.setHours(0, 0, 0, 0);
        leaveEnd.setHours(0, 0, 0, 0);

        for (
            const date = new Date(leaveStart);
            date <= leaveEnd;
            date.setDate(date.getDate() + 1)
        ) {
            const dayOfWeek = date.getDay();
            const dateKey = getDateKey(date);

            if (countedLeaveDates.has(dateKey)) {
                continue;
            }

            if (weekOffDays.includes(dayOfWeek)) {
                continue;
            }

            if (holidayDates.has(dateKey)) {
                continue;
            }

            if (attendanceMap.has(dateKey)) {
                continue;
            }

            countedLeaveDates.add(dateKey);

            if (leave.leaveType.isPaid) {
                paidLeaveDays++;
            } else {
                unpaidLeaveDays++;
                unpaidLeaveDateKeys.add(dateKey);
            }
        }
    }

    // 15. Prevent Duplicate Leave Days

    const availableLeaveDays = Math.max(
        totalWorkingDays - presentDays - halfDays,
        0
    );

    paidLeaveDays = Math.min(
        paidLeaveDays,
        availableLeaveDays
    );

    const remainingDays = Math.max(
        totalWorkingDays -
        presentDays -
        halfDays -
        paidLeaveDays,
        0
    );

    unpaidLeaveDays = Math.min(
        unpaidLeaveDays,
        remainingDays
    );

    // 16. Absent Days

    const accountedDays =
        presentDays +
        halfDays +
        paidLeaveDays +
        unpaidLeaveDays;

    const absentDays = Math.max(
        totalWorkingDays - accountedDays,
        0
    );

    // 17. Reconstruct Salary Before Month Start

    let salaryAtMonthStart = Number(user.grossSalary);

    const monthStartKey = getDateKey(startDate);

    const reverseHistory = [...salaryHistory]
        .filter(
            (history) =>
                getDateKey(history.effectiveDate) >= monthStartKey
        )
        .sort((a, b) => {
            const dateDifference =
                b.effectiveDate.getTime() -
                a.effectiveDate.getTime();

            return dateDifference !== 0
                ? dateDifference
                : b.createdAt.getTime() -
                    a.createdAt.getTime();
        });

    for (const history of reverseHistory) {
        const previousData = history.previousData as {
            grossSalary?: number | null;
        };

        if (typeof previousData?.grossSalary === "number") {
            salaryAtMonthStart = previousData.grossSalary;
        }
    }

    // 18. Sort Salary Changes Chronologically

    const chronologicalHistory = [...salaryHistory]
        .filter(
            (history) =>
                getDateKey(history.effectiveDate) >= monthStartKey
        )
        .sort((a, b) => {
            const dateDifference =
                a.effectiveDate.getTime() -
                b.effectiveDate.getTime();

            return dateDifference !== 0
                ? dateDifference
                : a.createdAt.getTime() -
                    b.createdAt.getTime();
        });

    // 19. Calculate Date-wise Salary

    let currentSalary = salaryAtMonthStart;
    let historyIndex = 0;

    const dailySalaryMap = new Map<string, number>();

    let earnedSalary = 0;

    const salaryLoopDate = new Date(startDate);

    while (salaryLoopDate <= endDate) {
        const dateKey = getDateKey(salaryLoopDate);

        while (historyIndex < chronologicalHistory.length) {
            const history = chronologicalHistory[historyIndex];

            if (!history) {
                break;
            }

            if (getDateKey(history.effectiveDate) > dateKey) {
                break;
            }

            const newData = history.newData as {
                grossSalary?: number | null;
            };

            if (typeof newData?.grossSalary === "number") {
                currentSalary = newData.grossSalary;
            }

            historyIndex++;
        }

        if (!weekOffDays.includes(salaryLoopDate.getDay())) {
            const dailyRate =
                monthSalaryDays > 0
                    ? currentSalary / monthSalaryDays
                    : 0;

            dailySalaryMap.set(dateKey, dailyRate);

            if (salaryLoopDate <= calculationEndDate) {
                earnedSalary += dailyRate;
            }
        }

        salaryLoopDate.setDate(salaryLoopDate.getDate() + 1);
    }

    // Gross Salary = Latest applied employee monthly salary.
    const grossSalary = Number(user.grossSalary);

    // Per Day Salary = Latest monthly salary / monthly salary days.
    const perDaySalary =
        monthSalaryDays > 0
            ? grossSalary / monthSalaryDays
            : 0;

    // 20. Total Unpaid Days

    const halfDayDeduction = halfDays * 0.5;

    const totalUnpaidDays =
        unpaidLeaveDays +
        absentDays +
        halfDayDeduction;

    // 21. Date-wise Deduction

    let deductionAmount = 0;

    if (calculationEndDate >= startDate) {
        const deductionLoopDate = new Date(startDate);

        while (deductionLoopDate <= calculationEndDate) {
            const dateKey = getDateKey(deductionLoopDate);

            if (
                weekOffDays.includes(deductionLoopDate.getDay()) ||
                holidayDates.has(dateKey)
            ) {
                deductionLoopDate.setDate(
                    deductionLoopDate.getDate() + 1
                );
                continue;
            }

            const dailyRate = dailySalaryMap.get(dateKey) ?? 0;

            if (halfDayDateKeys.has(dateKey)) {
                deductionAmount += dailyRate * 0.5;
            } else if (
                unpaidLeaveDateKeys.has(dateKey) ||
                (
                    !presentDateKeys.has(dateKey) &&
                    !countedLeaveDates.has(dateKey)
                )
            ) {
                deductionAmount += dailyRate;
            }

            deductionLoopDate.setDate(
                deductionLoopDate.getDate() + 1
            );
        }
    }

    // 22. Net Salary

    const netSalary = Math.max(
        earnedSalary - deductionAmount,
        0
    );

    // 23. Payable Days

    const payableDays = Math.max(
        elapsedPayableDays - totalUnpaidDays,
        0
    );

    // 24. Save Payroll

    await prisma.payroll.upsert({
        where: {
            userId_month_year: {
                userId,
                month,
                year,
            },
        },
        update: {
            grossSalary,
            workingDays: monthSalaryDays,
            holidayDays,
            presentDays,
            paidLeaveDays,
            unpaidLeaveDays,
            absentDays,
            unpaidDeduction: Number(
                deductionAmount.toFixed(2)
            ),
            netSalary: Number(
                netSalary.toFixed(2)
            ),
            totalDaysInMonth,
            elapsedCalendarDays,
            payableDays,
            earnedSalary: Number(
                earnedSalary.toFixed(2)
            ),
            perDaySalary: Number(
                perDaySalary.toFixed(2)
            ),
        },
        create: {
            userId,
            month,
            year,
            grossSalary,
            workingDays: monthSalaryDays,
            holidayDays,
            presentDays,
            paidLeaveDays,
            unpaidLeaveDays,
            absentDays,
            unpaidDeduction: Number(
                deductionAmount.toFixed(2)
            ),
            netSalary: Number(
                netSalary.toFixed(2)
            ),
            totalDaysInMonth,
            elapsedCalendarDays,
            payableDays,
            earnedSalary: Number(
                earnedSalary.toFixed(2)
            ),
            perDaySalary: Number(
                perDaySalary.toFixed(2)
            ),
            status: "DRAFT",
        },
    });

    // 25. Response

    return {
        userId,
        user: {
            id: userId,
            name: getUserDisplayName(user),
            profilePhoto: user.profilePhoto,
            profilePhotoId: user.profilePhotoId,
            employeeCode: user.employeeCode,
            designation: user.designation,
        },

        month,
        year,

        totalDaysInMonth,
        elapsedCalendarDays,

        calculationStartDate: getDateKey(startDate),
        calculationEndDate: getDateKey(calculationEndDate),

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

        grossSalary: Number(grossSalary.toFixed(2)),
        earnedSalary: Number(earnedSalary.toFixed(2)),
        perDaySalary: Number(perDaySalary.toFixed(2)),

        totalUnpaidDays: Number(
            totalUnpaidDays.toFixed(2)
        ),

        deductionAmount: Number(
            deductionAmount.toFixed(2)
        ),

        netSalary: Number(netSalary.toFixed(2)),
        status: "DRAFT",
    };
};

// ─────────────────────────────────────────────────────────────
// Get Payroll Summary
// ─────────────────────────────────────────────────────────────

export const getPayrollSummary = async (
    companyId: string | null,
    month: number,
    year: number,
    userId?: string
) => {
    if (!companyId) {
        throw new Error("Company ID is required");
    }

    // Get only Employee role IDs.
    // Super Admin and Company Admin are automatically excluded.

    const employeeRoles = await prisma.role.findMany({
        where: {
            name: {
                // Role names are checked below using normalized helper.
                not: "",
            },
        },
        select: {
            id: true,
            name: true,
        },
    });

    const employeeRoleIds = employeeRoles
        .filter((role) => isEmployeeRole(role))
        .map((role) => role.id);

    if (employeeRoleIds.length === 0) {
        return [];
    }

    const employees = await prisma.user.findMany({
        where: {
            companyId,
            isActive: true,
            roleId: {
                in: employeeRoleIds,
            },
            ...(userId ? { id: userId } : {}),
        },
        select: {
            id: true,
        },
    });

    const payrollData = await Promise.all(
        employees.map((employee) =>
            calculateEmployeePayroll(
                employee.id,
                companyId,
                month,
                year
            )
        )
    );

    return payrollData;
};

// ─────────────────────────────────────────────────────────────
// Get Single Employee Payroll Detail
// ─────────────────────────────────────────────────────────────

export const getEmployeePayrollDetail = async (
    userId: string,
    companyId: string | null,
    month: number,
    year: number
) => {
    if (!companyId) {
        throw new Error("Company ID is required");
    }

    // calculateEmployeePayroll validates Employee role
    return await calculateEmployeePayroll(
        userId,
        companyId,
        month,
        year
    );
};

// ─────────────────────────────────────────────────────────────
// Update Employee Salary
// ─────────────────────────────────────────────────────────────

export const updateEmployeeSalary = async (
    userId: string,
    companyId: string | null,
    grossSalary: number
) => {
    if (!companyId) {
        throw new Error("Company ID is required");
    }

    if (!Number.isFinite(grossSalary) || grossSalary < 0) {
        throw new Error(
            "Gross salary must be a valid non-negative number"
        );
    }

    const user = await prisma.user.findFirst({
        where: {
            id: userId,
            companyId,
        },
        select: {
            id: true,
            role: {
                select: {
                    name: true,
                },
            },
        },
    });

    if (!user || !isEmployeeRole(user.role)) {
        throw new Error("Employee not found in this company");
    }

    return await prisma.user.update({
        where: {
            id: userId,
        },
        data: {
            grossSalary,
        },
        select: {
            id: true,
            name: true,
            grossSalary: true,
        },
    });
};