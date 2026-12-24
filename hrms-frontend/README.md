
# DynamicHRMS

A Dynamic Human Resource Management System built to manage employee information, attendance, leave, payroll, gratuity, benefits, and Full & Final Settlement.

##  Technology Stack

### Frontend

| Technology | Purpose |
|---|---|
| React 19 | UI development |
| TypeScript | Type safety |
| Vite | Development server and build |
| Tailwind CSS v4 | Styling |
| shadcn/ui | Reusable UI components |
| Radix UI | Accessible UI primitives |
| React Router | Routing and navigation |
| Zustand | Global state management |
| TanStack React Query | API data fetching and caching |
| TanStack Table | Data tables, filtering and pagination |
| React Hook Form | Form management |
| Zod | Form and data validation |
| Axios | API communication |
| Sonner | Toast notifications |
| Lucide React | Icons |
| Day.js | Date handling |

### Backend

| Technology | Purpose |
|---|---|
| Node.js | JavaScript runtime |
| Express.js | REST API development |
| TypeScript | Type safety |
| Prisma ORM | Database management |
| PostgreSQL | Relational database |
| Zod | API request validation |
| express-session | Session authentication |
| connect-pg-simple | PostgreSQL session storage |
| Socket.IO | Real-time communication |

##  Main Modules

- Employee Management
- Attendance Management
- Leave Management
- Payroll Management
- Gratuity Configuration & Settlement
- Employee Benefits & Medical Claims
- Employee Upgrade
- Full & Final Settlement (FNF)
- Role and Permission Management (PBAC)

##  Authorization

DynamicHRMS uses Permission-Based Access Control (PBAC).

- Database-driven permissions
- Module-level access control
- Company-level data isolation
- Data scopes: OWN, COMPANY, ALL

##  Project Structure

```text
DynamicHRMS/
├── backend/
│   ├── prisma/
│   └── src/
│       ├── config/
│       ├── controllers/
│       ├── middleware/
│       ├── routes/
│       ├── services/
│       ├── validations/
│       └── index.ts
│
└── hrms-frontend/
    └── src/
        ├── api/
        ├── components/
        ├── hooks/
        ├── layouts/
        ├── pages/
        ├── services/
        ├── store/
        ├── types/
        └── validations/
```

##  Installation & Setup

### 1. Clone Repository

```bash
git clone <repository-url>
cd DynamicHRMS
```

### 2. Backend Setup

```bash
cd backend
npm install
npx prisma generate
npm run dev
```

Configure the backend `.env` file with the required database and session settings.

### 3. Frontend Setup

```bash
cd hrms-frontend
npm install
npm run dev
```

Configure the frontend environment variables for API communication.

##  Development Tools

- Visual Studio Code
- Git & GitHub
- Postman / Thunder Client
- Prisma Studio
- ESLint
- Prettier

##  Deployment

- Frontend: Vercel
- Backend: Render
- Database: PostgreSQL



# React + TypeScript + Vite

This template provides a minimal setup to get React working in Vite with HMR and some ESLint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the ESLint configuration

If you are developing a production application, we recommend updating the configuration to enable type-aware lint rules:

```js
export default defineConfig([
    globalIgnores(["dist"]),
    {
        files: ["**/*.{ts,tsx}"],
        extends: [
            // Other configs...

            // Remove tseslint.configs.recommended and replace with this
            tseslint.configs.recommendedTypeChecked,
            // Alternatively, use this for stricter rules
            tseslint.configs.strictTypeChecked,
            // Optionally, add this for stylistic rules
            tseslint.configs.stylisticTypeChecked,

            // Other configs...
        ],
        languageOptions: {
            parserOptions: {
                project: ["./tsconfig.node.json", "./tsconfig.app.json"],
                tsconfigRootDir: import.meta.dirname,
            },
            // other options...
        },
    },
]);
```

You can also install [eslint-plugin-react-x](https://github.com/Rel1cx/eslint-react/tree/main/packages/plugins/eslint-plugin-react-x) and [eslint-plugin-react-dom](https://github.com/Rel1cx/eslint-react/tree/main/packages/plugins/eslint-plugin-react-dom) for React-specific lint rules:

```js
// eslint.config.js
import reactX from "eslint-plugin-react-x";
import reactDom from "eslint-plugin-react-dom";

export default defineConfig([
    globalIgnores(["dist"]),
    {
        files: ["**/*.{ts,tsx}"],
        extends: [
            // Other configs...
            // Enable lint rules for React
            reactX.configs["recommended-typescript"],
            // Enable lint rules for React DOM
            reactDom.configs.recommended,
        ],
        languageOptions: {
            parserOptions: {
                project: ["./tsconfig.node.json", "./tsconfig.app.json"],
                tsconfigRootDir: import.meta.dirname,
            },
            // other options...
        },
    },
]);
```
