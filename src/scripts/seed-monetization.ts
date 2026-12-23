import "dotenv/config";
import prisma from "../config/prisma";
import { ROOFIN_PLAN_CATALOG } from "../../PLAN_CATALOG";

const asJson = (v: unknown) => v as any;

async function seedPlans() {
  const plans = [...ROOFIN_PLAN_CATALOG.subscriptions.individual, ...ROOFIN_PLAN_CATALOG.subscriptions.organization];
  for (const [i, p] of plans.entries()) {
    await prisma.subscriptionPlan.upsert({
      where: { code: p.code },
      update: {
        name: p.name, target: p.target as any, billingCycle: p.billingCycle as any, price: p.price, currency: "INR",
        limits: asJson(p.limits), features: p.features, isActive: true, sortOrder: i,
      },
      create: {
        code: p.code, name: p.name, target: p.target as any, billingCycle: p.billingCycle as any, price: p.price, currency: "INR",
        limits: asJson(p.limits), features: p.features, isActive: true, sortOrder: i,
      },
    });
  }
}

async function seedAddOns() {
  for (const [i, a] of ROOFIN_PLAN_CATALOG.addOns.entries()) {
    const addon = await prisma.addOn.upsert({
      where: { code: a.code },
      update: { name: a.name, category: a.category as any, applicableTo: (a.applicableTo.length === 1 ? a.applicableTo[0] : "ALL") as any, billingCycle: a.billingCycle as any, isActive: true, sortOrder: i, config: asJson({}) },
      create: { code: a.code, name: a.name, category: a.category as any, applicableTo: (a.applicableTo.length === 1 ? a.applicableTo[0] : "ALL") as any, billingCycle: a.billingCycle as any, isActive: true, sortOrder: i, config: asJson({}) },
      select: { id: true },
    });

    for (const [j, opt] of a.options.entries()) {
      const label = opt.label ?? (opt.quantity ? `${opt.quantity}` : opt.durationDays ? `${opt.durationDays} days` : `Option ${j + 1}`);
      const existing = await prisma.addOnOption.findFirst({ where: { addOnId: addon.id, label, price: opt.price as any, quantity: opt.quantity ?? null, durationDays: opt.durationDays ?? null } });
      const data = { label, price: opt.price, currency: "INR", quantity: opt.quantity ?? null, durationDays: opt.durationDays ?? null, isActive: true, sortOrder: j, config: asJson({}) } as any;
      if (existing) await prisma.addOnOption.update({ where: { id: existing.id }, data });
      else await prisma.addOnOption.create({ data: { ...data, addOnId: addon.id } });
    }
  }
}

async function main() {
  await seedPlans();
  await seedAddOns();
  console.log("Monetization seed complete");
}

main().catch((e) => { console.error(e); process.exit(1); }).finally(async () => { await prisma.$disconnect(); });
