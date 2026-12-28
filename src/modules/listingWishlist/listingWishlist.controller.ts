import { Response } from "express";
import { ApiResponse, asyncHandler } from "../../utils";
import { AuthRequest } from "../../types";
import { ToggleWishlistParams, WishlistQueryInput } from "./listingWishlist.validation";
import * as listingWishlistService from "./listingWishlist.service";

const toggleWishlist = asyncHandler(async (req: AuthRequest, res: Response) => {
  const result = await listingWishlistService.toggleWishlist(
    req.user!.id,
    (req.params as ToggleWishlistParams).id
  );

  const message = result.saved ? "Listing saved to wishlist" : "Listing removed from wishlist";
  res.status(200).json(new ApiResponse(200, result, message));
});

const getMyWishlist = asyncHandler(async (req: AuthRequest, res: Response) => {
  const result = await listingWishlistService.getMyWishlist(
    req.user!.id,
    req.query as unknown as WishlistQueryInput
  );
  res.status(200).json(new ApiResponse(200, result));
});

export { toggleWishlist, getMyWishlist };
