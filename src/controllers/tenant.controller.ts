import { Request, Response } from "express"
import { SaasPlatformAdmin, SaasTenant } from "../config/masterDatabase"
import { tenantPoolManager } from "../config/tenantPoolManager"
import { getCurrentTenantId, runWithTenantContext } from "../config/tenantContext"
import {
  onboardNewTenant,
  provisionTenantDatabaseSchema,
  testDatabaseConnection
} from "../services/tenantProvisioner.service"
import { SUBSCRIPTION_PLANS } from "../services/subscription.service"
import { cacheService } from "../services/cache.service"
import {
  decryptConnectionUrl,
  encryptConnectionUrl,
  maskConnectionUrl
} from "../utils/crypto.utils"
import { generateRefreshToken, generateToken } from "../utils/jwt"
import { AuthRequest } from "../middlewares/authenticate"
import { lookupTenantByEmail } from "../middlewares/tenant.middleware"
import { Branch, Employee } from "../models"
import { AccountStatus, UserRole } from "../types/database.enums"
import { hashPassword } from "../utils/password"

export const resolveWorkspacePublic = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const slug = typeof req.query.slug === "string" ? req.query.slug.trim().toLowerCase() : ""
    const email = typeof req.query.email === "string" ? req.query.email.trim().toLowerCase() : ""

    let tenant: SaasTenant | null = null

    if (slug) {
      tenant = await SaasTenant.findOne({ where: { slug } })
    } else if (email) {
      const tenantId = await lookupTenantByEmail(email)
      if (tenantId) {
        tenant = await SaasTenant.findByPk(tenantId)
      }
    }

    if (!tenant) {
      res.status(404).json({ message: "Workspace not found." })
      return
    }

    res.status(200).json({
      id: tenant.id,
      name: tenant.name,
      slug: tenant.slug,
      domain: tenant.domain,
      logoUrl: tenant.logoUrl,
      primaryColor: tenant.primaryColor,
      plan: tenant.plan,
      status: tenant.status,
      dbStrategy: tenant.dbStrategy,
      timezone: tenant.timezone
    })
  } catch (error: any) {
    res.status(500).json({ message: error.message })
  }
}

export const testCustomDatabase = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const { databaseUrl, sslRequired } = req.body ?? {}
    if (!databaseUrl || typeof databaseUrl !== "string") {
      res.status(400).json({ message: "A PostgreSQL connection URL is required." })
      return
    }

    if (
      !databaseUrl.startsWith("postgres://") &&
      !databaseUrl.startsWith("postgresql://")
    ) {
      res.status(400).json({
        message: "Connection URL must start with postgresql:// or postgres://"
      })
      return
    }

    const result = await testDatabaseConnection(
      databaseUrl.trim(),
      sslRequired !== false
    )
    res.status(result.connected ? 200 : 400).json(result)
  } catch (error: any) {
    res.status(500).json({ message: error.message })
  }
}

export const onboardTenantController = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const {
      name,
      slug,
      domain,
      logoUrl,
      primaryColor,
      plan,
      dbStrategy,
      customDatabaseUrl,
      dbSslRequired,
      maxEmployees,
      maxBranches,
      timezone,
      adminFullName,
      adminEmail,
      adminPassword,
      adminEmployeeCode
    } = req.body ?? {}

    if (!name || !slug || !adminFullName || !adminEmail || !adminPassword) {
      res.status(400).json({
        message:
          "Organization name, workspace slug, admin name, admin email, and password are required."
      })
      return
    }

    const result = await onboardNewTenant({
      name,
      slug,
      domain,
      logoUrl,
      primaryColor,
      plan,
      dbStrategy,
      customDatabaseUrl,
      dbSslRequired,
      maxEmployees,
      maxBranches,
      timezone,
      adminFullName,
      adminEmail,
      adminPassword,
      adminEmployeeCode
    })

    const token = generateToken({
      id: result.admin.id,
      role: result.admin.role as UserRole,
      tenantId: result.tenant.id,
      tenantSlug: result.tenant.slug
    })

    const refreshToken = generateRefreshToken({
      id: result.admin.id,
      role: result.admin.role as UserRole,
      tenantId: result.tenant.id,
      tenantSlug: result.tenant.slug
    })

    res.status(201).json({
      message: "Organization workspace and isolated database provisioned successfully.",
      ...result,
      token,
      refreshToken,
      user: {
        ...result.admin,
        status: "ACTIVE",
        tenantId: result.tenant.id,
        tenantSlug: result.tenant.slug,
        tenantName: result.tenant.name
      }
    })
  } catch (error: any) {
    res.status(400).json({ message: error.message, error: error.message })
  }
}

export const getCurrentTenantDetails = async (
  req: AuthRequest,
  res: Response
): Promise<void> => {
  try {
    const isGlobalControlPlaneOnly =
      req.user?.role === UserRole.SUPER_ADMIN &&
      !req.user?.tenantId &&
      !req.header("x-workspace-slug")

    if (isGlobalControlPlaneOnly) {
      const totalTenants = await SaasTenant.count()
      res.status(200).json({
        isGlobalControlPlane: true,
        tenant: null,
        usage: {
          tenants: totalTenants,
          employees: 0,
          branches: 0
        },
        subscriptionPlans: Object.values(SUBSCRIPTION_PLANS),
        performance: {
          cache: cacheService.getStats(),
          connectionPools: tenantPoolManager.getTelemetry()
        }
      })
      return
    }

    const tenantId = req.user?.tenantId || req.tenant?.id || getCurrentTenantId()
    const tenant =
      (await SaasTenant.findByPk(tenantId)) ||
      (await SaasTenant.findOne({ where: { slug: "ijse" } }))

    if (!tenant) {
      res.status(404).json({ message: "Tenant configuration not found." })
      return
    }

    const [employeeCount, branchCount] = await Promise.all([
      Employee.count(),
      Branch.count()
    ])

    let maskedDbUrl = "postgresql://****@<default-host>/db"
    try {
      maskedDbUrl = maskConnectionUrl(decryptConnectionUrl(tenant.dbUrlEncrypted))
    } catch {
      // Ignore
    }

    res.status(200).json({
      tenant: {
        id: tenant.id,
        name: tenant.name,
        slug: tenant.slug,
        domain: tenant.domain,
        logoUrl: tenant.logoUrl,
        primaryColor: tenant.primaryColor,
        plan: tenant.plan,
        status: tenant.status,
        dbStrategy: tenant.dbStrategy,
        dbSslRequired: tenant.dbSslRequired,
        maskedDbUrl,
        maxEmployees: tenant.maxEmployees,
        maxBranches: tenant.maxBranches,
        timezone: tenant.timezone,
        ownerEmail: tenant.ownerEmail,
        createdAt: tenant.createdAt
      },
      usage: {
        employees: employeeCount,
        branches: branchCount
      },
      subscriptionPlans: Object.values(SUBSCRIPTION_PLANS),
      performance: {
        cache: cacheService.getStats(),
        connectionPools: tenantPoolManager.getTelemetry()
      }
    })
  } catch (error: any) {
    res.status(500).json({ message: error.message })
  }
}

export const updateTenantDatabaseConfig = async (
  req: AuthRequest,
  res: Response
): Promise<void> => {
  try {
    const tenantId = req.params.id || req.tenant?.id || getCurrentTenantId()
    const {
      customDatabaseUrl,
      dbStrategy,
      dbSslRequired,
      name,
      primaryColor,
      timezone,
      plan,
      status,
      maxEmployees,
      maxBranches
    } = req.body ?? {}

    const tenant = await SaasTenant.findByPk(tenantId)
    if (!tenant) {
      res.status(404).json({ message: "Tenant not found." })
      return
    }

    let updatedEncryptedUrl = tenant.dbUrlEncrypted
    let updatedStrategy = dbStrategy || tenant.dbStrategy
    let updatedSsl =
      typeof dbSslRequired === "boolean" ? dbSslRequired : tenant.dbSslRequired
    let latencyMs: number | undefined

    if (customDatabaseUrl && typeof customDatabaseUrl === "string" && customDatabaseUrl.trim()) {
      const check = await testDatabaseConnection(customDatabaseUrl.trim(), updatedSsl)
      if (!check.connected) {
        res.status(400).json({
          message: `Cannot switch database — connection test failed: ${check.error}`
        })
        return
      }
      latencyMs = check.latencyMs
      updatedEncryptedUrl = encryptConnectionUrl(customDatabaseUrl.trim())
      updatedStrategy = dbStrategy || "BYOD_CUSTOM"
    }

    const nextPlan = (plan || tenant.plan) as keyof typeof SUBSCRIPTION_PLANS
    const planDefaults = SUBSCRIPTION_PLANS[nextPlan]

    await tenant.update({
      name: name?.trim() || tenant.name,
      primaryColor: primaryColor || tenant.primaryColor,
      timezone: timezone || tenant.timezone,
      plan: nextPlan,
      status:
        status ||
        (plan && plan !== "FREE_TRIAL" && tenant.status === "TRIAL"
          ? "ACTIVE"
          : tenant.status),
      maxEmployees:
        Number(maxEmployees) ||
        (plan && planDefaults ? planDefaults.maxEmployees : tenant.maxEmployees),
      maxBranches:
        Number(maxBranches) ||
        (plan && planDefaults ? planDefaults.maxBranches : tenant.maxBranches),
      dbUrlEncrypted: updatedEncryptedUrl,
      dbStrategy: updatedStrategy,
      dbSslRequired: updatedSsl
    })

    // Evict old warm pool and re-warm with new database configuration
    await tenantPoolManager.evictTenantPool(tenant.id, tenant.slug)
    await cacheService.invalidateTenantCache(tenant.id)

    const freshPool = await tenantPoolManager.getTenantPool(tenant.id)
    if (freshPool && customDatabaseUrl) {
      await provisionTenantDatabaseSchema(freshPool.sequelize)
    }

    res.status(200).json({
      message: customDatabaseUrl
        ? "Dedicated/BYOD database connected, schema provisioned, and connection pool warmed."
        : "Organization settings updated successfully.",
      tenant: {
        id: tenant.id,
        name: tenant.name,
        slug: tenant.slug,
        plan: tenant.plan,
        dbStrategy: tenant.dbStrategy,
        maskedDbUrl: freshPool?.maskedDbUrl,
        connectionLatencyMs: latencyMs
      }
    })
  } catch (error: any) {
    res.status(500).json({ message: error.message })
  }
}

export const listAllTenants = async (
  _req: AuthRequest,
  res: Response
): Promise<void> => {
  try {
    const tenants = await SaasTenant.findAll({
      order: [["createdAt", "DESC"]]
    })

    const formatted = tenants.map((t) => {
      let maskedDbUrl = "postgresql://****@<host>/db"
      try {
        maskedDbUrl = maskConnectionUrl(decryptConnectionUrl(t.dbUrlEncrypted))
      } catch {
        // Ignore
      }
      return {
        id: t.id,
        name: t.name,
        slug: t.slug,
        domain: t.domain,
        plan: t.plan,
        status: t.status,
        dbStrategy: t.dbStrategy,
        maskedDbUrl,
        maxEmployees: t.maxEmployees,
        maxBranches: t.maxBranches,
        timezone: t.timezone,
        ownerEmail: t.ownerEmail,
        createdAt: t.createdAt
      }
    })

    res.status(200).json({
      tenants: formatted,
      telemetry: {
        cache: cacheService.getStats(),
        pools: tenantPoolManager.getTelemetry()
      }
    })
  } catch (error: any) {
    res.status(500).json({ message: error.message })
  }
}

export const switchTenantWorkspace = async (
  req: AuthRequest,
  res: Response
): Promise<void> => {
  try {
    if (req.user?.role !== UserRole.SUPER_ADMIN) {
      res.status(403).json({
        message: "Only SUPER_ADMIN can switch across tenant workspaces."
      })
      return
    }

    const idOrSlug = (req.params.id || req.body?.tenantId || "").trim()
    if (!idOrSlug) {
      res.status(400).json({ message: "Target tenant ID or slug is required." })
      return
    }

    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      idOrSlug
    )
    const targetTenant = isUuid
      ? await SaasTenant.findByPk(idOrSlug)
      : await SaasTenant.findOne({ where: { slug: idOrSlug.toLowerCase() } })

    if (!targetTenant) {
      res.status(404).json({ message: "Target tenant workspace not found." })
      return
    }

    const poolEntry = await tenantPoolManager.getTenantPool(targetTenant.id)
    if (!poolEntry) {
      res.status(500).json({
        message: "Could not initialize isolated database pool for target tenant."
      })
      return
    }

    await provisionTenantDatabaseSchema(poolEntry.sequelize)

    const targetAdmin = await runWithTenantContext(
      {
        tenantId: targetTenant.id,
        tenantSlug: targetTenant.slug,
        tenantName: targetTenant.name,
        dbStrategy: targetTenant.dbStrategy,
        sequelize: poolEntry.sequelize
      },
      async () => {
        const superAdminEmail = "shamodha7@gmail.com"
        let adminRecord =
          (await Employee.findOne({ where: { email: superAdminEmail } })) ||
          (await Employee.findOne({ where: { role: UserRole.SUPER_ADMIN } })) ||
          (await Employee.findOne({ where: { role: UserRole.ADMIN } }))

        if (!adminRecord) {
          const passwordHash = await hashPassword(
            process.env.DEFAULT_ADMIN_PASSWORD || "123456"
          )
          adminRecord = await Employee.create({
            employeeCode: `SA-${targetTenant.slug.toUpperCase().slice(0, 4)}-001`,
            fullName: "Shamodha Sahan (Platform Super Admin)",
            email: superAdminEmail,
            passwordHash,
            role: UserRole.SUPER_ADMIN,
            status: AccountStatus.ACTIVE
          })
        }

        return adminRecord
      }
    )

    const token = generateToken({
      id: targetAdmin.id,
      role: UserRole.SUPER_ADMIN,
      tenantId: targetTenant.id,
      tenantSlug: targetTenant.slug
    })

    const refreshToken = generateRefreshToken({
      id: targetAdmin.id,
      role: UserRole.SUPER_ADMIN,
      tenantId: targetTenant.id,
      tenantSlug: targetTenant.slug
    })

    res.status(200).json({
      message: `Switched active workspace to ${targetTenant.name} (${targetTenant.slug})`,
      token,
      refreshToken,
      user: {
        id: targetAdmin.id,
        employeeCode: targetAdmin.employeeCode,
        fullName: targetAdmin.fullName,
        email: targetAdmin.email,
        role: UserRole.SUPER_ADMIN,
        status: targetAdmin.status,
        tenantId: targetTenant.id,
        tenantSlug: targetTenant.slug,
        tenantName: targetTenant.name
      },
      tenant: {
        id: targetTenant.id,
        name: targetTenant.name,
        slug: targetTenant.slug,
        plan: targetTenant.plan,
        status: targetTenant.status,
        dbStrategy: targetTenant.dbStrategy
      }
    })
  } catch (error: any) {
    res.status(500).json({ message: error.message })
  }
}

export const exitTenantWorkspace = async (
  req: AuthRequest,
  res: Response
): Promise<void> => {
  try {
    if (req.user?.role !== UserRole.SUPER_ADMIN) {
      res.status(403).json({
        message: "Only Global SUPER_ADMIN can return to the SaaS Control Plane."
      })
      return
    }

    const platformAdmin =
      (await SaasPlatformAdmin.findOne({
        where: { email: "shamodha7@gmail.com" }
      })) || (await SaasPlatformAdmin.findOne())

    const rootId = platformAdmin?.id || req.user.id
    const rootName = platformAdmin?.fullName || "Shamodha Sahan"
    const rootEmail = platformAdmin?.email || "shamodha7@gmail.com"

    const token = generateToken({
      id: rootId,
      role: UserRole.SUPER_ADMIN
    })
    const refreshToken = generateRefreshToken({
      id: rootId,
      role: UserRole.SUPER_ADMIN
    })

    res.status(200).json({
      message: "Returned to Global SaaS Control Plane (Tenant-Free Mode)",
      token,
      refreshToken,
      user: {
        id: rootId,
        employeeCode: "SAAS-ROOT",
        fullName: rootName,
        email: rootEmail,
        role: UserRole.SUPER_ADMIN,
        status: AccountStatus.ACTIVE,
        tenantId: null,
        tenantSlug: null,
        tenantName: "Global SaaS Control Plane"
      }
    })
  } catch (error: any) {
    res.status(500).json({ message: error.message })
  }
}
