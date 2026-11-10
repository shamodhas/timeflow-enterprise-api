import { SaasTenant, type TenantPlan } from "../config/masterDatabase"
import { getCurrentTenantId } from "../config/tenantContext"
import { Branch, Employee } from "../models"

export interface SubscriptionPlanSpec {
  plan: TenantPlan
  label: string
  monthlyPriceUsd: number
  maxEmployees: number
  maxBranches: number
  allowByodDatabase: boolean
  features: string[]
}

export const SUBSCRIPTION_PLANS: Record<TenantPlan, SubscriptionPlanSpec> = {
  FREE_TRIAL: {
    plan: "FREE_TRIAL",
    label: "14-Day Free Trial",
    monthlyPriceUsd: 0,
    maxEmployees: 25,
    maxBranches: 2,
    allowByodDatabase: false,
    features: [
      "Up to 25 Active Employees",
      "Up to 2 Geofenced Branches",
      "Managed Isolated Tenant Database",
      "Mobile GPS Attendance & Leave Ledger"
    ]
  },
  STARTER: {
    plan: "STARTER",
    label: "Starter Cloud",
    monthlyPriceUsd: 49,
    maxEmployees: 75,
    maxBranches: 5,
    allowByodDatabase: false,
    features: [
      "Up to 75 Active Employees",
      "Up to 5 Geofenced Branches",
      "Dedicated Managed PostgreSQL DB",
      "CSV Reports & Holiday Calendar"
    ]
  },
  PRO: {
    plan: "PRO",
    label: "Business Pro",
    monthlyPriceUsd: 149,
    maxEmployees: 300,
    maxBranches: 20,
    allowByodDatabase: true,
    features: [
      "Up to 300 Active Employees",
      "Up to 20 Geofenced Branches",
      "BYOD Custom Database Support",
      "Bulk CSV Import & L1/L2 Priority Cache"
    ]
  },
  ENTERPRISE: {
    plan: "ENTERPRISE",
    label: "Enterprise Unlimited",
    monthlyPriceUsd: 399,
    maxEmployees: 5000,
    maxBranches: 200,
    allowByodDatabase: true,
    features: [
      "Up to 5,000 Active Employees",
      "Up to 200 Geofenced Branches",
      "100% Client-Hosted BYOD PostgreSQL + SSL",
      "Dedicated Warm Connection Pool & SLA"
    ]
  }
}

export const checkEmployeeQuota = async (
  additionalCount = 1
): Promise<{ allowed: boolean; message?: string }> => {
  const tenantId = getCurrentTenantId()
  if (!tenantId || tenantId === "default") return { allowed: true }

  const tenant = await SaasTenant.findByPk(tenantId)
  if (!tenant) return { allowed: true }

  const currentCount = await Employee.count()
  if (currentCount + additionalCount > tenant.maxEmployees) {
    return {
      allowed: false,
      message: `Subscription quota reached (${currentCount}/${tenant.maxEmployees} employees on ${tenant.plan} plan). Please upgrade your subscription plan to add more employees.`
    }
  }

  return { allowed: true }
}

export const checkBranchQuota = async (
  additionalCount = 1
): Promise<{ allowed: boolean; message?: string }> => {
  const tenantId = getCurrentTenantId()
  if (!tenantId || tenantId === "default") return { allowed: true }

  const tenant = await SaasTenant.findByPk(tenantId)
  if (!tenant) return { allowed: true }

  const currentCount = await Branch.count()
  if (currentCount + additionalCount > tenant.maxBranches) {
    return {
      allowed: false,
      message: `Subscription branch quota reached (${currentCount}/${tenant.maxBranches} branches on ${tenant.plan} plan). Please upgrade your subscription plan to add more branches.`
    }
  }

  return { allowed: true }
}
