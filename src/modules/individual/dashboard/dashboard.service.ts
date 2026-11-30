import { buildDashboardSummary } from "../../../helpers/dashboard.helper";
import type { AuthUser, SellerContext } from "../../../types";

const getSummary = async (ctx: SellerContext, user: AuthUser) =>
  buildDashboardSummary(ctx, user);

export { getSummary };
