import ShopPage from "./app/customer/ShopPage"
import ProductPage from "./app/customer/ProductPage"
import LoginPage from "./app/customer/LoginPage"
import OrderPage from "./app/customer/OrderPage"
import SignupPage from "./app/customer/SignupPage"
import CartPage from "./app/customer/CartPage"
import CheckoutPage from "./app/customer/CheckoutPage"
import OrderDetailPage from "./app/customer/OrderDetailPage"
import ProfilePage from "./app/customer/ProfilePage"
import AddressPage from "./app/customer/AddressPage"
import PaymentPage from "./app/customer/PaymentPage"
import ExpertAdvisorPage from "./app/customer/ExpertAdvisorPage"
import { Navigate, Route, Routes } from "react-router"
import LayoutPage from "./app/internal/LayoutPage"
import InternalLoginPage from "./app/internal/auth/LoginPage"
import { InternalAuthGuard } from "./auth/InternalAuthGuard"
import { CapabilityGuard } from "./auth/CapabilityGuard"
import { useAuth } from "./auth/AuthContext"
import { getInternalHomePath } from "./config/navigation"
// MIS
import DashboardPage from "./app/internal/DashboardPage"
import SalesReportPage from "./app/internal/SalesReportPage"
import ProfitabilityReportPage from "./app/internal/ProfitabilityReportPage"
import InventoryReportPage from "./app/internal/InventoryReportPage"
import OperationsKmsReportPage from "./app/internal/OperationsKmsReportPage"
import KpiManagementPage from "./app/internal/KpiManagementPage"
// TPS
import POSpage from "./app/internal/POSPage"
import SalesDailyPage from "./app/internal/SalesDailyPage"
import WarehousePage from "./app/internal/WarehousePage"
import BranchReplenishmentPage from "./app/internal/BranchReplenishmentPage"
import SupplierPurchasesPage from "./app/internal/SupplierPurchasesPage"
import FulfillmentPage from "./app/internal/FulfillmentPage"
import MasterdataProductsPage from "./app/internal/MasterdataProductsPage"
import MasterdataStoresPage from "./app/internal/MasterdataStoresPage"
import MasterdataSuppliersPage from "./app/internal/MasterdataSuppliersPage"
// OAS
import NotificationsPage from "./app/internal/NotificationsPage"
import ActivityLogsPage from "./app/internal/ActivityLogsPage"
import PersonnelPage from "./app/internal/PersonnelPage"
import MessagesPage from "./app/internal/MessagesPage"
import DocumentsPage from "./app/internal/DocumentsPage"
import WorkflowsPage from "./app/internal/WorkflowsPage"
import CorrespondencePage from "./app/internal/CorrespondencePage"
// KMS
import KnowledgePage, { KnowledgeDetailPage } from "./app/internal/KnowledgePage"
import MasterdataKnowledgePage from "./app/internal/MasterdataKnowledgePage"
// DSS
import DssOverviewPage from "./app/internal/dss/DssOverviewPage"
import DssScenarioPage from "./app/internal/dss/DssScenarioPage"
import DssWeightPage from "./app/internal/dss/DssWeightPage"
import DssRunDetailPage from "./app/internal/dss/DssRunDetailPage"
// ES
import EsOverviewPage from "./app/internal/es/EsOverviewPage"
import EsDomainPage from "./app/internal/es/EsDomainPage"
import EsRulesPage from "./app/internal/es/EsRulesPage"
// EIS
import EisOverviewPage from "./app/internal/eis/EisOverviewPage"
import EisScorecardPage from "./app/internal/eis/EisScorecardPage"
import EisAnalyticsPage from "./app/internal/eis/EisAnalyticsPage"
import EisExceptionsPage from "./app/internal/eis/EisExceptionsPage"
import EisPlanningPage from "./app/internal/eis/EisPlanningPage"
import EisDecisionsPage from "./app/internal/eis/EisDecisionsPage"
// System Admin
import AdminConsolePage from "./app/internal/admin/AdminConsolePage"
import AdminUsersPage from "./app/internal/admin/AdminUsersPage"
import AdminRbacPage from "./app/internal/admin/AdminRbacPage"

const guard = (capability: string, element: React.ReactNode) => (
  <CapabilityGuard capability={capability}>{element}</CapabilityGuard>
)

function InternalIndexRedirect() {
  const { profile } = useAuth()
  return <Navigate to={getInternalHomePath(profile?.role)} replace />
}

export default function AppRoutes() {
  return (
    <Routes>
      {/* Public & Customer Storefront */}
      <Route path="/" element={<ShopPage />} />
      <Route path="/advisor" element={<ExpertAdvisorPage />} />
      <Route path="/product/:productId" element={<ProductPage />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/signup" element={<SignupPage />} />
      <Route path="/cart" element={<CartPage />} />
      <Route path="/checkout" element={<CheckoutPage />} />
      <Route path="/orders" element={<OrderPage />} />
      <Route path="/orders/:transactionId" element={<OrderDetailPage />} />
      <Route path="/profile" element={<ProfilePage />} />
      <Route path="/profile/addresses" element={<AddressPage />} />
      <Route path="/payment/:state/:transactionId" element={<PaymentPage />} />

      {/* Internal Auth */}
      <Route path="/internal/login" element={<InternalLoginPage />} />

      {/* Internal Modular Portal */}
      <Route
        path="/internal"
        element={
          <InternalAuthGuard>
            <LayoutPage />
          </InternalAuthGuard>
        }
      >
        <Route index element={<InternalIndexRedirect />} />

        {/* MIS */}
        <Route path="mis">
          <Route index element={<InternalIndexRedirect />} />
          <Route path="dashboard" element={guard("mis.dashboard.view", <DashboardPage />)} />
          <Route path="sales" element={guard("mis.sales.view", <SalesReportPage />)} />
          <Route path="profitability" element={guard("mis.profitability.view", <ProfitabilityReportPage />)} />
          <Route path="inventory" element={guard("mis.inventory.view", <InventoryReportPage />)} />
          <Route path="operations" element={guard("mis.dashboard.view", <OperationsKmsReportPage />)} />
          <Route path="kpi" element={guard("mis.kpi.view", <KpiManagementPage />)} />
        </Route>

        {/* TPS */}
        <Route path="tps">
          <Route index element={<Navigate to="/internal/tps/pos" replace />} />
          <Route path="pos" element={guard("tps.pos.access", <POSpage />)} />
          <Route path="pos/sales" element={guard("tps.pos.view", <SalesDailyPage />)} />
          <Route path="warehouse" element={guard("tps.warehouse.view", <WarehousePage />)} />
          <Route path="replenishment" element={guard("tps.replenishment.view", <BranchReplenishmentPage />)} />
          <Route path="purchases" element={guard("tps.purchases.view", <SupplierPurchasesPage />)} />
          <Route path="fulfillments" element={guard("tps.fulfillment.view", <FulfillmentPage />)} />
          <Route path="products" element={guard("tps.products.manage", <MasterdataProductsPage />)} />
          <Route path="stores" element={guard("tps.stores.manage", <MasterdataStoresPage />)} />
          <Route path="suppliers" element={guard("tps.suppliers.manage", <MasterdataSuppliersPage />)} />
        </Route>

        {/* OAS */}
        <Route path="oas">
          <Route index element={<Navigate to="/internal/oas/notifications" replace />} />
          <Route path="notifications" element={guard("oas.notifications.view", <NotificationsPage />)} />
          <Route path="activity-logs" element={guard("oas.activity_logs.view", <ActivityLogsPage />)} />
          <Route path="messages" element={guard("oas.messages.view", <MessagesPage />)} />
          <Route path="personnel" element={guard("core.personnel.view", <PersonnelPage />)} />
          <Route path="documents" element={guard("oas.documents.view", <DocumentsPage />)} />
          <Route path="workflows" element={guard("oas.workflows.view", <WorkflowsPage />)} />
          <Route path="correspondence" element={guard("oas.correspondence.view", <CorrespondencePage />)} />
        </Route>

        {/* KMS */}
        <Route path="kms">
          <Route index element={guard("kms.view", <KnowledgePage />)} />
          <Route path="manage" element={guard("kms.manage", <MasterdataKnowledgePage />)} />
          <Route path=":knowledgeType/:itemId" element={guard("kms.view", <KnowledgeDetailPage />)} />
        </Route>

        {/* DSS */}
        <Route path="dss">
          <Route index element={guard("dss.view", <DssOverviewPage />)} />
          <Route path=":scenarioCode" element={guard("dss.view", <DssScenarioPage />)} />
          <Route path=":scenarioCode/weights" element={guard("dss.weights.manage", <DssWeightPage />)} />
          <Route path="runs/:runId" element={guard("dss.view", <DssRunDetailPage />)} />
        </Route>

        {/* ES */}
        <Route path="es">
          <Route index element={guard("es.view", <EsOverviewPage />)} />
          <Route path=":domainCode" element={guard("es.view", <EsDomainPage />)} />
          <Route path=":domainCode/rules" element={guard("es.rules.manage", <EsRulesPage />)} />
        </Route>

        {/* EIS */}
        <Route path="eis">
          <Route index element={guard("eis.view", <EisOverviewPage />)} />
          <Route path="scorecard" element={guard("eis.view", <EisScorecardPage />)} />
          <Route path="analytics" element={guard("eis.view", <EisAnalyticsPage />)} />
          <Route path="exceptions" element={guard("eis.view", <EisExceptionsPage />)} />
          <Route path="planning" element={guard("eis.view", <EisPlanningPage />)} />
          <Route path="decisions" element={guard("eis.view", <EisDecisionsPage />)} />
        </Route>

        {/* System Admin */}
        <Route path="admin">
          <Route index element={guard("core.system.manage", <AdminConsolePage />)} />
          <Route path="users" element={guard("core.users.manage", <AdminUsersPage />)} />
          <Route path="rbac" element={guard("core.system.manage", <AdminRbacPage />)} />
        </Route>
      </Route>
    </Routes>
  )
}
