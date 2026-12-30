import { Router } from "express";
import { validate } from "../../middlewares";
import { autocompleteLocationQuerySchema } from "./location.validation";
import { autocompleteLocations, getLocationSuggestions } from "./location.controller";

const router = Router();

router.get("/autocomplete", validate(autocompleteLocationQuerySchema, "query"), autocompleteLocations);
router.get("/suggestions", getLocationSuggestions);

export default router;
