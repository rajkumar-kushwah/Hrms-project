
import { prisma } from "../config/db.js";
import type { Prisma } from "@prisma/client";
import ExcelJS from "exceljs";

type LeaveReportFilters = {
    companyId: string;
    startDate?: Date;
    endDate?: Date;
    search?: string;
    status?: string;
    page: number;
    limit: number;
};

type LeaveReportExportFilters = Omit<
    LeaveReportFilters,
    "page" | "limit"
>;

const buildLeaveReportWhere = (
    filters: LeaveReportExportFilters,
): Prisma.LeaveRequestWhereInput => {
    const {
        companyId,
        startDate,
        endDate,
        search,
        status,
    } = filters;

    const userWhere: Prisma.UserWhereInput = {
        companyId,
        isActive: true,
        role: {
            is: {
                isSystemRole: false,
            },
        },
        ...(search
            ? {
                  OR: [
                      {
                          name: {
                              contains: search,
                              mode: "insensitive",
                          },
                      },
                      {
                          email: {
                              contains: search,
                              mode: "insensitive",
                          },
                      },
                      {
                          employeeCode: {
                              contains: search,
                              mode: "insensitive",
                          },
                      },
                  ],
              }
            : {}),
    };

    return {
        user: {
            is: userWhere,
        },
        ...(startDate || endDate
            ? {
                  AND: [
                      ...(startDate
                          ? [{ endDate: { gte: startDate } }]
                          : []),
                      ...(endDate
                          ? [{ startDate: { lte: endDate } }]
                          : []),
                  ],
              }
            : {}),
        ...(status && status.toLowerCase() !== "all"
            ? {
                  status: {
                      equals: status,
                      mode: "insensitive",
                  },
              }
            : {}),
    };
};

const leaveInclude = {
    user: {
        select: {
            id: true,
            name: true,
            email: true,
            employeeCode: true,
            branch: {
                select: {
                    name: true,
                },
            },
            category: {
                select: {
                    name: true,
                },
            },
        },
    },
    leaveType: {
        select: {
            name: true,
            isPaid: true,
        },
    },
    approvedByUser: {
        select: {
            name: true,
        },
    },
} satisfies Prisma.LeaveRequestInclude;

export const getLeaveReportService = async (
    filters: LeaveReportFilters,
) => {
    const { page, limit } = filters;
    const where = buildLeaveReportWhere(filters);

    const getStatusCount = (value: string) =>
        prisma.leaveRequest.count({
            where: {
                ...where,
                status: {
                    equals: value,
                    mode: "insensitive",
                },
            },
        });

    const [
        total,
        approved,
        pending,
        rejected,
        cancelled,
        leaveRequests,
    ] = await Promise.all([
        prisma.leaveRequest.count({ where }),
        getStatusCount("Approved"),
        getStatusCount("Pending"),
        getStatusCount("Rejected"),
        getStatusCount("Cancelled"),
        prisma.leaveRequest.findMany({
            where,
            include: leaveInclude,
            orderBy: {
                createdAt: "desc",
            },
            skip: (page - 1) * limit,
            take: limit,
        }),
    ]);

    return {
        summary: {
            total,
            approved,
            pending,
            rejected,
            cancelled,
        },
        pagination: {
            page,
            limit,
            total,
            totalPages: Math.ceil(total / limit),
        },
        data: leaveRequests,
    };
};

export const exportLeaveReportService = async (
    filters: LeaveReportExportFilters,
) => {
    const where = buildLeaveReportWhere(filters);

    const leaveRequests = await prisma.leaveRequest.findMany({
        where,
        include: leaveInclude,
        orderBy: {
            createdAt: "desc",
        },
    });

    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet("Leave Report");

    worksheet.columns = [
        { header: "Employee Code", key: "employeeCode", width: 18 },
        { header: "Employee Name", key: "employeeName", width: 25 },
        { header: "Email", key: "email", width: 30 },
        { header: "Branch", key: "branch", width: 20 },
        { header: "Category", key: "category", width: 20 },
        { header: "Leave Type", key: "leaveType", width: 20 },
        { header: "Paid Leave", key: "isPaid", width: 15 },
        { header: "Start Date", key: "startDate", width: 18 },
        { header: "End Date", key: "endDate", width: 18 },
        { header: "Status", key: "status", width: 16 },
        { header: "Approved By", key: "approvedBy", width: 25 },
    ];

    worksheet.addRows(
        leaveRequests.map((leave) => ({
            employeeCode: leave.user.employeeCode ?? "—",
            employeeName: leave.user.name ?? "—",
            email: leave.user.email ?? "—",
            branch: leave.user.branch?.name ?? "—",
            category: leave.user.category?.name ?? "—",
            leaveType: leave.leaveType?.name ?? "—",
            isPaid: leave.leaveType?.isPaid ? "Yes" : "No",
            startDate: leave.startDate,
            endDate: leave.endDate,
            status: leave.status,
            approvedBy: leave.approvedByUser?.name ?? "—",
        })),
    );

    const header = worksheet.getRow(1);
    header.font = {
        bold: true,
        color: { argb: "FFFFFFFF" },
    };
    header.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "FF26312B" },
    };
    header.alignment = {
        vertical: "middle",
        horizontal: "center",
    };
    header.height = 25;

    worksheet.eachRow((row, rowNumber) => {
        if (rowNumber > 1) {
            row.alignment = {
                vertical: "middle",
            };

            row.eachCell((cell) => {
                cell.border = {
                    bottom: {
                        style: "thin",
                        color: { argb: "FFE5E7EB" },
                    },
                };
            });
        }
    });

    worksheet.views = [{ state: "frozen", ySplit: 1 }];
    worksheet.autoFilter = {
        from: "A1",
        to: "K1",
    };

    return workbook.xlsx.writeBuffer();
};
