// ============================================================
// TYPES
// ============================================================

export type BillingCycle = "MONTHLY" | "YEARLY" | "ONE_TIME";
export type TargetAudience = "INDIVIDUAL" | "ORGANIZATION" | "ALL";
export type AddOnCategory = "LISTING" | "LEADS" | "TEAM" | "BOOST";

export interface SubscriptionPlanLimits {
    propertyListings: number;
    activeListings: number;
    leadsPerProperty: number;
    teamMembers: number;
}

export interface SubscriptionPlan {
    code: string;
    name: string;
    target: "INDIVIDUAL" | "ORGANIZATION";
    price: number;
    billingCycle: "MONTHLY" | "YEARLY";
    limits: SubscriptionPlanLimits;
    features: string[];
}

export interface AddOnOption {
    label?: string;
    quantity?: number;       // For listings, leads, team members
    durationDays?: number;   // For visibility boosts
    price: number;
}

export interface AddOnPlan {
    code: string;
    name: string;
    category: AddOnCategory;
    applicableTo: TargetAudience[];
    billingCycle: BillingCycle;
    options: AddOnOption[];
}

// ============================================================
// HELPER FUNCTION
// ============================================================

interface RawPlanInput {
    code: string;
    name: string;
    target: "INDIVIDUAL" | "ORGANIZATION";
    monthlyPrice: number;
    yearlyPrice: number;
    limits: SubscriptionPlanLimits;
    features: string[];
}

const createSubscriptionPlans = (plans: RawPlanInput[]): SubscriptionPlan[] =>
    plans.flatMap(({ monthlyPrice, yearlyPrice, ...details }) => {
        const monthly: SubscriptionPlan = {
            ...details,
            price: monthlyPrice,
            billingCycle: "MONTHLY",
        };

        if (monthlyPrice === 0) return [monthly];

        const yearly: SubscriptionPlan = {
            ...details,
            code: `${details.code}_YEARLY`,
            price: yearlyPrice,
            billingCycle: "YEARLY",
        };

        return [monthly, yearly];
    });

// ============================================================
// 1. SUBSCRIPTION PLANS
// ============================================================

export const SUBSCRIPTION_PLANS = {
    individual: createSubscriptionPlans([
        {
            code: "IND_FREE",
            name: "Free",
            target: "INDIVIDUAL",
            monthlyPrice: 0,
            yearlyPrice: 0,
            limits: { propertyListings: 2, activeListings: 2, leadsPerProperty: 5, teamMembers: 1 },
            features: [],
        },
        {
            code: "IND_BASIC",
            name: "Basic",
            target: "INDIVIDUAL",
            monthlyPrice: 499,
            yearlyPrice: 4990,
            limits: { propertyListings: 10, activeListings: 10, leadsPerProperty: 15, teamMembers: 1 },
            features: ["dedicated_support"],
        },
        {
            code: "IND_PRO",
            name: "Professional",
            target: "INDIVIDUAL",
            monthlyPrice: 999,
            yearlyPrice: 9990,
            limits: { propertyListings: 30, activeListings: 30, leadsPerProperty: 30, teamMembers: 1 },
            features: ["virtual_tour", "dedicated_support"],
        },
        {
            code: "IND_PREMIUM",
            name: "Premium",
            target: "INDIVIDUAL",
            monthlyPrice: 1999,
            yearlyPrice: 19990,
            limits: { propertyListings: 100, activeListings: 100, leadsPerProperty: 50, teamMembers: 1 },
            features: ["virtual_tour", "dedicated_support"],
        },
    ]),

    organization: createSubscriptionPlans([
        {
            code: "ORG_FREE",
            name: "Free",
            target: "ORGANIZATION",
            monthlyPrice: 0,
            yearlyPrice: 0,
            limits: { propertyListings: 5, activeListings: 5, leadsPerProperty: 10, teamMembers: 2 },
            features: ["team_management", "role_management"],
        },
        {
            code: "ORG_STARTER",
            name: "Starter",
            target: "ORGANIZATION",
            monthlyPrice: 1499,
            yearlyPrice: 14990,
            limits: { propertyListings: 30, activeListings: 30, leadsPerProperty: 25, teamMembers: 5 },
            features: ["team_management", "role_management", "dedicated_support"],
        },
        {
            code: "ORG_GROWTH",
            name: "Growth",
            target: "ORGANIZATION",
            monthlyPrice: 2999,
            yearlyPrice: 29990,
            limits: { propertyListings: 100, activeListings: 100, leadsPerProperty: 50, teamMembers: 15 },
            features: ["team_management", "role_management", "virtual_tour", "dedicated_support"],
        },
        {
            code: "ORG_ENTERPRISE",
            name: "Enterprise",
            target: "ORGANIZATION",
            monthlyPrice: 5999,
            yearlyPrice: 59990,
            limits: { propertyListings: 500, activeListings: 500, leadsPerProperty: 100, teamMembers: 50 },
            features: ["team_management", "role_management", "virtual_tour", "dedicated_support"],
        },
    ]),
};

// ============================================================
// 2. ADD-ON PLANS (Includes Quotas & Visibility Boosts)
// ============================================================

export const ADD_ON_PLANS: AddOnPlan[] = [
    // --- Quota Add-ons ---
    {
        code: "EXTRA_PROPERTY",
        name: "Extra Property Listings",
        category: "LISTING",
        applicableTo: ["INDIVIDUAL", "ORGANIZATION"],
        billingCycle: "ONE_TIME",
        options: [
            { quantity: 10, price: 399 },
            { quantity: 25, price: 799 },
            { quantity: 50, price: 1499 },
        ],
    },
    {
        code: "EXTRA_LEADS",
        name: "Extra Leads Per Property",
        category: "LEADS",
        applicableTo: ["INDIVIDUAL", "ORGANIZATION"],
        billingCycle: "ONE_TIME",
        options: [
            { quantity: 10, price: 299 },
            { quantity: 25, price: 599 },
            { quantity: 50, price: 999 },
            { quantity: 100, price: 1799 },
        ],
    },
    {
        code: "EXTRA_TEAM_MEMBERS",
        name: "Extra Team Members",
        category: "TEAM",
        applicableTo: ["ORGANIZATION"],
        billingCycle: "YEARLY",
        options: [
            { quantity: 1, price: 1990 },
            { quantity: 5, price: 7990 },
            { quantity: 10, price: 14990 },
        ],
    },

    // --- Visibility Boost Add-ons ---
    {
        code: "PROPERTY_BOOST",
        name: "Property Visibility Boost",
        category: "BOOST",
        applicableTo: ["INDIVIDUAL", "ORGANIZATION"],
        billingCycle: "ONE_TIME",
        options: [
            { durationDays: 7, price: 99 },
            { durationDays: 15, price: 199 },
            { durationDays: 30, price: 399 },
            { durationDays: 60, price: 719 },
        ],
    },
    {
        code: "SELLER_BOOST",
        name: "Seller Profile Boost",
        category: "BOOST",
        applicableTo: ["INDIVIDUAL"],
        billingCycle: "ONE_TIME",
        options: [
            { durationDays: 7, price: 199 },
            { durationDays: 15, price: 349 },
            { durationDays: 30, price: 599 },
            { durationDays: 60, price: 1079 },
        ],
    },
    {
        code: "ORG_BOOST",
        name: "Organization Profile Boost",
        category: "BOOST",
        applicableTo: ["ORGANIZATION"],
        billingCycle: "ONE_TIME",
        options: [
            { durationDays: 7, price: 499 },
            { durationDays: 15, price: 899 },
            { durationDays: 30, price: 1499 },
            { durationDays: 60, price: 2699 },
        ],
    },
];

// ============================================================
// FINAL SIMPLIFIED CATALOG
// ============================================================

export const ROOFIN_PLAN_CATALOG = {
    subscriptions: SUBSCRIPTION_PLANS,
    addOns: ADD_ON_PLANS,
};