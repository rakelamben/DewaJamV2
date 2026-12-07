import * as React from "react"
import { Link } from "react-router"
import {
  BarChart3Icon,
  BellIcon,
  BookOpenIcon,
  BoxIcon,
  Building2Icon,
  BrainCircuitIcon,
  ChartNoAxesCombinedIcon,
  ClipboardListIcon,
  FileTextIcon,
  GitPullRequestIcon,
  LayoutDashboardIcon,
  MailIcon,
  MessageSquareIcon,
  NotebookTabsIcon,
  PackageCheckIcon,
  PackageIcon,
  PackagePlusIcon,
  ServerIcon,
  ShieldCheckIcon,
  StoreIcon,
  TruckIcon,
  UsersIcon,
  WarehouseIcon,
  WatchIcon,
} from "lucide-react"

import { NavMain } from "@/components/nav-main"
import { NavUser } from "@/components/nav-user"
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar"
import { useAuth } from "../src/auth/AuthContext"
import { getInternalHomePath, INTERNAL_NAV_GROUPS, type NavItemConfig } from "../src/config/navigation"

function renderNavIcon(iconKey: NavItemConfig["iconKey"]): React.ReactNode {
  switch (iconKey) {
    case "dashboard":
    case "eis":
      return <LayoutDashboardIcon />
    case "sales":
      return <BarChart3Icon />
    case "profitability":
    case "kpi":
      return <ChartNoAxesCombinedIcon />
    case "inventory":
      return <WarehouseIcon />
    case "pos":
      return <NotebookTabsIcon />
    case "warehouse":
      return <BoxIcon />
    case "replenishment":
      return <TruckIcon />
    case "purchases":
      return <PackagePlusIcon />
    case "fulfillments":
      return <PackageCheckIcon />
    case "products":
      return <PackageIcon />
    case "stores":
      return <StoreIcon />
    case "suppliers":
      return <Building2Icon />
    case "notifications":
      return <BellIcon />
    case "activity":
    case "es":
      return <ClipboardListIcon />
    case "messages":
      return <MessageSquareIcon />
    case "personnel":
      return <UsersIcon />
    case "documents":
      return <FileTextIcon />
    case "workflows":
      return <GitPullRequestIcon />
    case "correspondence":
      return <MailIcon />
    case "knowledge":
      return <BookOpenIcon />
    case "dss":
      return <BrainCircuitIcon />
    case "admin":
      return <ServerIcon />
    case "rbac":
      return <ShieldCheckIcon />
  }
}

export function AppSidebar({ ...props }: React.ComponentProps<typeof Sidebar>) {
  const { profile, can } = useAuth()

  const visibleGroups = React.useMemo(() => {
    const groups = INTERNAL_NAV_GROUPS.map((group) => ({
      ...group,
      items: group.items
        .filter((item) => can(item.requiredCapability))
        .map((item) => ({
          title: item.title,
          path: item.path,
          icon: renderNavIcon(item.iconKey),
        })),
    })).filter((group) => group.items.length > 0)

    if (profile?.role === "executive") {
      groups.sort((a, b) => {
        if (a.label === "Executive (EIS)") return -1
        if (b.label === "Executive (EIS)") return 1
        return 0
      })
    }
    return groups
  }, [can, profile?.role])

  const user = {
    name: profile?.name ?? "User internal",
    email: profile?.email ?? "",
    avatar: "",
  }

  const homePath = getInternalHomePath(profile?.role)

  return (
    <Sidebar collapsible="offcanvas" {...props}>
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              className="data-[slot=sidebar-menu-button]:p-1.5!"
              render={<Link to={homePath} />}
            >
              <WatchIcon className="size-5!" />
              <span className="text-base font-semibold">Dewa Jam</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent>
        <NavMain groups={visibleGroups} />
      </SidebarContent>
      <SidebarFooter>
        <NavUser user={user} />
      </SidebarFooter>
    </Sidebar>
  )
}
