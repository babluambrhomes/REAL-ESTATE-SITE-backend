import { Router } from "express";
import {
  create,
  list,
  today,
  getOne,
  update,
  complete,
  cancel,
  remove,
} from "./followUp.controller";
import {
  protect,
  checkSeller,
  checkSellerPermission,
  validate,
  parseQuery,
} from "../../middlewares";
import {
  createFollowUpSchema,
  updateFollowUpSchema,
  completeFollowUpSchema,
  cancelFollowUpSchema,
  listFollowUpsQuerySchema,
  followUpIdParamsSchema,
} from "./followUp.validation";

const validateId = validate(followUpIdParamsSchema, "params");

const router = Router();

const canRead = checkSellerPermission("lead:read");
const canUpdate = checkSellerPermission("lead:update");
const canDelete = checkSellerPermission("lead:delete");

router.use(protect);
router.use(checkSeller);

router.post("/", canUpdate, validate(createFollowUpSchema), create);
router.get("/", canRead, parseQuery(listFollowUpsQuerySchema), list);
router.get("/today", canRead, today);
router.get("/:id", canRead, validateId, getOne);
router.patch("/:id", canUpdate, validateId, validate(updateFollowUpSchema), update);
router.patch(
  "/:id/complete",
  canUpdate,
  validateId,
  validate(completeFollowUpSchema),
  complete
);
router.patch(
  "/:id/cancel",
  canUpdate,
  validateId,
  validate(cancelFollowUpSchema),
  cancel
);
router.delete("/:id", canDelete, validateId, remove);

export default router;
