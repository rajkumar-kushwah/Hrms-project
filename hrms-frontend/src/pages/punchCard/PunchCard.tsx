import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardTitle } from "@/components/ui/card";
import type { Attendance } from "@/types/attendance.types";
import { punchIn, punchOut, getTodayAttendance } from "@/services/attendance.service";
import { Clock, MapPin, LogIn, LogOut, Loader2 } from "lucide-react";
import { toast } from "sonner";
import React from "react";
import { Button } from "@/components/ui/button";
import { attendanceLocationSchema } from "@/validation/attendance.validation";

function PunchCard() {
    const [attendance, setAttendance] = React.useState<Attendance | null>(null);
    const [loading, setLoading] = React.useState(false);
    const [fetching, setFetching] = React.useState(true);
    const [currentTime, setCurrentTime] = React.useState(new Date());

    React.useEffect(() => {
        let isMounted = true;

        const loadTodayAttendance = async () => {
            try {
                const res = await getTodayAttendance();

                if (isMounted) {
                    setAttendance(res.data.data);
                }
            } catch (error: unknown) {
                if (isMounted) {
                    const message =
                        error instanceof Error
                            ? error.message
                            : "Failed to load today's attendance";

                    toast.error(message);
                }
            } finally {
                if (isMounted) {
                    setFetching(false);
                }
            }
        };

        void loadTodayAttendance();

        return () => {
            isMounted = false;
        };
    }, []);

    React.useEffect(() => {
        const timer = setInterval(() => {
            setCurrentTime(new Date());
        }, 1000);

        return () => clearInterval(timer);
    }, []);

    // GPS Location
    const getCurrentLocation = (): Promise<{
        latitude: number;
        longitude: number;
    }> => {
        return new Promise((resolve, reject) => {
            if (!navigator.geolocation) {
                reject(new Error("Geolocation is not supported by your browser"));
                return;
            }

            navigator.geolocation.getCurrentPosition(
                (position) =>
                    resolve({
                        latitude: position.coords.latitude,
                        longitude: position.coords.longitude,
                    }),
                () => reject(new Error("Failed to get location — please allow location access")),
                {
                    enableHighAccuracy: true,
                    timeout: 10000,
                },
            );
        });
    };

    // Punch In
    const handlePunchIn = async () => {
        setLoading(true);

        try {
            const location = await getCurrentLocation();
            const result = attendanceLocationSchema.safeParse(location);

            if (!result.success) {
                toast.error(result.error.issues[0].message);
                return;
            }

            const res = await punchIn(location);
            setAttendance(res.data.data);
            toast.success(res.data.message);
        } catch (error: unknown) {
            toast.error(error instanceof Error ? error.message : "Failed to punch in");
        } finally {
            setLoading(false);
        }
    };

    // Punch Out
    const handlePunchOut = async () => {
        setLoading(true);

        try {
            const location = await getCurrentLocation();
            const result = attendanceLocationSchema.safeParse(location);

            if (!result.success) {
                toast.error(result.error.issues[0].message);
                return;
            }

            const res = await punchOut(location);
            setAttendance(res.data.data);
            toast.success(res.data.message);
        } catch (error: unknown) {
            toast.error(error instanceof Error ? error.message : "Failed to punch out");
        } finally {
            setLoading(false);
        }
    };

    const formatTime = (dateString?: string) => {
        if (!dateString) return "—";

        return new Date(dateString).toLocaleTimeString("en-IN", {
            hour: "2-digit",
            minute: "2-digit",
            hour12: true,
        });
    };

    const formatWorkingHours = (hours?: number) => {
        if (!hours) return "—";

        const h = Math.floor(hours);
        const m = Math.round((hours - h) * 60);

        return `${h}h ${m}m`;
    };

    const getStatusColor = (status?: string) => {
        switch (status) {
            case "Present":
                return "bg-green-100 text-green-700";
            case "Late":
                return "bg-yellow-100 text-yellow-700";
            case "Half-day":
                return "bg-orange-100 text-orange-700";
            default:
                return "bg-gray-100 text-gray-700";
        }
    };

    if (fetching) {
        return (
            <Card className="p-4">
                <div className="flex h-24 items-center justify-center">
                    <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                </div>
            </Card>
        );
    }

    return (
        <div>
            <Card className="rounded-xl border p-4 transition-none duration-0 ease-none hover:scale-100 hover:opacity-100 active:scale-100">
                <CardContent className="flex flex-col gap-4 p-0">
                    {/* Live Clock */}
                    <div className="flex items-center justify-between">
                        <div>
                            <CardTitle className="bg-card text-sm text-muted-foreground">
                                Today's Attendance
                            </CardTitle>

                            <CardDescription>Live clock</CardDescription>

                            <p className="mt-1 text-2xl font-bold">
                                {currentTime.toLocaleTimeString("en-IN", {
                                    hour: "2-digit",
                                    minute: "2-digit",
                                    second: "2-digit",
                                    hour12: true,
                                })}
                            </p>

                            <p className="bg-card text-xs text-muted-foreground">
                                {currentTime.toLocaleDateString("en-IN", {
                                    weekday: "long",
                                    day: "numeric",
                                    month: "long",
                                    year: "numeric",
                                })}
                            </p>
                        </div>

                        {attendance?.status && (
                            <Badge className={getStatusColor(attendance.status)}>
                                {attendance.status}
                            </Badge>
                        )}
                    </div>

                    {/* Punch In/Out Info */}
                    <div className="grid grid-cols-2 gap-3">
                        <div className="rounded-lg bg-muted p-3">
                            <p className="flex items-center gap-1 text-xs text-muted-foreground">
                                <LogIn className="h-3 w-3" />
                                Punch In
                            </p>

                            <p className="mt-1 font-semibold">
                                {formatTime(attendance?.punchInTime)}
                            </p>
                        </div>

                        <div className="rounded-lg bg-muted p-3">
                            <p className="flex items-center gap-1 text-xs text-muted-foreground">
                                <LogOut className="h-3 w-3" />
                                Punch Out
                            </p>

                            <p className="mt-1 font-semibold">
                                {formatTime(attendance?.punchOutTime)}
                            </p>
                        </div>
                    </div>

                    {/* Working Hours */}
                    {attendance?.workingHours && (
                        <div className="rounded-lg bg-muted p-3">
                            <p className="flex items-center gap-1 text-xs text-muted-foreground">
                                <Clock className="h-3 w-3" />
                                Working Hours
                            </p>

                            <p className="mt-1 font-semibold">
                                {formatWorkingHours(attendance.workingHours)}
                            </p>
                        </div>
                    )}

                    {/* Geo Fence Warning */}
                    {attendance && !attendance.isWithinGeoFence && (
                        <div className="rounded-lg border border-red-200 bg-red-50 p-3">
                            <p className="flex items-center gap-1 text-xs text-red-600">
                                <MapPin className="h-3 w-3" />
                                Attendance marked outside branch location
                            </p>
                        </div>
                    )}

                    {/* Punch In/Out Button */}
                    <div className="flex gap-2">
                        {!attendance?.punchInTime && (
                            <Button
                                className="flex-1 cursor-pointer bg-green-600 hover:bg-green-700"
                                onClick={handlePunchIn}
                                disabled={loading}
                            >
                                {loading ? (
                                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                ) : (
                                    <LogIn className="mr-2 h-4 w-4" />
                                )}
                                Punch In
                            </Button>
                        )}

                        {attendance?.punchInTime && !attendance?.punchOutTime && (
                            <Button
                                className="flex-1 cursor-pointer bg-red-600 hover:bg-red-700"
                                onClick={handlePunchOut}
                                disabled={loading}
                            >
                                {loading ? (
                                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                ) : (
                                    <LogOut className="mr-2 h-4 w-4" />
                                )}
                                Punch Out
                            </Button>
                        )}

                        {attendance?.punchInTime && attendance?.punchOutTime && (
                            <div className="flex-1 py-2 text-center text-sm text-muted-foreground">
                                Attendance complete for today
                            </div>
                        )}
                    </div>
                </CardContent>
            </Card>
        </div>
    );
}

export default PunchCard;
