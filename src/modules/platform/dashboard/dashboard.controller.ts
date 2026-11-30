import { Response } from "express";
import { ApiResponse, asyncHandler } from "../../../utils";
import type { AuthRequest } from "../../../types";
import { getSummary as getSummaryService } from "./dashboard.service";

const getSummary = asyncHandler(async (req: AuthRequest, res: Response) => {
  const summary = await getSummaryService(req.user!);
  res.status(200).json(new ApiResponse(200, summary, "Platform dashboard summary fetched"));
});

export { getSummary };
