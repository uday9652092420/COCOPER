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

router.get("/", requireModulePermission("sales-order", "read"), listSalesOrdersHandler);
router.get("/:id", requireModulePermission("sales-order", "read"), getSalesOrderHandler);
router.post("/", requireModulePermission("sales-order", "create"), createSalesOrderHandler);
router.put(
  "/:id",
  requireModulePermissionForBody(
    "sales-order",
    (req) => String(req.body?.status ?? "").trim().toUpperCase() === "APPROVED"
      ? "approve"
      : "edit",
  ),
  updateSalesOrderHandler,
);
router.delete("/:id", requireModulePermission("sales-order", "delete"), deleteSalesOrderHandler);

export default router;
