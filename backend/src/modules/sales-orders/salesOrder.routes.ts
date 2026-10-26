/**
 * @file salesOrder.routes.ts
 * @description API routes for Sales Order module.
 */

import express from "express";
import { requireModulePermission, requireModulePermissionForBody } from "../../middleware/modulePermission.js";
import {
  listSalesOrdersHandler,
  getSalesOrderHandler,
  createSalesOrderHandler,
  updateSalesOrderHandler,
  deleteSalesOrderHandler,
} from "./salesOrder.controller.js";

const router = express.Router();

router.get("/", requireModulePermission("sales", "read"), listSalesOrdersHandler);
router.get("/:id", requireModulePermission("sales", "read"), getSalesOrderHandler);
router.post("/", requireModulePermission("sales", "create"), createSalesOrderHandler);
router.put(
  "/:id",
  requireModulePermissionForBody(
    "sales",
    (req) => String(req.body?.status ?? "").trim().toUpperCase() === "APPROVED"
      ? "approve"
      : "edit",
  ),
  updateSalesOrderHandler,
);
router.delete("/:id", requireModulePermission("sales", "delete"), deleteSalesOrderHandler);

export default router;
