import { Router } from "express";

import { protect } from "../middleware/auth.middleware.js";
import { authorize } from "../middleware/role.middleware.js";
import { MODULES } from "../utilis/moduleUtils.js";

import * as c from "../controllers/gratuity.controller.js";

const router = Router();

router.use(protect);

// ---------- Rules ----------
// Rules are managed under Gratuity Configurations PBAC permission.

router.get("/rules", authorize(MODULES.GRATUITY_CONFIGURATIONS, "canView"), c.listRules);
router.post("/rules", authorize(MODULES.GRATUITY_CONFIGURATIONS, "canCreate"), c.createRule);
router.get("/rules/:id", authorize(MODULES.GRATUITY_CONFIGURATIONS, "canView"), c.getRule);
router.patch("/rules/:id", authorize(MODULES.GRATUITY_CONFIGURATIONS, "canEdit"), c.updateRule);
router.patch("/rules/:id/status", authorize(MODULES.GRATUITY_CONFIGURATIONS, "canEdit"), c.updateRuleStatus);
router.delete("/rules/:id", authorize(MODULES.GRATUITY_CONFIGURATIONS, "canDelete"), c.deleteRule);

// ---------- Settlements ----------
router.post("/settlements/preview", authorize(MODULES.GRATUITY_SETTLEMENTS, "canView"), c.previewSettlement);
router.get("/settlements", authorize(MODULES.GRATUITY_SETTLEMENTS, "canView"), c.listSettlements);
router.post("/settlements", authorize(MODULES.GRATUITY_SETTLEMENTS, "canCreate"), c.createSettlement);
router.get("/settlements/:id", authorize(MODULES.GRATUITY_SETTLEMENTS, "canView"), c.getSettlement);
router.patch("/settlements/:id", authorize(MODULES.GRATUITY_SETTLEMENTS, "canEdit"), c.updateSettlement);
router.delete("/settlements/:id", authorize(MODULES.GRATUITY_SETTLEMENTS, "canDelete"), c.deleteSettlement);

router.patch("/settlements/:id/submit", authorize(MODULES.GRATUITY_SETTLEMENTS, "canEdit"), c.submitSettlement);
router.patch("/settlements/:id/review", authorize(MODULES.GRATUITY_SETTLEMENTS, "canEdit"), c.reviewSettlement);
router.patch("/settlements/:id/pay", authorize(MODULES.GRATUITY_SETTLEMENTS, "canEdit"), c.paySettlement);
router.patch("/settlements/:id/cancel", authorize(MODULES.GRATUITY_SETTLEMENTS, "canEdit"), c.cancelSettlement);



// ---------- Configurations ----------

router.get("/configurations", authorize(MODULES.GRATUITY_CONFIGURATIONS, "canView"), c.listConfigurations,);
router.post("/configurations", authorize(MODULES.GRATUITY_CONFIGURATIONS, "canCreate"), c.createConfiguration,);
router.get("/configurations/:id", authorize(MODULES.GRATUITY_CONFIGURATIONS, "canView"), c.getConfiguration,);
router.patch("/configurations/:id", authorize(MODULES.GRATUITY_CONFIGURATIONS, "canEdit"), c.updateConfiguration,);
router.patch("/configurations/:id/status", authorize(MODULES.GRATUITY_CONFIGURATIONS, "canEdit"), c.updateConfigurationStatus,);



export default router;