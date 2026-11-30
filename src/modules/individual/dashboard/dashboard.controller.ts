import { Response } from "express";
import { ApiResponse, asyncHandler } from "../../../utils";
import { requireSellerContext } from "../../../helpers";
import type { AuthRequest } from "../../../types";
import { getSummary as getSummaryService } from "./dashboard.service";

const getSummary = asyncHandler(async (req: AuthRequest, res: Response) => {
  const summary = await getSummaryService(
    requireSellerContext(req),
    req.user!
  );
  res.status(200).json(new ApiResponse(200, summary, "Dashboard summary fetched"));
});

export { getSummary };
