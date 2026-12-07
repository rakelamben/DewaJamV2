export type NavItemConfig = {
  title: string
  path: string
  iconKey:
    | "dashboard"
    | "sales"
    | "profitability"
    | "inventory"
    | "kpi"
    | "pos"
    | "warehouse"
    | "replenishment"
    | "purchases"
    | "fulfillments"
    | "products"
    | "stores"
    | "suppliers"
    | "notifications"
    | "activity"
    | "messages"
    | "personnel"
    | "documents"
    | "workflows"
    | "correspondence"
    | "knowledge"
    | "dss"
    | "es"
    | "eis"
    | "admin"
    | "rbac"
  requiredCapability: string
}

export type NavGroupConfig = {
  label?: string
  isGroup?: boolean
  items: NavItemConfig[]
}

export const INTERNAL_NAV_GROUPS: NavGroupConfig[] = [
  {
    label: "System Admin",
    items: [
      { title: "System Console", path: "/internal/admin", iconKey: "admin", requiredCapability: "core.system.manage" },
      { title: "Akun & Role (IAM)", path: "/internal/admin/users", iconKey: "personnel", requiredCapability: "core.users.manage" },
      { title: "Matriks RBAC", path: "/internal/admin/rbac", iconKey: "rbac", requiredCapability: "core.system.manage" },
    ],
  },
  {
    label: "MIS",
    items: [
      { title: "Dashboard MIS", path: "/internal/mis/dashboard", iconKey: "dashboard", requiredCapability: "mis.dashboard.view" },
      { title: "Sales Report", path: "/internal/mis/sales", iconKey: "sales", requiredCapability: "mis.sales.view" },
      { title: "Profitability Report", path: "/internal/mis/profitability", iconKey: "profitability", requiredCapability: "mis.profitability.view" },
      { title: "Inventory Report", path: "/internal/mis/inventory", iconKey: "inventory", requiredCapability: "mis.inventory.view" },
      { title: "Operations & KMS Report", path: "/internal/mis/operations", iconKey: "activity", requiredCapability: "mis.dashboard.view" },
      { title: "KPI Management", path: "/internal/mis/kpi", iconKey: "kpi", requiredCapability: "mis.kpi.view" },
    ],
  },
  {
    label: "TPS",
    items: [
      { title: "POS Transaksi", path: "/internal/tps/pos", iconKey: "pos", requiredCapability: "tps.pos.access" },
      { title: "Sales Harian", path: "/internal/tps/pos/sales", iconKey: "pos", requiredCapability: "tps.pos.view" },
      { title: "Warehouse", path: "/internal/tps/warehouse", iconKey: "warehouse", requiredCapability: "tps.warehouse.view" },
      { title: "Suplai Cabang", path: "/internal/tps/replenishment", iconKey: "replenishment", requiredCapability: "tps.replenishment.view" },
      { title: "PO Supplier", path: "/internal/tps/purchases", iconKey: "purchases", requiredCapability: "tps.purchases.view" },
      { title: "Pengiriman Online", path: "/internal/tps/fulfillments", iconKey: "fulfillments", requiredCapability: "tps.fulfillment.view" },
      { title: "Master Produk", path: "/internal/tps/products", iconKey: "products", requiredCapability: "tps.products.manage" },
      { title: "Master Store", path: "/internal/tps/stores", iconKey: "stores", requiredCapability: "tps.stores.manage" },
      { title: "Master Supplier", path: "/internal/tps/suppliers", iconKey: "suppliers", requiredCapability: "tps.suppliers.manage" },
    ],
  },
  {
    label: "OAS",
    items: [
      { title: "Notifikasi", path: "/internal/oas/notifications", iconKey: "notifications", requiredCapability: "oas.notifications.view" },
      { title: "Activity Log", path: "/internal/oas/activity-logs", iconKey: "activity", requiredCapability: "oas.activity_logs.view" },
      { title: "Pesan Internal", path: "/internal/oas/messages", iconKey: "messages", requiredCapability: "oas.messages.view" },
      { title: "Personel & Shift", path: "/internal/oas/personnel", iconKey: "personnel", requiredCapability: "core.personnel.view" },
      { title: "Dokumen Internal", path: "/internal/oas/documents", iconKey: "documents", requiredCapability: "oas.documents.view" },
      { title: "Workflow Approval", path: "/internal/oas/workflows", iconKey: "workflows", requiredCapability: "oas.workflows.view" },
      { title: "Persuratan", path: "/internal/oas/correspondence", iconKey: "correspondence", requiredCapability: "oas.correspondence.view" },
    ],
  },
  {
    label: "KMS",
    items: [
      { title: "Knowledge Base", path: "/internal/kms", iconKey: "knowledge", requiredCapability: "kms.view" },
      { title: "Kelola Knowledge", path: "/internal/kms/manage", iconKey: "knowledge", requiredCapability: "kms.manage" },
    ],
  },
  {
    label: "DSS & ES",
    items: [
      { title: "DSS Overview", path: "/internal/dss", iconKey: "dss", requiredCapability: "dss.view" },
      { title: "Sistem Pakar (ES)", path: "/internal/es", iconKey: "es", requiredCapability: "es.view" },
    ],
  },
  {
    label: "Executive (EIS)",
    items: [
      { title: "Executive Overview", path: "/internal/eis", iconKey: "eis", requiredCapability: "eis.view" },
      { title: "Balanced Scorecard", path: "/internal/eis/scorecard", iconKey: "kpi", requiredCapability: "eis.view" },
      { title: "Drill-Down & RFM", path: "/internal/eis/analytics", iconKey: "sales", requiredCapability: "eis.view" },
      { title: "Exceptions", path: "/internal/eis/exceptions", iconKey: "notifications", requiredCapability: "eis.view" },
      { title: "Forecast & What-If", path: "/internal/eis/planning", iconKey: "pos", requiredCapability: "eis.view" },
      { title: "Decisions & Briefings", path: "/internal/eis/decisions", iconKey: "documents", requiredCapability: "eis.view" },
    ],
  },
]

const FLAT_NAV_ITEMS: NavItemConfig[] = INTERNAL_NAV_GROUPS.flatMap((group) => group.items)

export function getInternalHomePath(role?: string | null): string {
  switch (role) {
    case "admin":
      return "/internal/admin"
    case "executive":
      return "/internal/eis"
    case "staf_operasional":
      return "/internal/tps/pos"
    case "staf_gudang":
      return "/internal/tps/warehouse"
    default:
      return "/internal/mis/dashboard"
  }
}

export function resolvePageTitle(pathname: string): string {
  const exact = FLAT_NAV_ITEMS.find((item) => item.path === pathname)
  if (exact) return exact.title
  if (pathname.startsWith("/internal/admin/")) return "System Admin"
  if (pathname.startsWith("/internal/kms/")) return "Detail Knowledge"
  if (pathname.startsWith("/internal/dss/")) return "Decision Support (DSS)"
  if (pathname.startsWith("/internal/es/")) return "Sistem Pakar (ES)"
  if (pathname.startsWith("/internal/eis/")) return "Executive Information System"
  if (pathname.startsWith("/internal/tps/")) return "Transaction Processing (TPS)"
  if (pathname.startsWith("/internal/oas/")) return "Office Automation (OAS)"
  if (pathname.startsWith("/internal/mis/")) return "Management Information (MIS)"
  return "Internal Portal"
}
