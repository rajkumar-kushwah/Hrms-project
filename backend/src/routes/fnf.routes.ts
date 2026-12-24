import { Router } from "express";

import { protect } from "../middleware/auth.middleware.js";
import { authorize } from "../middleware/role.middleware.js";
import { errorHandler } from "../middleware/errorHandler.js"; // apna path
import { MODULES } from "../utilis/moduleUtils.js";

import * as c from "../controllers/fnf.controller.js";

const router = Router();
const M = MODULES.FNF_SETTLEMENTS;

router.use(protect);

router.get("/", authorize(M, "canView"), c.listFnf);
router.post("/", authorize(M, "canCreate"), c.createFnf);
router.get("/:id", authorize(M, "canView"), c.getFnf);
router.patch("/:id", authorize(M, "canEdit"), c.updateFnf);
router.delete("/:id", authorize(M, "canDelete"), c.deleteFnf);

router.patch("/:id/refresh", authorize(M, "canEdit"), c.refreshFnf);

router.post("/:id/lines", authorize(M, "canEdit"), c.addLine);
router.patch("/:id/lines/:lineId", authorize(M, "canEdit"), c.updateLine);
router.delete("/:id/lines/:lineId", authorize(M, "canEdit"), c.deleteLine);

router.patch("/:id/submit", authorize(M, "canEdit"), c.submitFnf);
router.patch("/:id/review", authorize(M, "canEdit"), c.reviewFnf);
router.patch("/:id/pay", authorize(M, "canEdit"), c.payFnf);
router.patch("/:id/cancel", authorize(M, "canEdit"), c.cancelFnf);

router.use(errorHandler);

export default router;