from fastapi import APIRouter, Depends

from collaboration import (
    DocumentCreateInput,
    MessageCreateInput,
    create_document,
    create_upload_path,
    document_download_url,
    list_documents,
    list_messages,
    mark_message_read,
    send_message,
)
from core.auth import InternalUser, require_capability
from correspondence import (
    CorrespondenceCreateInput,
    CorrespondenceUpdateInput,
    DispositionCreateInput,
    DispositionUpdateInput,
    archive_correspondence,
    create_correspondence,
    create_disposition,
    get_correspondence,
    list_correspondence,
    list_dispositions,
    update_correspondence,
    update_disposition,
)
from oas import (
    list_activity_logs,
    list_notifications,
    mark_all_notifications_read,
    mark_notification_read,
    unread_count,
)
from workflow import (
    WorkflowCreateInput,
    WorkflowDecisionInput,
    create_workflow,
    decide_workflow,
    fulfill_workflow,
    get_workflow,
    list_workflows,
)
from shifts import (
    ShiftCreateInput,
    ShiftUpdateInput,
    check_in_shift,
    create_shift,
    delete_shift,
    list_shifts,
    update_shift,
)

router = APIRouter(prefix="/api/oas", tags=["OAS"])


# --- Notifications ---
@router.get("/notifications")
async def read_internal_notifications(
    unread: bool | None = None,
    current_user: InternalUser = Depends(require_capability("oas.notifications.view")),
):
    return await list_notifications(current_user, unread=unread)


@router.get("/notifications/unread-count")
async def read_internal_unread_count(
    current_user: InternalUser = Depends(require_capability("oas.notifications.view")),
):
    return {"unread_count": await unread_count(current_user)}


@router.patch("/notifications/{notification_id}/read")
async def read_one_internal_notification(
    notification_id: str,
    current_user: InternalUser = Depends(require_capability("oas.notifications.manage")),
):
    return await mark_notification_read(notification_id, current_user)


@router.post("/notifications/read-all")
async def read_all_internal_notifications(
    current_user: InternalUser = Depends(require_capability("oas.notifications.manage")),
):
    return await mark_all_notifications_read(current_user)


# --- Activity Logs ---
@router.get("/activity-logs")
async def read_internal_activity_logs(
    actor_user_id: str | None = None,
    module: str | None = None,
    action: str | None = None,
    status: str | None = None,
    limit: int = 100,
    _: InternalUser = Depends(require_capability("oas.activity_logs.view")),
):
    return await list_activity_logs(
        actor_user_id=actor_user_id,
        module=module,
        action=action,
        status=status,
        limit=limit,
    )


# --- Messages ---
@router.get("/messages")
async def read_internal_messages(
    current_user: InternalUser = Depends(require_capability("oas.messages.view")),
):
    return await list_messages(current_user)


@router.post("/messages", status_code=201)
async def create_internal_message(
    payload: MessageCreateInput,
    current_user: InternalUser = Depends(require_capability("oas.messages.send")),
):
    return await send_message(payload, current_user)


@router.post("/messages/{message_id}/read")
async def mark_internal_message_read(
    message_id: str,
    current_user: InternalUser = Depends(require_capability("oas.messages.view")),
):
    return await mark_message_read(message_id, current_user)


# --- Documents ---
@router.get("/documents")
async def read_internal_documents(
    status: str | None = None,
    tipe_dokumen: str | None = None,
    current_user: InternalUser = Depends(require_capability("oas.documents.view")),
):
    return await list_documents(current_user, status=status, tipe_dokumen=tipe_dokumen)


@router.post("/documents/upload-path")
async def create_internal_document_upload_path(
    file_name: str,
    file_size: int,
    mime_type: str,
    current_user: InternalUser = Depends(require_capability("oas.documents.manage")),
):
    return await create_upload_path(file_name, file_size, mime_type, current_user)


@router.post("/documents", status_code=201)
async def create_internal_document(
    payload: DocumentCreateInput,
    current_user: InternalUser = Depends(require_capability("oas.documents.manage")),
):
    return await create_document(payload, current_user)


@router.get("/documents/{document_id}/download-url")
async def get_internal_document_download_url(
    document_id: str,
    current_user: InternalUser = Depends(require_capability("oas.documents.view")),
):
    return await document_download_url(document_id, current_user)


# --- Workflows ---
@router.get("/workflows")
async def read_internal_workflows(
    status: str | None = None,
    current_user: InternalUser = Depends(require_capability("oas.workflows.view")),
):
    return await list_workflows(current_user, status=status)


@router.get("/workflows/pending-approvals")
async def read_pending_workflows(
    current_user: InternalUser = Depends(require_capability("oas.workflows.approve")),
):
    return await list_workflows(current_user, status="pending")


@router.get("/workflows/{request_id}")
async def read_internal_workflow(
    request_id: str,
    current_user: InternalUser = Depends(require_capability("oas.workflows.view")),
):
    return await get_workflow(request_id, current_user)


@router.post("/workflows", status_code=201)
async def create_internal_workflow(
    payload: WorkflowCreateInput,
    current_user: InternalUser = Depends(require_capability("oas.workflows.create")),
):
    return await create_workflow(payload, current_user)


@router.post("/workflows/{request_id}/approve")
async def approve_internal_workflow(
    request_id: str,
    payload: WorkflowDecisionInput,
    current_user: InternalUser = Depends(require_capability("oas.workflows.approve")),
):
    return await decide_workflow(request_id, "approve", payload, current_user)


@router.post("/workflows/{request_id}/reject")
async def reject_internal_workflow(
    request_id: str,
    payload: WorkflowDecisionInput,
    current_user: InternalUser = Depends(require_capability("oas.workflows.approve")),
):
    return await decide_workflow(request_id, "reject", payload, current_user)


@router.post("/workflows/{request_id}/fulfill")
async def fulfill_internal_workflow(
    request_id: str,
    payload: WorkflowDecisionInput,
    current_user: InternalUser = Depends(require_capability("tps.warehouse.create")),
):
    return await fulfill_workflow(request_id, payload, current_user)


# --- Correspondence & Dispositions ---
@router.get("/correspondence")
async def read_internal_correspondence(
    tipe: str | None = None,
    status: str | None = None,
    search: str | None = None,
    _: InternalUser = Depends(require_capability("oas.correspondence.view")),
):
    return await list_correspondence(tipe=tipe, status=status, search=search)


@router.get("/correspondence/{correspondence_id}")
async def read_one_internal_correspondence(
    correspondence_id: str,
    _: InternalUser = Depends(require_capability("oas.correspondence.view")),
):
    return await get_correspondence(correspondence_id)


@router.post("/correspondence", status_code=201)
async def add_internal_correspondence(
    payload: CorrespondenceCreateInput,
    current_user: InternalUser = Depends(require_capability("oas.correspondence.create")),
):
    return await create_correspondence(payload, current_user)


@router.patch("/correspondence/{correspondence_id}")
async def edit_internal_correspondence(
    correspondence_id: str,
    payload: CorrespondenceUpdateInput,
    current_user: InternalUser = Depends(require_capability("oas.correspondence.manage")),
):
    return await update_correspondence(correspondence_id, payload, current_user)


@router.post("/correspondence/{correspondence_id}/archive")
async def archive_internal_correspondence(
    correspondence_id: str,
    current_user: InternalUser = Depends(require_capability("oas.correspondence.manage")),
):
    return await archive_correspondence(correspondence_id, current_user)


@router.get("/correspondence/{correspondence_id}/dispositions")
async def read_internal_dispositions(
    correspondence_id: str,
    current_user: InternalUser = Depends(require_capability("oas.correspondence.view")),
):
    return await list_dispositions(correspondence_id, current_user)


@router.post("/correspondence/{correspondence_id}/dispositions", status_code=201)
async def add_internal_disposition(
    correspondence_id: str,
    payload: DispositionCreateInput,
    current_user: InternalUser = Depends(require_capability("oas.correspondence.manage")),
):
    return await create_disposition(correspondence_id, payload, current_user)


@router.patch("/dispositions/{disposition_id}")
async def edit_internal_disposition(
    disposition_id: str,
    payload: DispositionUpdateInput,
    current_user: InternalUser = Depends(require_capability("oas.correspondence.disposition")),
):
    return await update_disposition(disposition_id, payload, current_user)


# --- Staff Shifts & Attendance ---
@router.get("/shifts")
async def read_internal_shifts(
    date_from: str | None = None,
    date_to: str | None = None,
    personnel_id: str | None = None,
    status: str | None = None,
    current_user: InternalUser = Depends(require_capability("oas.shifts.view")),
):
    return await list_shifts(current_user, date_from, date_to, personnel_id, status)


@router.post("/shifts", status_code=201)
async def add_internal_shift(
    payload: ShiftCreateInput,
    current_user: InternalUser = Depends(require_capability("oas.shifts.manage")),
):
    return await create_shift(payload, current_user)


@router.patch("/shifts/{shift_id}")
async def edit_internal_shift(
    shift_id: str,
    payload: ShiftUpdateInput,
    current_user: InternalUser = Depends(require_capability("oas.shifts.manage")),
):
    return await update_shift(shift_id, payload, current_user)


@router.post("/shifts/{shift_id}/check-in")
async def checkin_internal_shift(
    shift_id: str,
    current_user: InternalUser = Depends(require_capability("oas.shifts.view")),
):
    return await check_in_shift(shift_id, current_user)


@router.delete("/shifts/{shift_id}")
async def remove_internal_shift(
    shift_id: str,
    current_user: InternalUser = Depends(require_capability("oas.shifts.manage")),
):
    return await delete_shift(shift_id, current_user)
