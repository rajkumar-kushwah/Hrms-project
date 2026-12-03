import axios from "axios";

type ApiError = Error & {
    status?: number;
};

const baseURL = import.meta.env.DEV
    ? "http://localhost:5000/api"
    : "https://hrms-backend-ms3u.onrender.com/api";

export const api = axios.create({
    baseURL,
    withCredentials: true,
    headers: {
        "Content-Type": "application/json",
    },
});

api.interceptors.request.use((config) => {
    if (typeof FormData !== "undefined" && config.data instanceof FormData) {
        config.headers.delete("Content-Type");
    }

    return config;
});

api.interceptors.response.use(
    (response) => response,
    (error: unknown) => {
        if (!axios.isAxiosError(error)) {
            return Promise.reject(error);
        }

        // Server unreachable / Network error
        if (!error.response) {
            return Promise.reject(
                new Error(
                    "Cannot reach the server. It may be starting up, please try again in a minute.",
                ),
            );
        }

        const status = error.response.status;
        const serverMessage = error.response.data?.message;

        if (typeof serverMessage === "string" && serverMessage.trim()) {
            const customError: ApiError = new Error(serverMessage);
            customError.status = status;

            return Promise.reject(customError);
        }

        return Promise.reject(error);
    },
);
