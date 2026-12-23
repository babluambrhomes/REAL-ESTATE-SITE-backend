import prisma from "../../../config/prisma";
import { ApiError } from "../../../utils";
import { getPaginationParams, buildPagination, isUniqueViolation, isRecordNotFound } from "../../../helpers";
import type { Prisma } from "../../../generated/prisma/client";
import type { CreateSubscriptionPlanInput, UpdateSubscriptionPlanInput, ListSubscriptionPlansQueryInput } from "./subscriptionPlan.validation";

const planSelect = {
  id: true, code: true, name: true, description: true, target: true, billingCycle: true,
  price: true, currency: true, limits: true, features: true, isActive: true, sortOrder: true,
  createdAt: true, updatedAt: true,
} satisfies Prisma.SubscriptionPlanSelect;

const normalizeCurrency = (value?: string) => value?.trim().toUpperCase();

export const listPlans = async (query: ListSubscriptionPlansQueryInput, opts?: { includeInactive?: boolean }) => {
  const { skip, take, page, limit } = getPaginationParams(query);
  const where: Prisma.SubscriptionPlanWhereInput = {};
  if (query.target) where.target = query.target;
  if (query.billingCycle) where.billingCycle = query.billingCycle;
  if (query.q) where.OR = [{ name: { contains: query.q, mode: "insensitive" } }, { code: { contains: query.q, mode: "insensitive" } }];
  if (opts?.includeInactive) {
    if (query.isActive !== undefined) where.isActive = query.isActive === "true";
  } else {
    where.isActive = true;
  }
  const [data, total] = await Promise.all([
    prisma.subscriptionPlan.findMany({ where, skip, take, orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }], select: planSelect }),
    prisma.subscriptionPlan.count({ where }),
  ]);
  return { data, ...buildPagination(total, page, limit) };
};

export const getPlan = async (id: string, opts?: { includeInactive?: boolean }) => {
  const plan = await prisma.subscriptionPlan.findUnique({ where: { id }, select: planSelect });
  if (!plan || (!opts?.includeInactive && !plan.isActive)) throw new ApiError(404, "Subscription plan not found");
  return plan;
};

export const createPlan = async (data: CreateSubscriptionPlanInput) => {
  try {
    return await prisma.subscriptionPlan.create({
      data: {
        ...data,
        code: data.code.trim().toUpperCase(),
        currency: normalizeCurrency(data.currency) ?? "INR",
        limits: (data.limits ?? {}) as Prisma.InputJsonValue,
        features: data.features ?? [],
      },
      select: planSelect,
    });
  } catch (err) {
    if (isUniqueViolation(err)) throw new ApiError(409, "Subscription plan code already exists");
    throw err;
  }
};

export const updatePlan = async (id: string, data: UpdateSubscriptionPlanInput) => {
  try {
    return await prisma.subscriptionPlan.update({
      where: { id },
      data: {
        ...(data.code !== undefined ? { code: data.code.trim().toUpperCase() } : {}),
        ...(data.currency !== undefined ? { currency: normalizeCurrency(data.currency) } : {}),
        ...(data.name !== undefined ? { name: data.name } : {}),
        ...(data.description !== undefined ? { description: data.description } : {}),
        ...(data.target !== undefined ? { target: data.target } : {}),
        ...(data.billingCycle !== undefined ? { billingCycle: data.billingCycle } : {}),
        ...(data.price !== undefined ? { price: data.price } : {}),
        ...(data.limits !== undefined ? { limits: data.limits as Prisma.InputJsonValue } : {}),
        ...(data.features !== undefined ? { features: data.features } : {}),
        ...(data.isActive !== undefined ? { isActive: data.isActive } : {}),
        ...(data.sortOrder !== undefined ? { sortOrder: data.sortOrder } : {}),
      },
      select: planSelect,
    });
  } catch (err) {
    if (isRecordNotFound(err)) throw new ApiError(404, "Subscription plan not found");
    if (isUniqueViolation(err)) throw new ApiError(409, "Subscription plan code already exists");
    throw err;
  }
};

export const deletePlan = async (id: string) => {
  try {
    const used = await prisma.subscriptionPlanSubscribed.count({ where: { planId: id } });
    if (used > 0) {
      await prisma.subscriptionPlan.update({ where: { id }, data: { isActive: false } });
      return { message: "Plan has subscriptions; marked inactive" };
    }
    await prisma.subscriptionPlan.delete({ where: { id } });
    return { message: "Subscription plan deleted" };
  } catch (err) {
    if (isRecordNotFound(err)) throw new ApiError(404, "Subscription plan not found");
    throw err;
  }
};
