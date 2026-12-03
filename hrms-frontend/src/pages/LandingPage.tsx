import {
    ArrowRight,
    CalendarDays,
    CircleDollarSign,
    ShieldCheck,
    Users,
    Clock3,
    Building2,
    Sun,
    Moon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import Light_BG from "../assets/Light_BG.png";
import { useTheme } from "@/providers/theme-context";

const features = [
    {
        icon: Users,
        number: "01",
        title: "Employee Management",
        description: "Manage employee profiles and company information easily.",
    },
    {
        icon: Clock3,
        number: "02",
        title: "Attendance",
        description: "Track employee attendance and daily punch-in and punch-out.",
    },
    {
        icon: CalendarDays,
        number: "03",
        title: "Leave Management",
        description: "Manage leave requests, approvals and leave balances.",
    },
    {
        icon: CircleDollarSign,
        number: "04",
        title: "Payroll",
        description: "Manage salaries, deductions and monthly payroll.",
    },
    {
        icon: Building2,
        number: "05",
        title: "Branches",
        description: "Manage company branches and their locations.",
    },
    {
        icon: ShieldCheck,
        number: "06",
        title: "Roles & Permissions",
        description: "Control access with dynamic permission-based access control.",
    },
];

const LandingPage = () => {
    const { dark, toggleTheme } = useTheme();

    const scrollToSection = (id: string) => {
        const section = document.getElementById(id);

        if (!section) return;

        section.scrollIntoView({
            behavior: "smooth",
            block: "start",
        });
    };

    const navigateToLogin = () => {
        window.location.assign("/signin");
    };

    const dashboardStats = [
        {
            title: "Employees",
            value: "120",
            description: "Active employees",
            icon: Users,
            iconClass: "bg-blue-500/10 text-blue-600",
        },
        {
            title: "Attendance",
            value: "94%",
            description: "Today's attendance",
            icon: Clock3,
            iconClass: "bg-green-500/10 text-green-600",
        },
        {
            title: "Leave Requests",
            value: "08",
            description: "Awaiting approval",
            icon: CalendarDays,
            iconClass: "bg-orange-500/10 text-orange-600",
        },
        {
            title: "Payroll",
            value: "₹2.4L",
            description: "Monthly payroll",
            icon: CircleDollarSign,
            iconClass: "bg-purple-500/10 text-purple-600",
        },
    ];

    return (
        <div className="min-h-screen w-full bg-background text-foreground">
            <style>
                {`
                    html {
                        scroll-behavior: smooth;
                        scroll-padding-top: 80px;
                    }

                    @keyframes floatBadge {
                        0%, 100% {
                            transform: translateY(0);
                        }
                        50% {
                            transform: translateY(-8px);
                        }
                    }

                    .float-badge {
                        animation: floatBadge 3s ease-in-out infinite;
                    }
                `}
            </style>

            {/* Navbar */}
            <header className="sticky top-0 z-50 w-full border-b bg-background/95 backdrop-blur">
                <div className="mx-auto flex h-16 max-w-[1500px] items-center justify-between gap-4 px-4 sm:px-6">
                    <button
                        type="button"
                        onClick={() => scrollToSection("home")}
                        className="flex shrink-0 cursor-pointer items-center gap-3"
                        aria-label="Go to home"
                    >
                        <img
                            src={Light_BG}
                            alt="Dynamic HRMS Logo"
                            className="h-10 w-auto rounded-lg object-contain"
                        />
                        <span className="text-xl font-bold">HRMS</span>
                    </button>

                    <nav className="hidden items-center gap-8 md:flex">
                        {[
                            { label: "Home", id: "home" },
                            { label: "Features", id: "features" },
                            { label: "Contact", id: "contact" },
                        ].map((item) => (
                            <button
                                key={item.id}
                                type="button"
                                onClick={() => scrollToSection(item.id)}
                                className="cursor-pointer text-sm font-medium transition-colors hover:text-[var(--themePrimary)]"
                            >
                                {item.label}
                            </button>
                        ))}
                    </nav>

                    <div className="flex shrink-0 items-center gap-3">
                        <button
                            type="button"
                            onClick={toggleTheme}
                            className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border border-transparent transition hover:border-[var(--logo-green)] hover:bg-[var(--logo-green)]/10"
                            aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
                        >
                            {dark ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
                        </button>

                        <Button
                            onClick={navigateToLogin}
                            className="cursor-pointer bg-[var(--logo-green)] px-5 font-medium text-black hover:bg-[var(--logo-green)]/90"
                        >
                            Login
                        </Button>
                    </div>
                </div>
            </header>

            <main>
                {/* Hero */}
                <section
                    id="home"
                    className="mx-auto grid max-w-[1500px] scroll-mt-24 items-center gap-12 px-5 py-14 sm:px-6 lg:grid-cols-2 lg:py-20"
                >
                    <div>
                        <p className="mb-4 font-medium tracking-wide text-[var(--themePrimary)]">
                            HUMAN RESOURCE MANAGEMENT SYSTEM
                        </p>

                        <h1 className="text-4xl font-bold leading-tight md:text-5xl xl:text-6xl">
                            Manage Your Workforce
                            <span className="block text-[var(--themePrimary)]">
                                Smarter & Simpler
                            </span>
                        </h1>

                        <p className="mt-6 max-w-xl text-base leading-7 text-muted-foreground sm:text-lg">
                            Manage employees, attendance, leave, payroll and company operations from
                            one powerful HR management platform.
                        </p>

                        <div className="mt-8">
                            <Button
                                size="lg"
                                onClick={navigateToLogin}
                                className="group cursor-pointer bg-[var(--themePrimary)] py-5 text-base font-medium text-white transition-colors hover:bg-[var(--themePrimary)]/90"
                            >
                                Login to Dashboard
                                <ArrowRight className="ml-2 h-4 w-4 transition-transform group-hover:translate-x-1" />
                            </Button>
                        </div>
                    </div>

                    {/* Dashboard Preview */}
                    <div className="relative flex items-center justify-center px-2 py-10 sm:px-6">
                        <div className="absolute -left-8 -top-8 h-52 w-52 rounded-full bg-[var(--themePrimary)]/20 blur-3xl" />

                        <div className="absolute -right-4 top-1/2 h-72 w-72 -translate-y-1/2 rounded-full bg-[var(--themePrimary)]/20 blur-3xl" />

                        <div className="relative w-full max-w-xl rounded-[28px] border bg-card p-4 shadow-xl sm:p-6">
                            <div className="mb-6 flex items-center justify-between">
                                <div>
                                    <h3 className="text-lg font-semibold">HRMS Dashboard</h3>
                                    <p className="mt-1 text-xs text-muted-foreground">
                                        Workforce overview
                                    </p>
                                </div>

                                <span className="rounded-full bg-[var(--themePrimary)]/10 px-3 py-1.5 text-xs font-medium text-[var(--themePrimary)]">
                                    Overview
                                </span>
                            </div>

                            <div className="grid grid-cols-2 gap-3 sm:gap-4">
                                {dashboardStats.map((stat) => {
                                    const Icon = stat.icon;

                                    return (
                                        <div
                                            key={stat.title}
                                            className="rounded-2xl border bg-background p-3 shadow-sm sm:p-5"
                                        >
                                            <div className="mb-3 flex items-center justify-between gap-2 sm:mb-4">
                                                <p className="text-xs text-muted-foreground sm:text-sm">
                                                    {stat.title}
                                                </p>

                                                <div
                                                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl sm:h-9 sm:w-9 ${stat.iconClass}`}
                                                >
                                                    <Icon className="h-4 w-4 sm:h-5 sm:w-5" />
                                                </div>
                                            </div>

                                            <p className="text-2xl font-bold sm:text-3xl">
                                                {stat.value}
                                            </p>

                                            <p className="mt-1 text-xs text-muted-foreground">
                                                {stat.description}
                                            </p>
                                        </div>
                                    );
                                })}
                            </div>

                            <div className="mt-5 flex items-center justify-between gap-3 rounded-xl bg-[var(--themePrimary)]/5 px-3 py-3 sm:px-4">
                                <div>
                                    <p className="text-sm font-medium">Payroll processed</p>
                                    <p className="text-xs text-muted-foreground">September 2026</p>
                                </div>

                                <span className="shrink-0 rounded-full bg-[var(--themePrimary)]/15 px-3 py-1 text-xs font-medium text-[var(--themePrimary)]">
                                    Completed
                                </span>
                            </div>
                        </div>

                        <div className="float-badge absolute -bottom-2 left-0 flex items-center gap-3 rounded-2xl border bg-card px-3 py-3 shadow-xl sm:left-2 sm:px-4">
                            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--themePrimary)]/10">
                                <ShieldCheck className="h-5 w-5 text-[var(--themePrimary)]" />
                            </div>

                            <div>
                                <p className="text-sm font-semibold">Secure & Reliable</p>
                                <p className="text-xs text-muted-foreground">
                                    Your HR data is protected
                                </p>
                            </div>
                        </div>
                    </div>
                </section>

                {/* Features */}
                <section
                    id="features"
                    className="scroll-mt-24 bg-muted/40 px-5 py-16 dark:bg-[var(--themePrimary)]/5 sm:px-6"
                >
                    <div className="mx-auto max-w-[1500px]">
                        <div className="mx-auto mb-12 max-w-2xl text-center">
                            <h2 className="text-3xl font-bold md:text-4xl">
                                Everything You Need to Manage HR
                            </h2>

                            <p className="mt-4 text-muted-foreground">
                                Powerful features designed to simplify everyday HR operations.
                            </p>
                        </div>

                        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                            {features.map((feature) => {
                                const Icon = feature.icon;

                                return (
                                    <div
                                        key={feature.title}
                                        className="rounded-2xl border bg-card p-6 transition duration-300 hover:-translate-y-1 hover:shadow-lg"
                                    >
                                        <div className="mb-5 flex items-center justify-between">
                                            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[var(--themePrimary)]/10 text-[var(--themePrimary)]">
                                                <Icon className="h-6 w-6" />
                                            </div>

                                            <span className="font-mono text-sm text-muted-foreground">
                                                {feature.number}
                                            </span>
                                        </div>

                                        <h3 className="text-lg font-semibold">{feature.title}</h3>

                                        <p className="mt-2 text-sm leading-6 text-muted-foreground">
                                            {feature.description}
                                        </p>
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                </section>

                {/* Bottom CTA */}
                <section className="px-5 py-16 text-center sm:px-6">
                    <h2 className="text-3xl font-bold">Ready to manage your workforce?</h2>

                    <p className="mx-auto mt-4 max-w-xl text-muted-foreground">
                        Access your HRMS dashboard and manage your organization's operations from
                        one place.
                    </p>

                    <Button
                        size="lg"
                        onClick={navigateToLogin}
                        className="group mt-8 cursor-pointer bg-[var(--themePrimary)] py-5 text-base font-medium text-white hover:bg-[var(--themePrimary)]/90"
                    >
                        Go to Login
                        <ArrowRight className="ml-2 h-4 w-4 transition-transform group-hover:translate-x-1" />
                    </Button>
                </section>
            </main>

            {/* Footer */}
            <footer id="contact" className="scroll-mt-24 border-t bg-[var(--themePrimary)]/5 py-8">
                <div className="mx-auto max-w-[1500px] px-5 sm:px-6">
                    <div className="flex flex-col items-center justify-between gap-6 md:flex-row">
                        <button
                            type="button"
                            onClick={() => scrollToSection("home")}
                            className="group flex cursor-pointer items-center gap-3"
                        >
                            <img
                                src={Light_BG}
                                alt="Dynamic HRMS Logo"
                                className="h-10 w-auto rounded-lg object-contain transition-transform duration-300 group-hover:scale-105"
                            />

                            <span className="text-lg font-bold sm:text-xl">
                                Human Resource Management System
                            </span>
                        </button>

                        <div className="text-center md:text-right">
                            <p className="font-medium">Human Resource Management System</p>

                            <p className="mt-1 text-sm text-muted-foreground">
                                Simplifying HR management for modern organizations.
                            </p>
                        </div>
                    </div>

                    <div className="mt-6 border-t pt-5 text-center text-sm text-muted-foreground">
                        © 2026 Human Resource Management System. All rights reserved.
                    </div>
                </div>
            </footer>
        </div>
    );
};

export default LandingPage;
