import { useMemo } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import dayjs from "dayjs";
import {
    AlertCircle,
    ArrowUpRight,
    Building2,
    CalendarClock,
    CheckCircle,
    Clock3,
    FileText,
    Loader2,
    ShieldCheck,
    Users,
} from "lucide-react";

import { Card, CardDescription, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

import { getBenefitProviders } from "@/services/benefitProvder.service";
import { getBenefitPlans } from "@/services/benefitPlan.service";
import { useBenefitEnrollments } from "@/hooks/benefitEnrollment.hooks";

import type { GetBenefitEnrollmentsInput, BenefitEnrollmentStatus } from "@/types/benefitEnrollment.types";

import { useAuthStore } from "@/store/auth.store";
import { canViewModule } from "@/utilis/roleUtils";

const formatDate = (date?: string | null) =>
    date && dayjs(date).isValid() ? dayjs(date).format("DD MMM YYYY") : "—";

const enrollmentStatusOptions: {
    value: BenefitEnrollmentStatus;
    label: string;
    className: string;
}[] = [
        {
            value: "DRAFT",
            label: "Draft",
            className: "border-muted bg-muted text-muted-foreground",
        },
        {
            value: "PENDING",
            label: "Pending",
            className: "border-orange-200 bg-orange-50 text-orange-700",
        },
        {
            value: "ACTIVE",
            label: "Active",
            className: "border-green-200 bg-green-50 text-green-700",
        },
        {
            value: "REJECTED",
            label: "Rejected",
            className: "border-red-200 bg-red-50 text-red-700",
        },
        {
            value: "CANCELLED",
            label: "Cancelled",
            className: "border-muted bg-muted text-muted-foreground",
        },
        {
            value: "EXPIRED",
            label: "Expired",
            className: "border-muted bg-muted text-muted-foreground",
        },
    ];

const getStatusOption = (status: BenefitEnrollmentStatus) =>
    enrollmentStatusOptions.find((option) => option.value === status);

export default function BenefitsDashboard() {
    const user = useAuthStore((state) => state.user);

    const canViewDashboard = canViewModule(user, "benefits_dashboard");
    const canViewProviders = canViewModule(user, "benefit_providers");
    const canViewPlans = canViewModule(user, "benefit_plans");
    const canViewEnrollments = canViewModule(user, "benefit_enrollments");

    const providersQuery = useQuery({
        queryKey: ["benefit-providers", "dashboard"],
        queryFn: async () => {
            const filters = { page: 1, limit: 100 };
            const firstPage = await getBenefitProviders(filters);

            if (firstPage.pagination.totalPages <= 1) {
                return firstPage;
            }

            const remainingPages = await Promise.all(
                Array.from(
                    { length: firstPage.pagination.totalPages - 1 },
                    (_, index) =>
                        getBenefitProviders({ ...filters, page: index + 2 }),
                ),
            );

            return {
                ...firstPage,
                data: [
                    ...firstPage.data,
                    ...remainingPages.flatMap((pageResult) => pageResult.data),
                ],
            };
        },
        enabled: canViewDashboard && canViewProviders,
        staleTime: 60_000,
    });

    const plansQuery = useQuery({
        queryKey: ["benefit-plans", "dashboard"],
        queryFn: async () => {
            const filters = {
                status: "ALL" as const,
                page: 1,
                limit: 100,
                sortBy: "createdAt" as const,
                sortOrder: "desc" as const,
            };
            const firstPage = await getBenefitPlans(filters);

            if (firstPage.pagination.totalPages <= 1) {
                return firstPage;
            }

            const remainingPages = await Promise.all(
                Array.from(
                    { length: firstPage.pagination.totalPages - 1 },
                    (_, index) =>
                        getBenefitPlans({ ...filters, page: index + 2 }),
                ),
            );

            return {
                ...firstPage,
                data: [
                    ...firstPage.data,
                    ...remainingPages.flatMap((pageResult) => pageResult.data),
                ],
            };
        },
        enabled: canViewDashboard && canViewPlans,
        staleTime: 60_000,
    });

    const recentEnrollmentFilters: GetBenefitEnrollmentsInput = {
        status: "ALL",
        page: 1,
        limit: 5,
        sortBy: "createdAt",
        sortOrder: "desc",
    };

    const activeEnrollmentFilters: GetBenefitEnrollmentsInput = {
        status: "ACTIVE",
        page: 1,
        limit: 1,
        sortBy: "createdAt",
        sortOrder: "desc",
    };

    const pendingEnrollmentFilters: GetBenefitEnrollmentsInput = {
        status: "PENDING",
        page: 1,
        limit: 1,
        sortBy: "createdAt",
        sortOrder: "desc",
    };

    const recentEnrollmentsQuery = useBenefitEnrollments(
        recentEnrollmentFilters,
        canViewDashboard && canViewEnrollments,
    );

    const activeEnrollmentsQuery = useBenefitEnrollments(
        activeEnrollmentFilters,
        canViewDashboard && canViewEnrollments,
    );

    const pendingEnrollmentsQuery = useBenefitEnrollments(
        pendingEnrollmentFilters,
        canViewDashboard && canViewEnrollments,
    );

    const providers = providersQuery.data?.data ?? [];
    const plans = plansQuery.data?.data ?? [];
    const recentEnrollments = recentEnrollmentsQuery.data?.data ?? [];

    const isLoading =
        (canViewProviders && providersQuery.isLoading) ||
        (canViewPlans && plansQuery.isLoading) ||
        (canViewEnrollments &&
            (recentEnrollmentsQuery.isLoading ||
                activeEnrollmentsQuery.isLoading ||
                pendingEnrollmentsQuery.isLoading));

    const hasError =
        (canViewProviders && providersQuery.isError) ||
        (canViewPlans && plansQuery.isError) ||
        (canViewEnrollments &&
            (recentEnrollmentsQuery.isError ||
                activeEnrollmentsQuery.isError ||
                pendingEnrollmentsQuery.isError));

    const data = useMemo(() => {
        const today = dayjs().startOf("day");
        const renewalLimit = today.add(30, "day");

        const activeProviders = providers.filter((provider) => provider.isActive);

        const activePlans = plans.filter((plan) => {
            const startDate = dayjs(plan.policyStartDate).startOf("day");
            const endDate = dayjs(plan.policyEndDate).startOf("day");

            return (
                plan.isActive &&
                startDate.isValid() &&
                endDate.isValid() &&
                !startDate.isAfter(today) &&
                !endDate.isBefore(today)
            );
        });

        const expiredPolicies = plans.filter((plan) => {
            const endDate = dayjs(plan.policyEndDate).startOf("day");
            return endDate.isValid() && endDate.isBefore(today);
        });

        const renewals = plans
            .filter((plan) => {
                const endDate = dayjs(plan.policyEndDate).startOf("day");

                return (
                    plan.isActive &&
                    endDate.isValid() &&
                    !endDate.isBefore(today) &&
                    !endDate.isAfter(renewalLimit)
                );
            })
            .map((plan) => ({
                id: plan.id,
                planName: plan.name,
                providerName: plan.provider?.name ?? "—",
                endDate: plan.policyEndDate,
                daysLeft: dayjs(plan.policyEndDate)
                    .startOf("day")
                    .diff(today, "day"),
            }))
            .sort((first, second) => first.daysLeft - second.daysLeft);

        return {
            totalProviders: providers.length,
            activeProviders: activeProviders.length,
            totalPlans: plansQuery.data?.pagination.total ?? plans.length,
            activePlans: activePlans.length,
            expiredPolicies: expiredPolicies.length,
            totalEnrollments:
                recentEnrollmentsQuery.data?.pagination.total ?? 0,
            activeEnrollments:
                activeEnrollmentsQuery.data?.pagination.total ?? 0,
            pendingEnrollments:
                pendingEnrollmentsQuery.data?.pagination.total ?? 0,
            renewals,
            recent: recentEnrollments,
        };
    }, [
        providers,
        plans,
        plansQuery.data?.pagination.total,
        recentEnrollments,
        recentEnrollmentsQuery.data?.pagination.total,
        activeEnrollmentsQuery.data?.pagination.total,
        pendingEnrollmentsQuery.data?.pagination.total,
    ]);

    if (!canViewDashboard) return null;

    const stats = [
        ...(canViewProviders
            ? [
                {
                    title: "Total Providers",
                    value: data.totalProviders,
                    note: `${data.activeProviders} active`,
                    icon: Building2,
                    tone: "bg-card-blue-light text-card-blue",
                },
            ]
            : []),
        ...(canViewPlans
            ? [
                {
                    title: "Active Policies",
                    value: data.activePlans,
                    note: `${data.totalPlans} total plans`,
                    icon: ShieldCheck,
                    tone: "bg-card-green-light text-card-green",
                },
                {
                    title: "Upcoming Renewals",
                    value: data.renewals.length,
                    note: "Expiring within 30 days",
                    icon: CalendarClock,
                    tone: "bg-card-orange-light text-card-orange",
                },
            ]
            : []),
        ...(canViewEnrollments
            ? [
                {
                    title: "Total Enrollments",
                    value: data.totalEnrollments,
                    note: "All enrollment records",
                    icon: Users,
                    tone: "bg-card-purple-light text-card-purple",
                },
                {
                    title: "Active Enrollments",
                    value: data.activeEnrollments,
                    note: "Currently active coverage",
                    icon: CheckCircle,
                    tone: "bg-card-green-light text-card-green",
                },
                {
                    title: "Pending Approvals",
                    value: data.pendingEnrollments,
                    note: "Waiting for HR review",
                    icon: Clock3,
                    tone: "bg-card-orange-light text-card-orange",
                },
            ]
            : []),
    ];

    const policyOverview = [
        {
            title: "Active Policies",
            value: data.activePlans,
            icon: CheckCircle,
            color: "text-green-600",
        },
        {
            title: "Expiring Soon",
            value: data.renewals.length,
            icon: Clock3,
            color: "text-orange-500",
        },
        {
            title: "Expired Policies",
            value: data.expiredPolicies,
            icon: AlertCircle,
            color: "text-red-500",
        },
    ];

    const retryQueries = () => {
        if (canViewProviders) void providersQuery.refetch();
        if (canViewPlans) void plansQuery.refetch();
        if (canViewEnrollments) {
            void recentEnrollmentsQuery.refetch();
            void activeEnrollmentsQuery.refetch();
            void pendingEnrollmentsQuery.refetch();
        }
    };

    return (
        <div className="space-y-5 p-4 md:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h1 className="text-xl font-semibold">Benefits Dashboard</h1>
                    <p className="text-sm text-muted-foreground">
                        Monitor providers, insurance plans and employee benefit enrollments.
                    </p>
                </div>
                <Badge variant="outline" className="px-3 py-1">
                    <ShieldCheck className="mr-2 h-4 w-4" />
                    Benefits Overview
                </Badge>
            </div>

            {isLoading && (
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Loading benefits data...
                </div>
            )}

            {hasError && (
                <div className="flex items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    Failed to load some benefits data. Please try again.
                    <Button
                        variant="outline"
                        size="sm"
                        className="ml-auto"
                        onClick={retryQueries}
                    >
                        Retry
                    </Button>
                </div>
            )}

            <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
                {stats.map((stat) => (
                    <Card key={stat.title} className="rounded-xl p-4">
                        <div className="flex items-center gap-3">
                            <div
                                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${stat.tone}`}
                            >
                                <stat.icon className="h-5 w-5" />
                            </div>
                            <div className="min-w-0">
                                <p className="text-sm font-medium">{stat.title}</p>
                                <p className="text-2xl font-bold tabular-nums">
                                    {stat.value}
                                </p>
                            </div>
                        </div>
                        <p className="mt-2 text-xs text-muted-foreground">
                            {stat.note}
                        </p>
                    </Card>
                ))}
            </div>

            {canViewPlans && (
                <Card className="rounded-xl p-4">
                    <div className="mb-4">
                        <CardTitle className="text-base">Policy Overview</CardTitle>
                        <CardDescription className="mt-1">
                            Current policy validity and renewal status
                        </CardDescription>
                    </div>
                    <div className="grid gap-3 sm:grid-cols-3">
                        {policyOverview.map((item) => (
                            <div
                                key={item.title}
                                className="flex items-center justify-between rounded-lg border p-3"
                            >
                                <div className="flex items-center gap-2">
                                    <item.icon className={`h-5 w-5 ${item.color}`} />
                                    <span className="text-sm font-medium">
                                        {item.title}
                                    </span>
                                </div>
                                <span className="text-xl font-bold tabular-nums">
                                    {item.value}
                                </span>
                            </div>
                        ))}
                    </div>
                </Card>
            )}

            <div className="grid gap-5 xl:grid-cols-2">
                {canViewEnrollments && (
                    <Card className="overflow-hidden rounded-xl">
                        <div className="flex items-center justify-between gap-3 p-4">
                            <div>
                                <CardTitle className="text-base">
                                    Recent Enrollments
                                </CardTitle>
                                <CardDescription className="mt-1">
                                    Latest employee benefit enrollments
                                </CardDescription>
                            </div>
                            <Button asChild variant="add" size="xs">
                                <Link to="/benefits/enrollments">
                                    View all
                                    <ArrowUpRight className="ml-1 h-4 w-4" />
                                </Link>
                            </Button>
                        </div>

                        {recentEnrollmentsQuery.isLoading ? (
                            <div className="flex justify-center border-t py-8">
                                <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
                            </div>
                        ) : data.recent.length > 0 ? (
                            <div className="overflow-x-auto">
                                <table className="w-full text-sm">
                                    <thead>
                                        <tr className="border-y bg-muted/40 text-left">
                                            <th className="px-4 py-3 font-medium">Employee</th>
                                            <th className="px-4 py-3 font-medium">Plan</th>
                                            <th className="px-4 py-3 font-medium">Date</th>
                                            <th className="px-4 py-3 font-medium">Status</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {data.recent.map((enrollment) => {
                                            const statusOption = getStatusOption(enrollment.status);
                                            return (
                                                <tr
                                                    key={enrollment.id}
                                                    className="border-b last:border-0"
                                                >
                                                    <td className="px-4 py-3">
                                                        <p className="font-medium">
                                                            {enrollment.employee.name}
                                                        </p>
                                                        <p className="text-xs text-muted-foreground">
                                                            {enrollment.enrollmentCode}
                                                        </p>
                                                    </td>
                                                    <td className="px-4 py-3">
                                                        {enrollment.plan.name}
                                                    </td>
                                                    <td className="whitespace-nowrap px-4 py-3">
                                                        {formatDate(enrollment.enrollmentDate)}
                                                    </td>
                                                    <td className="px-4 py-3">
                                                        <Badge
                                                            variant="outline"
                                                            className={statusOption?.className}
                                                        >
                                                            {statusOption?.label ?? enrollment.status}
                                                        </Badge>
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        ) : (
                            <div className="flex flex-col items-center border-t px-4 py-8 text-center">
                                <FileText className="mb-2 h-8 w-8 text-muted-foreground" />
                                <p className="text-sm font-medium">No enrollments yet</p>
                            </div>
                        )}
                    </Card>
                )}

                {canViewPlans && (
                    <Card className="overflow-hidden rounded-xl">
                        <div className="flex items-center justify-between gap-3 p-4">
                            <div>
                                <CardTitle className="text-base">
                                    Upcoming Policy Renewals
                                </CardTitle>
                                <CardDescription className="mt-1">
                                    Active policies expiring within the next 30 days
                                </CardDescription>
                            </div>
                            <Button asChild variant="add" size="xs">
                                <Link to="/benefits/plans">
                                    View plans
                                    <ArrowUpRight className="ml-1 h-4 w-4" />
                                </Link>
                            </Button>
                        </div>

                        {plansQuery.isLoading ? (
                            <div className="flex justify-center border-t py-8">
                                <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
                            </div>
                        ) : data.renewals.length > 0 ? (
                            <div className="overflow-x-auto">
                                <table className="w-full text-sm">
                                    <thead>
                                        <tr className="border-y bg-muted/40 text-left">
                                            <th className="px-4 py-3 font-medium">Plan</th>
                                            <th className="px-4 py-3 font-medium">Provider</th>
                                            <th className="px-4 py-3 font-medium">Expiry</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {data.renewals.map((item) => (
                                            <tr key={item.id} className="border-b last:border-0">
                                                <td className="px-4 py-3 font-medium">
                                                    {item.planName}
                                                </td>
                                                <td className="px-4 py-3">
                                                    {item.providerName}
                                                </td>
                                                <td className="whitespace-nowrap px-4 py-3">
                                                    {formatDate(item.endDate)}
                                                    <span className="ml-2 text-xs text-orange-600">
                                                        {item.daysLeft === 0
                                                            ? "Today"
                                                            : `${item.daysLeft} days left`}
                                                    </span>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        ) : (
                            <div className="flex flex-col items-center border-t px-4 py-8 text-center">
                                <CalendarClock className="mb-2 h-8 w-8 text-muted-foreground" />
                                <p className="text-sm font-medium">No upcoming renewals</p>
                                <p className="mt-1 text-xs text-muted-foreground">
                                    No active policy is expiring within the next 30 days.
                                </p>
                            </div>
                        )}
                    </Card>
                )}
            </div>
        </div>
    );
}
