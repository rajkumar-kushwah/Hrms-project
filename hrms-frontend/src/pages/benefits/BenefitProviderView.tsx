
import { useQuery } from "@tanstack/react-query";
import {  useNavigate, useParams } from "react-router-dom";
import {
    ArrowLeft,
    Building2,
    CalendarDays,
    ExternalLink,
    FileText,
    Globe,
    Mail,
    MapPin,
    Phone,
    ShieldCheck,
    UserRound,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

import { useAuthStore } from "@/store/auth.store";
import { canViewModule } from "@/utilis/roleUtils";
import { getBenefitProviderById } from "@/services/benefitProvder.service";

import type {
    BenefitProviderDetails,
    BenefitProviderType,
} from "@/types/benefitsProvider.types";

// type ProviderDetails = BenefitProvider & {
//     plans?: {
//         id: string;
//         name: string;
//         code: string;
//         isActive: boolean;
//     }[];
// };

const providerTypeLabels: Record<BenefitProviderType, string> = {
    INSURANCE_COMPANY: "Insurance Company",
    TPA: "TPA",
    BROKER: "Broker",
};

const formatDate = (date?: string | null) => {
    if (!date) return "—";

    const parsedDate = new Date(date);

    if (Number.isNaN(parsedDate.getTime())) return "—";

    return parsedDate.toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
    });
};

const getWebsiteUrl = (website?: string | null) => {
    if (!website) return null;

    return /^https?:\/\//i.test(website)
        ? website
        : `https://${website}`;
};

export default function BenefitProviderView() {
    const { id } = useParams<{ id: string }>();
    const navigate = useNavigate();

    const { user } = useAuthStore();
    const canView = canViewModule(user, "benefit_providers");

    const {
        data: provider,
        isLoading,
        isError,
        error,
        refetch,
    } = useQuery<BenefitProviderDetails>({
        queryKey: ["benefit-provider", id],
        queryFn: () => {
            if (!id) {
                throw new Error("Provider ID is missing");
            }

            return getBenefitProviderById(id);
        },
        enabled: canView && Boolean(id),
    });

    if (!canView) return null;

    if (isLoading) {
        return (
            <div className="p-6 text-center text-sm text-muted-foreground">
                Loading provider details...
            </div>
        );
    }

    if (isError || !provider) {
        return (
            <div className="space-y-4 p-4 md:p-6">
                <Button
                    variant="outline"
                    onClick={() => navigate("/benefits/providers")}
                >
                    <ArrowLeft className="mr-2 h-4 w-4" />
                    Back to Providers
                </Button>

                <Card className="p-6 text-center">
                    <p className="text-sm text-destructive">
                        {error instanceof Error
                            ? error.message
                            : "Unable to load provider details."}
                    </p>

                    <Button
                        variant="outline"
                        size="sm"
                        className="mt-4"
                        onClick={() => refetch()}
                    >
                        Try Again
                    </Button>
                </Card>
            </div>
        );
    }

    const websiteUrl = getWebsiteUrl(provider.website);

    return (
        <div className="space-y-5 p-4 md:p-6">
            {/* Header */}
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                <div className="flex items-start gap-3">
                    <Button
                        variant="outline"
                        size="icon"
                        onClick={() => navigate("/benefits/providers")}
                        aria-label="Back to providers"
                    >
                        <ArrowLeft className="h-4 w-4" />
                    </Button>

                    <div>
                        <h1 className="text-2xl font-bold tracking-tight">
                            Provider Details
                        </h1>
                        <p className="mt-1 text-sm text-muted-foreground">
                            View complete benefit provider information
                        </p>
                    </div>
                </div>

                <Button
                    variant="outline"
                    onClick={() => navigate("/benefits/providers")}
                >
                    <Building2 className="mr-2 h-4 w-4" />
                    Provider Directory
                </Button>
            </div>

            {/* Provider Summary */}
            <Card className="rounded-xl p-5">
                <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                    <div className="flex items-center gap-4">
                        <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                            <Building2 className="h-7 w-7" />
                        </div>

                        <div className="min-w-0">
                            <CardTitle className="text-xl">
                                {provider.name}
                            </CardTitle>

                            <CardDescription className="mt-1">
                                Provider Code: {provider.code}
                            </CardDescription>

                            <div className="mt-2 flex flex-wrap items-center gap-2">
                                <Badge variant="outline">
                                    {providerTypeLabels[provider.providerType]}
                                </Badge>

                                <Badge
                                    variant="outline"
                                    className={
                                        provider.isActive
                                            ? "border-green-200 bg-green-50 text-green-700 dark:border-green-900 dark:bg-green-950 dark:text-green-400"
                                            : "border-orange-200 bg-orange-50 text-orange-700 dark:border-orange-900 dark:bg-orange-950 dark:text-orange-400"
                                    }
                                >
                                    {provider.isActive ? "Active" : "Inactive"}
                                </Badge>
                            </div>
                        </div>
                    </div>
                </div>
            </Card>

            {/* Contact Information */}
            <Card className="rounded-xl p-5">
                <div className="mb-5 flex items-center gap-2">
                    <UserRound className="h-5 w-5 text-primary" />
                    <CardTitle className="text-base">
                        Contact Information
                    </CardTitle>
                </div>

                <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
                    <DetailItem
                        label="Contact Person"
                        value={provider.contactPerson}
                        icon={<UserRound />}
                    />

                    <DetailItem
                        label="Email Address"
                        icon={<Mail />}
                        value={
                            provider.email ? (
                                <a
                                    href={`mailto:${provider.email}`}
                                    className="break-all text-primary hover:underline"
                                >
                                    {provider.email}
                                </a>
                            ) : null
                        }
                    />

                    <DetailItem
                        label="Phone Number"
                        icon={<Phone />}
                        value={
                            provider.phone ? (
                                <a
                                    href={`tel:${provider.phone}`}
                                    className="text-primary hover:underline"
                                >
                                    {provider.phone}
                                </a>
                            ) : null
                        }
                    />

                    <DetailItem
                        label="Website / Portal"
                        icon={<Globe />}
                        value={
                            websiteUrl ? (
                                <a
                                    href={websiteUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex max-w-full items-center gap-1 break-all text-primary hover:underline"
                                >
                                    {provider.website}
                                    <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                                </a>
                            ) : null
                        }
                    />

                    <DetailItem
                        label="Country Code"
                        value={provider.countryCode}
                        icon={<Globe />}
                    />

                    <DetailItem
                        label="Created On"
                        value={formatDate(provider.createdAt)}
                        icon={<CalendarDays />}
                    />
                </div>
            </Card>

            {/* Address */}
            <Card className="rounded-xl p-5">
                <div className="mb-4 flex items-center gap-2">
                    <MapPin className="h-5 w-5 text-primary" />
                    <CardTitle className="text-base">
                        Address Information
                    </CardTitle>
                </div>

                <p className="whitespace-pre-wrap text-sm text-muted-foreground">
                    {provider.address || "No address information available."}
                </p>
            </Card>

            {/* Notes */}
            <Card className="rounded-xl p-5">
                <div className="mb-4 flex items-center gap-2">
                    <FileText className="h-5 w-5 text-primary" />
                    <CardTitle className="text-base">
                        Additional Notes
                    </CardTitle>
                </div>

                <p className="whitespace-pre-wrap text-sm text-muted-foreground">
                    {provider.notes || "No additional notes available."}
                </p>
            </Card>

            {/* Linked Plans */}
            <Card className="rounded-xl p-5">
                <div className="mb-4 flex items-center gap-2">
                    <ShieldCheck className="h-5 w-5 text-primary" />
                    <CardTitle className="text-base">
                        Linked Benefit Plans
                    </CardTitle>
                </div>

                {provider.plans?.length ? (
                    <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                            <thead className="bg-muted/40">
                                <tr className="border-y">
                                    <th className="px-4 py-3 text-left font-medium">
                                        Plan Name
                                    </th>
                                    <th className="px-4 py-3 text-left font-medium">
                                        Plan Code
                                    </th>
                                    <th className="px-4 py-3 text-left font-medium">
                                        Status
                                    </th>
                                </tr>
                            </thead>

                            <tbody>
                                {provider.plans.map((plan) => (
                                    <tr
                                        key={plan.id}
                                        className="border-b last:border-0"
                                    >
                                        <td className="px-4 py-3 font-medium">
                                            {plan.name}
                                        </td>
                                        <td className="px-4 py-3">
                                            {plan.code}
                                        </td>
                                        <td className="px-4 py-3">
                                            <Badge variant="outline">
                                                {plan.isActive
                                                    ? "Active"
                                                    : "Inactive"}
                                            </Badge>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                ) : (
                    <p className="text-sm text-muted-foreground">
                        No benefit plans are linked to this provider.
                    </p>
                )}
            </Card>
        </div>
    );
}

function DetailItem({
    label,
    value,
    icon,
}: {
    label: string;
    value?: React.ReactNode;
    icon?: React.ReactNode;
}) {
    return (
        <div className="min-w-0 space-y-1.5">
            <p className="flex items-center gap-2 text-xs text-muted-foreground">
                {icon}
                {label}
            </p>

            <div className="break-words text-sm font-medium">
                {value || "—"}
            </div>
        </div>
    );
}
