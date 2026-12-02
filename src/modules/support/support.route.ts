import { Router } from "express";
import {
  createTicket,
  listMyTickets,
  getMyTicket,
  submitFeedback,
} from "./support.controller";
import {
  protect,
  validate,
  parseQuery,
  supportRateLimit,
} from "../../middlewares";
import { requireSupportRequester } from "./support.guard";
import {
  createSupportTicketSchema,
  listSupportTicketsQuerySchema,
  feedbackSupportTicketSchema,
  supportTicketIdParamsSchema,
} from "./support.validation";

const validateId = validate(supportTicketIdParamsSchema, "params");

const router = Router();

router.post(
  "/tickets",
  protect,
  supportRateLimit,
  validate(createSupportTicketSchema),
  requireSupportRequester,
  createTicket
);

const me = Router();
me.use(protect);

me.get("/", parseQuery(listSupportTicketsQuerySchema), listMyTickets);
me.get("/:id", validateId, getMyTicket);
me.patch("/:id/feedback", validateId, validate(feedbackSupportTicketSchema), submitFeedback);

router.use("/tickets/me", me);

export default router;
