import { Router } from "express";
import {
  createTicketAsSupport,
  listPlatformTickets,
  getPlatformStats,
  getTicketById,
  updateStatus,
  assignTicket,
  replyTicket,
} from "./support.controller";
import { protect, requirePermission, validate, parseQuery } from "../../middlewares";
import { PermissionScope } from "../../generated/prisma/enums";
import {
  createTicketAsSupportSchema,
  listSupportTicketsQuerySchema,
  updateSupportTicketStatusSchema,
  assignSupportTicketSchema,
  replySupportTicketSchema,
  supportTicketIdParamsSchema,
} from "./support.validation";

const validateId = validate(supportTicketIdParamsSchema, "params");

const router = Router();

const canRead = requirePermission(PermissionScope.PLATFORM, "supportTicket:read");
const canManage = requirePermission(PermissionScope.PLATFORM, "supportTicket:manage");

router.post("/tickets", protect, canManage, validate(createTicketAsSupportSchema), createTicketAsSupport);

router.get("/tickets", protect, canRead, parseQuery(listSupportTicketsQuerySchema), listPlatformTickets);

router.get("/tickets/stats", protect, canRead, getPlatformStats);

router.get("/tickets/:id", protect, canRead, validateId, getTicketById);

router.patch(
  "/tickets/:id/status",
  protect,
  canManage,
  validateId,
  validate(updateSupportTicketStatusSchema),
  updateStatus
);

router.patch(
  "/tickets/:id/assign",
  protect,
  canManage,
  validateId,
  validate(assignSupportTicketSchema),
  assignTicket
);

router.patch(
  "/tickets/:id/reply",
  protect,
  canManage,
  validateId,
  validate(replySupportTicketSchema),
  replyTicket
);

export default router;
