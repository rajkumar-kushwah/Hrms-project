import type { NextFunction, Request, Response } from "express";
import createHttpError from "http-errors";
import { Prisma } from "@prisma/client";
import { ZodError } from "zod";

export const errorHandler = (err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof ZodError) {
        return res.status(400).json({
            success: false,
            message: "Validation failed",
            errors: err.issues.map((issue) => ({ field: issue.path.join("."), message: issue.message })),
        });
    }

    if (createHttpError.isHttpError(err)) {
        return res.status(err.status).json({ success: false, message: err.message });
    }

    if (err instanceof Prisma.PrismaClientKnownRequestError) {
        if (err.code === "P2002") {
            return res.status(409).json({ success: false, message: "This record already exists" });
        }
        if (err.code === "P2025") {
            return res.status(404).json({ success: false, message: "Record not found" });
        }
    }

    console.error(err);
    res.status(500).json({ success: false, message: "Something went wrong" });
};

// app.use(errorHandler);  ← saare routes ke baad