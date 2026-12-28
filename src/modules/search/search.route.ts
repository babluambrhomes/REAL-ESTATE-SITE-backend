import { Router } from "express";
import { searchListings, searchSuggestions } from "./search.controller";
import { validate, apiRateLimit } from "../../middlewares";
import { searchQuerySchema, suggestionsQuerySchema } from "./search.validation";

const router = Router();

router.get("/listings", validate(searchQuerySchema, "query"), searchListings);
router.get(
  "/suggestions",
  apiRateLimit,
  validate(suggestionsQuerySchema, "query"),
  searchSuggestions
);

export default router;
