import { createContext, useContext } from "react";

export type ThemeContextType = {
    dark: boolean;
    setDark: React.Dispatch<React.SetStateAction<boolean>>;
    toggleTheme: (e: React.MouseEvent<HTMLElement>) => void;
};

export const ThemeContext = createContext<ThemeContextType | null>(null);

export const useTheme = () => {
    const context = useContext(ThemeContext);

    if (!context) {
        throw new Error("useTheme must be used within a ThemeProvider.");
    }

    return context;
};
