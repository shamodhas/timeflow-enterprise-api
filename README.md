<div align="center">

<img src="https://readme-typing-svg.demolab.com?font=Poppins&weight=800&size=32&duration=1800&pause=99999&color=0EA5E9&center=true&vCenter=true&repeat=false&width=760&height=65&lines=TimeFlow+Enterprise+%E2%80%94+Backend+API" alt="TimeFlow Enterprise Backend API" />

<h3>⚙️ Multi-Tenant SaaS HRM, Geofenced Attendance &amp; BYOD Database Engine</h3>

<p>
  <img src="https://img.shields.io/badge/Version-2.0.0--saas-0369a1?style=for-the-badge" />
  <img src="https://img.shields.io/badge/Node.js-%3E%3D20.x-16a34a?style=for-the-badge" />
  <img src="https://img.shields.io/badge/PostgreSQL-Isolated%20Multi--DB-0ea5e9?style=for-the-badge" />
  <img src="https://img.shields.io/badge/Cache-L1%20LRU%20%2B%20L2%20Redis-21262d?style=for-the-badge&labelColor=0d1117" />
</p>

<p>
  Production-grade REST API engineered with <b>100% Isolated Database-per-Tenant Architecture</b>, <b>Bring Your Own Database (BYOD)</b> hot-swapping, <b>Zero-Latency Warm Connection Pools</b>, and a <b>Two-Tier L1/L2 Hybrid Cache Engine</b>.
</p>

<br/>

<img src="https://skillicons.dev/icons?i=ts,js,nodejs,express,postgres,redis&theme=dark" />
<br/><br/>
<img src="https://img.shields.io/badge/Sequelize%20ORM-21262d?style=flat-square" />
<img src="https://img.shields.io/badge/AsyncLocalStorage%20Isolation-21262d?style=flat-square" />
<img src="https://img.shields.io/badge/AES--256--GCM%20Credential%20Vault-21262d?style=flat-square" />
<img src="https://img.shields.io/badge/JWT%20%26%20Google%20OAuth%202.0-21262d?style=flat-square" />

</div>

<br/>

---

## 🔗 Ecosystem Repositories

| Component | Repository | Description |
| :--- | :--- | :--- |
| **Main Hub** | [`timeflow-enterprise`](https://github.com/shamodhas/timeflow-enterprise) | System architecture, overview &amp; documentation |
| **Web Portal** | [`timeflow-enterprise-web`](https://github.com/shamodhas/timeflow-enterprise-web) | React 19 + Vite 8 + Tailwind v4 SaaS admin &amp; HR portal |
| **Mobile App** | [`timeflow-enterprise-mobile`](https://github.com/shamodhas/timeflow-enterprise-mobile) | Expo SDK 57 + React Native offline-first mobile app |

---

## 🏛️ Key Architectural Highlights

### 1. 100% Isolated Database-per-Tenant & BYOD Support
- **Control-Plane Database (`saas_tenants` & `saas_tenant_users`):** Stores organization metadata, subscription quotas, zero-friction email-to-tenant routing indexes, and **AES-256-GCM encrypted** PostgreSQL connection strings.
- **Data-Plane Tenant Databases:** Every tenant organization runs on its own isolated PostgreSQL instance (`DEFAULT_HOST`, `DEDICATED_MANAGED`, or `BYOD_CUSTOM`).
- **Bring Your Own Database (BYOD):** Enterprise clients can connect AWS RDS, Neon, Supabase, Azure, or On-Premise PostgreSQL servers at onboarding or live-switch at runtime with automatic schema & B-Tree index provisioning.

### 2. Zero-Latency Dynamic Connection Pool Manager (`TenantConnectionPoolManager`)
- **0ms Warm Pool Handshake:** Active tenant `Sequelize` pools remain warm in memory (`Map<tenantId, ManagedTenantPool>`).
- **Node.js `AsyncLocalStorage` Context Routing:** Resolves tenant context (`x-workspace-slug`, JWT `tenantId`, subdomain, or email lookup) and transparently binds all models (`Employee`, `Attendance`, `Branch`, `LeaveRequest`, `LeaveLedger`, `LeaveType`, `Department`, `Holiday`) to that tenant's dedicated connection pool.
- **Automatic LRU & Idle Pool Eviction:** Closes idle tenant pools automatically after configurable inactivity.

### 3. Two-Tier Hybrid Cache Engine (`HybridCacheService`)
- **L1 Sub-Millisecond In-Memory LRU Cache + L2 Redis RESP Client:** Caches active branch geofence perimeters, tenant configurations, holidays, and dashboard summaries with event-driven cache invalidation.

---

## 📡 Core Modules & API Endpoints (`/api/v1`)

| Module | Base Path | Key Capabilities |
| :--- | :--- | :--- |
| **SaaS & BYOD Control Plane** | `/api/v1/tenants` | Workspace discovery (`/resolve`), live PostgreSQL connection & latency testing (`/test-db`), automated tenant + schema onboarding (`/onboard`), live BYOD database hot-swapping (`/current/database`), and telemetry (`/current`). |
| **Authentication & RBAC** | `/api/v1/auth` | Email/Password login with automatic tenant discovery, Google OAuth 2.0, employee invitation verification (`/complete-registration`), and JWT refresh rotation. |
| **Geofenced Attendance** | `/api/v1/attendance` | Haversine GPS perimeter verification against cached active branches, offline-first chronological sync (`occurredAt` idempotency), and out-of-perimeter exception workflows. |
| **Leave Ledger & Requests** | `/api/v1/leaves` | Double-entry leave ledger (`ACCRUAL`, `DEDUCTION`, `ADJUSTMENT`), `FULL` / `HALF` / `SHORT` sessions, holiday-aware working day calculation, and acting employee assignment. |
| **Workforce & Branches** | `/api/v1/employees`<br>`/api/v1/branches` | Employee lifecycle management, email onboarding invitations, interactive geofence branch configuration, departments, and public holidays. |
| **Bulk CSV Import & Reports** | `/api/v1/import`<br>`/api/v1/reports` | Bulk CSV ingestion for legacy employees, attendance logs, and leave records, plus monthly CSV attendance exports. |

---

## ⚙️ Environment Variables (`.env`)

```env
PORT=3000
NODE_ENV=development

# Primary / Default Tenant & Control Plane PostgreSQL URL
DB_NAME=dev_timeflow_enterprise_db
DATABASE_URL=postgresql://user:password@host:5432/dev_timeflow_enterprise_db?sslmode=require
MASTER_DATABASE_URL=postgresql://user:password@host:5432/dev_timeflow_enterprise_master_db?sslmode=require

# Optional L2 Redis Cache (Falls back to L1 Memory LRU if omitted)
REDIS_URL=redis://localhost:6379
CACHE_MAX_ENTRIES=5000

# Dynamic Tenant Pool Tuning
MAX_TENANT_POOLS=60
TENANT_DB_POOL_MAX=10
TENANT_POOL_IDLE_MS=900000

# Security & Encryption
TENANT_ENCRYPTION_KEY=replace-with-32-byte-secret
JWT_SECRET=replace-with-jwt-secret
JWT_REFRESH_SECRET=replace-with-refresh-secret
JWT_ENCRIPTION_SECRET=replace-with-invite-secret

# Google OAuth & SMTP
GOOGLE_CLIENT_ID=your-google-client-id
EMAIL_USER=your-smtp-email
EMAIL_PASS=your-smtp-app-password
FRONTEND_URL=http://localhost:5173
API_RATE_LIMIT_MAX=300
```

---

## 🚀 Quick Start

```bash
# 1. Install dependencies
npm install

# 2. Start development server with hot-reload
npm run dev

# 3. Build for production
npm run build
npm start
```

---

<div align="center">
  <sub>Architected &amp; developed by <a href="https://shamodha.com"><b>Shamodha Sahan</b></a></sub>
</div>