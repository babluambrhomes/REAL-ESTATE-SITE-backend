import prisma from "../../../config/prisma";
import { ApiError } from "../../../utils";
import { getPaginationParams, buildPagination, isUniqueViolation, isRecordNotFound } from "../../../helpers";
import type { Prisma } from "../../../generated/prisma/client";

const optionSelect = { id: true, addOnId: true, label: true, price: true, currency: true, quantity: true, durationDays: true, config: true, isActive: true, sortOrder: true, createdAt: true, updatedAt: true } satisfies Prisma.AddOnOptionSelect;
const makeSelect = (includeInactiveOptions: boolean) => ({
  id: true, code: true, name: true, description: true, category: true, applicableTo: true, billingCycle: true, config: true, isActive: true, sortOrder: true, createdAt: true, updatedAt: true,
  options: { ...(includeInactiveOptions ? {} : { where: { isActive: true } }), orderBy: [{ sortOrder: "asc" as const }, { createdAt: "asc" as const }], select: optionSelect },
});

export const listAddOns = async (query: any, opts?: { includeInactive?: boolean }) => {
  const { skip, take, page, limit } = getPaginationParams(query);
  const where: Prisma.AddOnWhereInput = {};
  if (query.category) where.category = query.category;
  if (query.applicableTo) where.applicableTo = query.applicableTo;
  if (query.q) where.OR = [{ name: { contains: query.q, mode: "insensitive" } }, { code: { contains: query.q, mode: "insensitive" } }];
  if (opts?.includeInactive) { if (query.isActive !== undefined) where.isActive = query.isActive === "true"; }
  else where.isActive = true;
  const [data, total] = await Promise.all([
    prisma.addOn.findMany({ where, skip, take, orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }], select: makeSelect(!!opts?.includeInactive) as any }),
    prisma.addOn.count({ where }),
  ]);
  return { data, ...buildPagination(total, page, limit) };
};

export const getAddOn = async (id: string, opts?: { includeInactive?: boolean }) => {
  const row = await prisma.addOn.findUnique({ where: { id }, select: makeSelect(!!opts?.includeInactive) as any });
  if (!row || (!opts?.includeInactive && !(row as any).isActive)) throw new ApiError(404, "Add-on not found");
  return row;
};

export const createAddOn = async (data: any) => {
  try {
    return await prisma.addOn.create({
      data: {
        ...data,
        code: data.code.trim().toUpperCase(),
        config: (data.config ?? {}) as Prisma.InputJsonValue,
      },
      select: makeSelect(true) as any,
    });
  } catch (err) { if (isUniqueViolation(err)) throw new ApiError(409, "Add-on code already exists"); throw err; }
};

export const updateAddOn = async (id: string, data: any) => {
  try {
    return await prisma.addOn.update({
      where: { id },
      data: {
        ...data,
        ...(data.code !== undefined ? { code: data.code.trim().toUpperCase() } : {}),
        ...(data.config !== undefined ? { config: data.config as Prisma.InputJsonValue } : {}),
      },
      select: makeSelect(true) as any,
    });
  } catch (err) { if (isRecordNotFound(err)) throw new ApiError(404, "Add-on not found"); if (isUniqueViolation(err)) throw new ApiError(409, "Add-on code already exists"); throw err; }
};

export const deleteAddOn = async (id: string) => {
  try {
    const used = await prisma.addOnSubscribed.count({ where: { addOnOption: { addOnId: id } } });
    if (used > 0) { await prisma.addOn.update({ where: { id }, data: { isActive: false } }); return { message: "Add-on has purchases; marked inactive" }; }
    await prisma.addOn.delete({ where: { id } }); return { message: "Add-on deleted" };
  } catch (err) { if (isRecordNotFound(err)) throw new ApiError(404, "Add-on not found"); throw err; }
};

export const createOption = async (addOnId: string, data: any) => {
  const addOn = await prisma.addOn.findUnique({ where: { id: addOnId }, select: { id: true } });
  if (!addOn) throw new ApiError(404, "Add-on not found");
  return prisma.addOnOption.create({
    data: { ...data, addOnId, currency: (data.currency || "INR").toUpperCase(), config: (data.config ?? {}) as Prisma.InputJsonValue },
    select: optionSelect,
  });
};

export const updateOption = async (addOnId: string, optionId: string, data: any) => {
  const existing = await prisma.addOnOption.findFirst({ where: { id: optionId, addOnId }, select: { id: true } });
  if (!existing) throw new ApiError(404, "Add-on option not found");
  return prisma.addOnOption.update({
    where: { id: optionId },
    data: {
      ...data,
      ...(data.currency !== undefined ? { currency: data.currency.toUpperCase() } : {}),
      ...(data.config !== undefined ? { config: data.config as Prisma.InputJsonValue } : {}),
    },
    select: optionSelect,
  });
};

export const deleteOption = async (addOnId: string, optionId: string) => {
  const existing = await prisma.addOnOption.findFirst({ where: { id: optionId, addOnId }, select: { id: true } });
  if (!existing) throw new ApiError(404, "Add-on option not found");
  const used = await prisma.addOnSubscribed.count({ where: { addOnOptionId: optionId } });
  if (used > 0) { await prisma.addOnOption.update({ where: { id: optionId }, data: { isActive: false } }); return { message: "Option has purchases; marked inactive" }; }
  await prisma.addOnOption.delete({ where: { id: optionId } }); return { message: "Add-on option deleted" };
};
