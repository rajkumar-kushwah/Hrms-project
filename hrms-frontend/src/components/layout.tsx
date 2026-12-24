import { SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";

import { AppSidebar } from "@/components/app-sidebar";

import {
    Breadcrumb,
    BreadcrumbItem,
    BreadcrumbLink,
    BreadcrumbList,
    BreadcrumbPage,
    BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";

import { Outlet, Link, useLocation } from "react-router-dom";

import { useAuthStore } from "@/store/auth.store";
import { ProfileDropdown } from "../pages/profile/ProfileDropdown";
import { formatRole } from "@/utilis/roleUtils";

export default function Layout() {
    const location = useLocation();
    const { user } = useAuthStore();

    const getPageTitle = () => {
        if (
            location.pathname.startsWith("/payroll/gratuity/") &&
            location.pathname.endsWith("/rules")
        ) {
            return "Gratuity Rules";
        }

        switch (location.pathname) {
            case "/dashboard":
                return "Dashboard";

            case "/attendance/live":
                return "Live Attendance";

            case "/attendance/list":
                return "Attendance List";

            case "/reports/attendance":
                return "Attendance Report";

            case "/reports/leave":
                return "Leave Report";

            case "/reports/overtime":
                return "Overtime Report";

            case "/company":
                return "Company";

            case "/branch":
                return "Branch";

            case "/category":
                return "Category";

            case "/check-in":
                return "Check-in/Out";

            case "/employee":
                return "Employee";

            case "/employee-upgrade/dashboard":
                return "Employee-Dashboard";

            case "/employee-upgrade/initiate":
                return "employee- initiate";

            case "/employee-upgrade/approvals":
                return "Aprrove-Requests";

            case "/employee-upgrade/history":
                return "Upgrade History";

            case "/roles":
                return "Role";

            case "/profile":
                return "Profile";

            case "/change-password":
                return "Change-Password";

            case "/companyusers":
                return "companyUsers";

            case "/settings":
                return "Settings";

            case "/attendance/geo-fencing":
                return "Geo Fencing";

            case "/leave/policy":
                return "Leave Policy";

            case "/holiday":
                return "Holiday";

            case "/leave/request":
                return "Leave Request";

            case "/leave/approval":
                return "Leave Approval";

            case "/payroll/processing":
                return "Payroll";

            case "/payroll/gratuity/configurations":
                return "Gratuity Configurations"

            case "/payroll/gratuity/configurations/:configurationId/rules":
                return "Gratuity Rules"

            case "/payroll/gratuity/settlements":
                return "Gratuity Settlements"

            case "/payroll/fnf":
                return "FNF Settlements"

            case "/payroll/fnf/:id":
                return "FNFSettlementDetail"

            case "/benefits":
                return "Benefits Dashboard";

            case "/benefits/providers":
                return "Benefit Providers";

            case "/benefits/providers/:id":
                return "Provider Details";

            case "/benefits/plans":
                return "Benefit Plans";

            case "/benefits/enrollments":
                return "Benefit Enrollments";

            case "/reports/payroll":
                return "Payroll Report";

            case "/onboarding":
                return "OnboardingList";

            // case "/onboarding/:userId":
            //     return "OnboardingDetail";

            case "/settings/general":
                return "General Configuration";

            case "/settings/attendance":
                return "Attendance Configuration";

            case "/settings/onboarding-checklist":
                return "Onboarding Checklist Configuration";

            default:
                return "Dashboard";
        }
    };

    // ─────────────────────────────────────────
    // Dynamic Attendance Employee Page
    // ─────────────────────────────────────────

    const isEmployeeAttendance = location.pathname.startsWith("/attendance/employee/");

    const isOnboardingDetail =
        location.pathname.startsWith("/onboarding/") && location.pathname !== "/onboarding";

    const isEmployeeDetail =
        location.pathname.startsWith("/employee/") && location.pathname !== "/employee";

    // ─────────────────────────────────────────
    // Current Page Title
    // ─────────────────────────────────────────

    const pageTitle = isEmployeeAttendance
        ? "Employee Attendance"
        : isOnboardingDetail
            ? "Onboarding Detail"
            : isEmployeeDetail
                ? "Employee Detail"
                : getPageTitle();

    return (
        <SidebarProvider>
            <div className="flex h-screen w-full min-w-0 overflow-hidden">
                {/* Sidebar */}
                <AppSidebar />

                {/* Main Content */}
                <main className="flex h-full min-h-0 min-w-0 flex-1 flex-col overflow-hidden px-4">
                    {/* Fixed Header */}
                    <div className="flex min-h-16 w-full shrink-0 items-center justify-between gap-3 border-b bg-background px-2">
                        {/* Sidebar Trigger + Breadcrumb */}

                        <div className="flex min-h-10 w-full items-center justify-between gap-3">
                            {/* Left: Sidebar Trigger + Breadcrumb */}
                            <div className="flex min-w-0 items-center gap-2">
                                <SidebarTrigger className="-ml-1 shrink-0 cursor-pointer" />

                                <Breadcrumb>
                                    <BreadcrumbList>
                                        <BreadcrumbItem>
                                            <BreadcrumbLink asChild>
                                                <Link to="/dashboard">
                                                    {formatRole(user, "User")}
                                                </Link>
                                            </BreadcrumbLink>
                                        </BreadcrumbItem>

                                        <BreadcrumbSeparator />

                                        {isEmployeeAttendance ? (
                                            <>
                                                <BreadcrumbItem>
                                                    <BreadcrumbLink asChild>
                                                        <Link to="/attendance/list">
                                                            Attendance List
                                                        </Link>
                                                    </BreadcrumbLink>
                                                </BreadcrumbItem>
                                                <BreadcrumbSeparator />
                                                <BreadcrumbItem>
                                                    <BreadcrumbPage>{pageTitle}</BreadcrumbPage>
                                                </BreadcrumbItem>
                                            </>
                                        ) : isOnboardingDetail ? (
                                            <>
                                                <BreadcrumbItem>
                                                    <BreadcrumbLink asChild>
                                                        <Link to="/onboarding">Onboarding</Link>
                                                    </BreadcrumbLink>
                                                </BreadcrumbItem>
                                                <BreadcrumbSeparator />
                                                <BreadcrumbItem>
                                                    <BreadcrumbPage>{pageTitle}</BreadcrumbPage>
                                                </BreadcrumbItem>
                                            </>
                                        ) : isEmployeeDetail ? (
                                            <>
                                                <BreadcrumbItem>
                                                    <BreadcrumbLink asChild>
                                                        <Link to="/employee">Employee List</Link>
                                                    </BreadcrumbLink>
                                                </BreadcrumbItem>
                                                <BreadcrumbSeparator />
                                                <BreadcrumbItem>
                                                    <BreadcrumbPage>{pageTitle}</BreadcrumbPage>
                                                </BreadcrumbItem>
                                            </>
                                        ) : (
                                            <BreadcrumbItem>
                                                <BreadcrumbPage>{pageTitle}</BreadcrumbPage>
                                            </BreadcrumbItem>
                                        )}
                                    </BreadcrumbList>
                                </Breadcrumb>
                            </div>

                            {/* Right: Profile Dropdown */}
                            <div className="shrink-0">
                                <ProfileDropdown />
                            </div>
                        </div>
                    </div>

                    <div className="flex min-h-0 w-full min-w-0 flex-1 flex-col overflow-y-auto overflow-x-hidden space-y-5 py-4">
                        <h1 className="text-2xl font-medium">{pageTitle}</h1>

                        <div className="w-full min-w-0 max-w-full">
                            <Outlet />
                        </div>
                    </div>
                </main>
            </div>
        </SidebarProvider>
    );
}
