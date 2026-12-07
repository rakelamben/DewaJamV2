import {
  SidebarGroup,
  SidebarGroupLabel,
  SidebarGroupContent,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar"
import { NavLink, useLocation } from "react-router";


const EXACT_ONLY_PATHS = new Set([
  "/internal",
  "/internal/tps/pos",
  "/internal/kms",
  "/internal/eis",
])

function isItemActive(pathname: string, itemPath: string) {
  if (EXACT_ONLY_PATHS.has(itemPath)) {
    return pathname === itemPath
  }
  return pathname === itemPath || pathname.startsWith(`${itemPath}/`)
}

export function NavMain({
  groups,
}: {
  groups: {
    isGroup?: boolean
    label?: string
    items: {
      title: string
      path: string
      icon?: React.ReactNode
    }[]
  }[]
}) {
  const location = useLocation()
  const pathname = location.pathname.replace(/\/$/, "") || "/"

  return (
    <>
      {groups.map((group) =>
        group.isGroup !== false ? (
          <SidebarGroup key={group.label}>
            <SidebarGroupLabel>{group.label}</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {group.items.map((item) => (
                  <SidebarMenuItem key={item.title}>
                    <SidebarMenuButton
                      isActive={isItemActive(pathname, item.path)}
                      tooltip={item.title}
                      render={
                        <NavLink
                          to={item.path}
                          end={EXACT_ONLY_PATHS.has(item.path)}
                        />
                      }
                    >
                      {item.icon}
                      <span>{item.title}</span>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ) : (
          <SidebarMenu>
            {group.items.map((item) => (
              <SidebarMenuItem key={item.title}>
                <SidebarMenuButton
                  isActive={isItemActive(pathname, item.path)}
                  tooltip={item.title}
                  render={
                    <NavLink
                      to={item.path}
                      end={EXACT_ONLY_PATHS.has(item.path)}
                    />
                  }
                >
                  {item.icon}
                  <span>{item.title}</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
            ))}
          </SidebarMenu>
        )
      )}
    </>
  )
}
