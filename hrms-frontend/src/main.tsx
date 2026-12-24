// import { StrictMode } from 'react'
import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App.tsx";
import AuthProvider from "./providers/AuthProvider.tsx";
import { ThemeProvider } from "@/providers/ThemeContext.tsx";
import SocketProvider from "./providers/SocketProvider.tsx";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ErrorBoundary } from "react-error-boundary";

const queryClient = new QueryClient();

createRoot(document.getElementById("root")!).render(
    <QueryClientProvider client={queryClient}>
        <AuthProvider>
            <SocketProvider>
                <ThemeProvider>
                    {/* <StrictMode> */}
                    {/* <StrictMode> */}
                    <ErrorBoundary
                        fallbackRender={({ error }) => (
                            <div className="p-6 text-red-600">
                                Error: {(error as Error).message}
                            </div>
                        )}
                    >
                        <App />
                        {/* </StrictMode> */}
                    </ErrorBoundary>
                </ThemeProvider>
            </SocketProvider>
        </AuthProvider>
        ,
    </QueryClientProvider>,
);
