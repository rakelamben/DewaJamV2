import { ApiError } from "./api"

const apiUrl = import.meta.env.VITE_API_URL ?? "http://localhost:8000"

export type InternalRole =
  | "admin"
  | "executive"
  | "manager"
  | "staf_operasional"
  | "staf_gudang"

export type AdminUserAccount = {
  personnel_id: string
  personnel_type: string
  role: InternalRole
  nama: string
  username: string
  auth_user_id: string | null
  email: string | null
  has_auth: boolean
  is_active: boolean
  last_sign_in_at: string | null
  created_at: string | null
}

export type AdminSystemOverview = {
  accounts: {
    total: number
    active: number
    disabled: number
    by_role: Record<string, number>
  }
  pipelines: {
    mis_latest: { summary_date: string; generated_at: string } | null
    eis_latest_etl: {
      run_id: string
      status: string
      date_from: string
      date_to: string
      finished_at: string | null
    } | null
  }
  workflows: {
    pending_count: number
    failed_count: number
  }
  schemas: Array<{
    schema: string
    label: string
    healthy: boolean
  }>
  recent_logs: Array<{
    log_id: string
    actor_name?: string | null
    actor_role?: string | null
    module?: string | null
    action?: string | null
    status?: string | null
    description?: string | null
    created_at: string
  }>
}

export type AdminRbacMatrix = {
  roles: Record<string, string[]>
  modules: Record<
    string,
    Array<{
      code: string
      name: string
      description: string
      module: string
    }>
  >
  total_capabilities: number
}

async function request<T>(token: string, path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${apiUrl}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      ...(init?.headers as Record<string, string> | undefined),
    },
  })
  if (!response.ok) {
    let detail = "Permintaan Admin gagal."
    try {
      detail = ((await response.json()) as { detail?: string }).detail ?? detail
    } catch {
      /* ignore */
    }
    throw new ApiError(detail, response.status)
  }
  return (await response.json()) as T
}

export function getAdminSystemOverview(token: string) {
  return request<AdminSystemOverview>(token, "/api/core/admin/overview")
}

export function getAdminRbacMatrix(token: string) {
  return request<AdminRbacMatrix>(token, "/api/core/admin/rbac")
}

export function syncAdminRbacToDb(token: string) {
  return request<{ capabilities_synced: number; role_mappings_synced: number }>(
    token,
    "/api/core/admin/rbac/sync",
    { method: "POST" }
  )
}

export function getAdminUsers(token: string) {
  return request<AdminUserAccount[]>(token, "/api/core/admin/users")
}

export function createAdminUser(
  token: string,
  payload: {
    nama: string
    username: string
    email: string
    password: string
    role: InternalRole
  }
) {
  return request<AdminUserAccount>(token, "/api/core/admin/users", {
    method: "POST",
    body: JSON.stringify(payload),
  })
}

export function updateAdminUser(
  token: string,
  personnelId: string,
  payload: {
    nama?: string
    username?: string
    role?: InternalRole
    is_active?: boolean
    password?: string
  }
) {
  return request<Record<string, unknown>>(token, `/api/core/admin/users/${personnelId}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  })
}
