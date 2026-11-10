import { masterSequelize, SaasPlatformAdmin } from "../config/masterDatabase"
import { hashPassword } from "./password"

/**
 * Seeds the Global SaaS Platform SUPER_ADMIN into the Master Control-Plane database
 * (`saas_platform_admins`). The Super Admin is a platform-level owner and does NOT
 * require or belong to any client tenant organization.
 */
export const seedSuperAdmin = async (): Promise<void> => {
  try {
    await masterSequelize.query(`
      CREATE TABLE IF NOT EXISTS "saas_platform_admins" (
        "id" UUID PRIMARY KEY,
        "full_name" VARCHAR(255) NOT NULL,
        "email" VARCHAR(255) NOT NULL UNIQUE,
        "password_hash" VARCHAR(255) NOT NULL,
        "status" VARCHAR(32) NOT NULL DEFAULT 'ACTIVE',
        "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `)

    const adminEmail = (
      process.env.SUPER_ADMIN_EMAIL || "shamodha7@gmail.com"
    )
      .trim()
      .toLowerCase()

    const existing = await SaasPlatformAdmin.findOne({
      where: { email: adminEmail }
    })
    if (existing) return

    const passwordHash = await hashPassword(
      process.env.DEFAULT_ADMIN_PASSWORD || "123456"
    )

    await SaasPlatformAdmin.create({
      fullName: "Shamodha Sahan",
      email: adminEmail,
      passwordHash,
      status: "ACTIVE"
    })

    console.log(
      `✅ Global SaaS Super Admin (Tenant-Free Control Plane) provisioned: ${adminEmail}`
    )
  } catch (error) {
    console.error("❌ Failed to seed Global SaaS Super Admin:", error)
  }
}
