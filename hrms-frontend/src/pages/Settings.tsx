import { useEffect, useMemo } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

import { useAuthStore } from "@/store/auth.store";
import { canViewModule } from "@/utilis/roleUtils";

import AttendanceSettings from "./settings/AttendanceSettings";
import GeneralSettings from "./settings/GeneralSettings";
import OnboardingSettings from "./settings/Onboardingchecklistsettings";

const SETTINGS_ROUTES = {
    general: "/settings/general",
    attendance: "/settings/attendance",
    onboardingchecklist: "/settings/onboarding-checklist",
} as const;

type SettingsTab = keyof typeof SETTINGS_ROUTES;

function Settings() {
    const location = useLocation();
    const navigate = useNavigate();
    const { user } = useAuthStore();

    const currentPath = location.pathname.replace(/\/+$/, "");

    // PBAC permissions
    const canViewGeneral = canViewModule(user, "settings");
    const canViewAttendance = canViewModule(user, "attendance");
    const canViewOnboarding = canViewModule(user, "onboarding");

    const allowedRoutes = useMemo<Record<string, boolean>>(
        () => ({
            [SETTINGS_ROUTES.general]: canViewGeneral,
            [SETTINGS_ROUTES.attendance]: canViewAttendance,
            [SETTINGS_ROUTES.onboardingchecklist]: canViewOnboarding,
        }),
        [canViewGeneral, canViewAttendance, canViewOnboarding],
    );

    const firstAllowedRoute = canViewGeneral
        ? SETTINGS_ROUTES.general
        : canViewAttendance
            ? SETTINGS_ROUTES.attendance
            : canViewOnboarding
                ? SETTINGS_ROUTES.onboardingchecklist
                : null;

    const activeTab: SettingsTab =
        currentPath === SETTINGS_ROUTES.attendance
            ? "attendance"
            : currentPath === SETTINGS_ROUTES.onboardingchecklist
                ? "onboardingchecklist"
                : "general";

    // Redirect to the first permitted settings tab
    useEffect(() => {
        if (!firstAllowedRoute) return;

        if (!allowedRoutes[currentPath]) {
            navigate(firstAllowedRoute, { replace: true });
        }
    }, [currentPath, firstAllowedRoute, allowedRoutes, navigate]);

    const handleTabChange = (value: string) => {
        const route = SETTINGS_ROUTES[value as SettingsTab];

        if (route && allowedRoutes[route]) {
            navigate(route);
        }
    };

    // No settings access
    if (!firstAllowedRoute) return null;

    // Wait for route redirect
    if (!allowedRoutes[currentPath]) return null;

    return (
        <div className="w-full min-w-0">
            <Tabs value={activeTab} onValueChange={handleTabChange} className="w-full">
                <TabsList>
                    {canViewGeneral && <TabsTrigger value="general">General</TabsTrigger>}

                    {canViewAttendance && <TabsTrigger value="attendance">Attendance</TabsTrigger>}

                    {canViewOnboarding && (
                        <TabsTrigger value="onboardingchecklist">Onboarding Checklist</TabsTrigger>
                    )}
                </TabsList>

                {canViewGeneral && (
                    <TabsContent value="general">
                        <GeneralSettings />
                    </TabsContent>
                )}

                {canViewAttendance && (
                    <TabsContent value="attendance">
                        <AttendanceSettings />
                    </TabsContent>
                )}

                {canViewOnboarding && (
                    <TabsContent value="onboardingchecklist">
                        <OnboardingSettings />
                    </TabsContent>
                )}
            </Tabs>
        </div>
    );
}

export default Settings;
