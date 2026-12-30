import { Response } from "express";
import { ApiResponse, asyncHandler } from "../../utils";
import { AuthRequest } from "../../types";
import { AutocompleteLocationQueryInput } from "./location.validation";
import * as locationService from "./location.service";

const autocompleteLocations = asyncHandler(async (req: AuthRequest, res: Response) => {
  const query = req.query as unknown as AutocompleteLocationQueryInput;
  const items = await locationService.autocompleteLocations(query);
  res.status(200).json(new ApiResponse(200, { items }));
});

const getLocationSuggestions = asyncHandler(async (_req: AuthRequest, res: Response) => {
  const items = await locationService.getFrequentLocations();
  res.status(200).json(new ApiResponse(200, { items }));
});

export { autocompleteLocations, getLocationSuggestions };
