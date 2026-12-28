import fs from "fs/promises";
import path from "path";
import prisma from "../../../config/prisma";
import { ApiError } from "../../../utils";
import { resolvePrivatePath } from "../../../config/storage";
import {
  NOT_DELETED,
  resolvePublicStoredUrl,
  isHttpUrl,
} from "../../../helpers";

type BrochureResult =
  | { url: string }
  | { absPath: string; filename: string };

const getBrochure = async (
  listingId: string
): Promise<BrochureResult> => {
  const listing = await prisma.listing.findFirst({
    where: {
      id: listingId,
      ...NOT_DELETED,
    },
    select: { id: true, brochure: true },
  });

  if (!listing) {
    throw new ApiError(404, "Listing not found");
  }

  if (!listing.brochure) {
    throw new ApiError(404, "Brochure not available for this listing");
  }

  const publicUrl = resolvePublicStoredUrl(listing.brochure);
  if (publicUrl) return { url: publicUrl };

  if (isHttpUrl(listing.brochure)) {
    throw new ApiError(410, "Legacy brochure link is no longer available");
  }

  const absPath = resolvePrivatePath(listing.brochure);

  try {
    await fs.access(absPath);
  } catch {
    throw new ApiError(404, "Brochure file not found on server");
  }

  return { absPath, filename: path.basename(absPath) };
};

export { getBrochure };
