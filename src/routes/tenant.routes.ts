import { Router } from "express"
import {
  exitTenantWorkspace,
  getCurrentTenantDetails,
  listAllTenants,
  onboardTenantController,
  resolveWorkspacePublic,
  switchTenantWorkspace,
  testCustomDatabase,
  updateTenantDatabaseConfig
} from "../controllers/tenant.controller"
import { authenticate } from "../middlewares/authenticate"
import { requireAdmin, requireManagement } from "../middlewares/authorize"

const router = Router()

// Public SaaS Onboarding & Workspace Discovery
router.get("/resolve", resolveWorkspacePublic)
router.post("/test-db", testCustomDatabase)
router.post("/onboard", onboardTenantController)

// Authenticated Tenant & BYOD Database Management
router.use(authenticate)
router.get("/current", requireManagement, getCurrentTenantDetails)
router.get("/", requireAdmin, listAllTenants)
router.post("/exit-workspace", requireAdmin, exitTenantWorkspace)
router.post("/:id/switch", requireAdmin, switchTenantWorkspace)
router.put("/current/database", requireAdmin, updateTenantDatabaseConfig)
router.put("/:id/database", requireAdmin, updateTenantDatabaseConfig)

export default router
