import { Router } from "express";
import { parseQuery, validate } from "../../middlewares";
import {
  compareListings,
  suggestListingPairs,
} from "./listingCompare.controller";
import {
  compareListingsSchema,
  suggestListingsQuerySchema,
} from "./listingCompare.validation";

const router = Router();

router.get(
  "/compare/suggest",
  parseQuery(suggestListingsQuerySchema),
  suggestListingPairs
);
router.post("/compare", validate(compareListingsSchema), compareListings);

export default router;
