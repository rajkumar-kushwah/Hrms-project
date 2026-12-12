
import { Router } from "express";

import {
    getLeaveReport,
    exportLeaveReport,
} from "../controllers/leaveReport.controller.js";

import { protect } from "../middleware/auth.middleware.js";

const router = Router();

router.get("/export", protect, exportLeaveReport);
router.get("/", protect, getLeaveReport);

export default router;
