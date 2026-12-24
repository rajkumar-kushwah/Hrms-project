
import { prisma } from "../../src/config/db.ts";

export const seedModules = async () => {
  const modules = [
    // Main Modules
    { name: "dashboard", displayName: "Dashboard", icon: "LayoutDashboard", url: "/dashboard", order: 1 },
    { name: "company", displayName: "Company Setup", icon: "Building2", url: "/company", order: 2 },
    { name: "company-users", displayName: "Company Users", icon: "UserCog", url: "/companyusers", order: 3 },
    { name: "branch", displayName: "Branch", icon: "GitBranch", url: "/branch", order: 4 },
    { name: "category", displayName: "Category", icon: "Tag", url: "/category", order: 5 },

    // Employee Management
    { name: "employee_management", displayName: "Employee Management", icon: "Users", url: "/employee-management", order: 6 },

    // Employee Upgrade
    { name: "employee_upgrade", displayName: "Employee Upgrade", icon: "TrendingUp", url: "/employee-upgrade", order: 7 },

    { name: "attendance", displayName: "Attendance", icon: "CalendarCheck", url: "/attendance", order: 8 },
    { name: "leave", displayName: "Leave", icon: "CalendarOff", url: "/leave", order: 9 },
    { name: "payroll", displayName: "Payroll", icon: "Wallet", url: "/payroll", order: 10 },
    { name: "employee_benefits", displayName: "Employee Benefits & Welfare", icon: "ShieldCheck", url: "/benefits", order: 11 },
    { name: "reports", displayName: "Reports", icon: "BarChart2", url: "/reports", order: 12 },
    { name: "roles", displayName: "Roles & Permissions", icon: "ShieldCheck", url: "/roles", order: 13 },
    { name: "settings", displayName: "Settings", icon: "Settings", url: "/settings", order: 14 },
  ];

  // Seed Parent Modules
  for (const mod of modules) {
    await prisma.module.upsert({
      where: { name: mod.name },
      update: {
        displayName: mod.displayName,
        icon: mod.icon,
        url: mod.url,
        order: mod.order,
        parentId: null,
      },
      create: {
        ...mod,
        parentId: null,
      },
    });
  }

  console.log("Parent modules seeded!");

  // Fetch Parent Modules
  const employeeManagement = await prisma.module.findUnique({
    where: { name: "employee_management" },
  });

  const employeeUpgrade = await prisma.module.findUnique({
    where: { name: "employee_upgrade" },
  });

  const attendance = await prisma.module.findUnique({
    where: { name: "attendance" },
  });

  const leave = await prisma.module.findUnique({
    where: { name: "leave" },
  });

  const reports = await prisma.module.findUnique({
    where: { name: "reports" },
  });

  const settings = await prisma.module.findUnique({
    where: { name: "settings" },
  });

  const employeeBenefits = await prisma.module.findUnique({
    where: { name: "employee_benefits" },
  });

  const payroll = await prisma.module.findUnique({
    where: { name: "payroll" },
  });

  if (
    !employeeManagement ||
    !employeeUpgrade ||
    !attendance ||
    !leave ||
    !reports ||
    !employeeBenefits ||
    !settings ||
    !payroll
  ) {
    throw new Error("Required parent modules not found");
  }

  // Sub Modules
  const subModules = [
    // Employee Management
    {
      name: "employee", displayName: "Employee", icon: "Users", url: "/employee", order: 1, parentId: employeeManagement.id,
    },
    {
      name: "onboarding", displayName: "Onboarding", icon: "UserRoundPlus", url: "/onboarding", order: 2, parentId: employeeManagement.id,
    },

    // Attendance
    {
      name: "attendance_list", displayName: "Attendance List", icon: "List", url: "/attendance/list", order: 1, parentId: attendance.id,
    },
    {
      name: "attendance_live", displayName: "Live Tracking", icon: "Radio", url: "/attendance/live", order: 2, parentId: attendance.id,
    },
    {
      name: "geo_fencing", displayName: "Geo Fencing", icon: "MapPin", url: "/attendance/geo-fencing", order: 3, parentId: attendance.id,
    },

    // Leave
    {
      name: "leave_request", displayName: "Leave Request", icon: "Send", url: "/leave/request", order: 1, parentId: leave.id,
    },
    {
      name: "leave_approval", displayName: "Leave Approval", icon: "CheckCircle", url: "/leave/approval", order: 2, parentId: leave.id,
    },
    {
      name: "leave_policy", displayName: "Leave Policy", icon: "FileText", url: "/leave/policy", order: 3, parentId: leave.id,
    },
    {
      name: "holiday", displayName: "Holidays", icon: "CalendarOff", url: "/holiday", order: 4, parentId: leave.id,
    },

    // Reports
    {
      name: "attendance_report", displayName: "Attendance Report", icon: "FileBarChart", url: "/reports/attendance", order: 1, parentId: reports.id,
    },
    {
      name: "leave_report", displayName: "Leave Report", icon: "FileBarChart2", url: "/reports/leave", order: 2, parentId: reports.id,
    },
    {
      name: "payroll_report", displayName: "Payroll Report", icon: "FileSpreadsheet", url: "/reports/payroll", order: 3, parentId: reports.id,
    },
    {
      name: "overtime_report", displayName: "Overtime Report", icon: "FileClock", url: "/reports/overtime", order: 4, parentId: reports.id,
    },

    // Settings
    {
      name: "settings_general", displayName: "General", icon: "Settings", url: "/settings/general", order: 1, parentId: settings.id,
    },
    {
      name: "settings_attendance", displayName: "Attendance", icon: "CalendarCheck", url: "/settings/attendance", order: 2, parentId: settings.id,
    },
    {
      name: "onboarding_checklist", displayName: "Onboarding Checklist", icon: "ClipboardList", url: "/settings/onboarding-checklist", order: 3, parentId: settings.id,
    },

    // Employee Upgrade
    {
      name: "upgrade_dashboard", displayName: "Upgrade Dashboard", icon: "LayoutDashboard", url: "/employee-upgrade/dashboard", order: 1, parentId: employeeUpgrade.id,
    },
    {
      name: "upgrade_initiate", displayName: "Initiate Upgrade", icon: "FilePlus", url: "/employee-upgrade/initiate", order: 2, parentId: employeeUpgrade.id,
    },
    {
      name: "upgrade_approvals", displayName: "Approval Requests", icon: "ClipboardCheck", url: "/employee-upgrade/approvals", order: 3, parentId: employeeUpgrade.id,
    },
    {
      name: "upgrade_history", displayName: "Upgrade History", icon: "History", url: "/employee-upgrade/history", order: 4, parentId: employeeUpgrade.id,
    },

    // Employee Benefits & Welfare
    { name: "benefits_dashboard", displayName: "benefits_dashboard", icon: "LayoutDashboard", url: "/benefits", order: 1, parentId: employeeBenefits.id },
    {
      name: "benefit_providers", displayName: "Providers", icon: "Building2", url: "/benefits/providers", order: 2, parentId: employeeBenefits.id,
    },
    {
      name: "benefit_plans", displayName: "Plans", icon: "ShieldCheck", url: "/benefits/plans", order: 3, parentId: employeeBenefits.id,
    },
    {
      name: "benefit_enrollments", displayName: "Enrollments", icon: "Users", url: "/benefits/enrollments", order: 4, parentId: employeeBenefits.id,
    },

    // Payroll - Gratuity
    // Payroll
    {
      name: "payroll_processing", displayName: "Payroll Processing", icon: "Calculator", url: "/payroll/processing", order: 1, parentId: payroll.id,
    },
    {
      name: "gratuity_configurations", displayName: "Gratuity Configurations", icon: "Settings", url: "/payroll/gratuity/configurations", order: 2, parentId: payroll.id,
    },
    {
      name: "gratuity_settlements", displayName: "Gratuity Settlement", icon: "Calculator", url: "/payroll/gratuity/settlements", order: 3, parentId: payroll.id,
    },
    {
      name: "fnf_settlements", displayName: "Full & Final Settlement", icon: "Calculator", url: "/payroll/fnf", order: 4, parentId: payroll.id,
    },
  ];

  // Seed Sub Modules
  for (const sub of subModules) {
    await prisma.module.upsert({
      where: { name: sub.name },
      update: {
        displayName: sub.displayName,
        icon: sub.icon,
        url: sub.url,
        order: sub.order,
        parentId: sub.parentId,
      },
      create: sub,
    });
  }


  console.log("Sub modules seeded!");
  console.log("All modules seeded successfully!");
};
