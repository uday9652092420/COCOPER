import express from "express";
import { requireModulePermission } from "../../middleware/modulePermission.js";
import {
  createConversionHandler,
  createUomHandler,
  deleteConversionHandler,
  deleteUomHandler,
  getConversionHandler,
  getUomHandler,
  listActiveUomsHandler,
  listConversionsHandler,
  listUomsHandler,
  updateConversionHandler,
  updateUomHandler,
} from "./uom.controller.js";

const router = express.Router();

router.get("/conversions", requireModulePermission("uom", "read"), listConversionsHandler);
router.get("/conversions/:id", requireModulePermission("uom", "read"), getConversionHandler);
router.post("/conversions", requireModulePermission("uom", "create"), createConversionHandler);
router.put("/conversions/:id", requireModulePermission("uom", "edit"), updateConversionHandler);
router.delete("/conversions/:id", requireModulePermission("uom", "delete"), deleteConversionHandler);

router.get("/active", requireModulePermission("uom", "read"), listActiveUomsHandler);
router.get("/", requireModulePermission("uom", "read"), listUomsHandler);
router.get("/:id", requireModulePermission("uom", "read"), getUomHandler);
router.post("/", requireModulePermission("uom", "create"), createUomHandler);
router.put("/:id", requireModulePermission("uom", "edit"), updateUomHandler);
router.delete("/:id", requireModulePermission("uom", "delete"), deleteUomHandler);

export default router;
