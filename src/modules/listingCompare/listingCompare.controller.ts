import { Request, Response } from "express";
import { ApiResponse, asyncHandler } from "../../utils";
import * as listingCompareService from "./listingCompare.service";
import type {
  CompareListingsInput,
  SuggestListingsQueryInput,
} from "./listingCompare.validation";

export const compareListings = asyncHandler(
  async (req: Request, res: Response) => {
    const result = await listingCompareService.compareListings(
      req.body as CompareListingsInput
    );

    res
      .status(200)
      .json(new ApiResponse(200, { data: result }, "Listings fetched"));
  }
);

export const suggestListingPairs = asyncHandler(
  async (req: Request, res: Response) => {
    const query = (req as unknown as { validatedQuery: SuggestListingsQueryInput })
      .validatedQuery;

    const result = await listingCompareService.suggestListingPairs(query);

    res
      .status(200)
      .json(new ApiResponse(200, { data: result }, "Listing suggestions fetched"));
  }
);
