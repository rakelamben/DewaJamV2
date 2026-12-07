from fastapi import APIRouter, Depends

from core.auth import InternalUser, require_capability
from knowledge import (
    AttachmentCreateInput,
    CategoryInput,
    KnowledgeInput,
    KnowledgeLifecycleInput,
    KnowledgeUpdateInput,
    add_bookmark,
    archive_knowledge,
    attachment_download_url,
    create_attachment,
    create_attachment_upload_path,
    create_category,
    create_knowledge,
    delete_attachment,
    delete_category,
    delete_knowledge,
    get_knowledge,
    get_version,
    list_attachments,
    list_bookmarks,
    list_categories,
    list_knowledge,
    list_versions,
    publish_knowledge,
    remove_bookmark,
    restore_knowledge,
    restore_version,
    search_knowledge,
    update_category,
    update_knowledge,
)

router = APIRouter(prefix="/api/kms", tags=["KMS"])


@router.get("/categories")
async def read_knowledge_categories(
    _: InternalUser = Depends(require_capability("kms.view")),
):
    return await list_categories()


@router.post("/categories", status_code=201)
async def add_knowledge_category(
    payload: CategoryInput,
    current_user: InternalUser = Depends(require_capability("kms.manage")),
):
    return await create_category(payload, current_user)


@router.patch("/categories/{category_id}")
async def edit_knowledge_category(
    category_id: str,
    payload: CategoryInput,
    current_user: InternalUser = Depends(require_capability("kms.manage")),
):
    return await update_category(category_id, payload, current_user)


@router.delete("/categories/{category_id}")
async def remove_knowledge_category(
    category_id: str,
    current_user: InternalUser = Depends(require_capability("kms.manage")),
):
    return await delete_category(category_id, current_user)


@router.get("/search")
async def search_internal_knowledge(
    q: str,
    knowledge_type: str | None = None,
    category_id: str | None = None,
    current_user: InternalUser = Depends(require_capability("kms.view")),
):
    return await search_knowledge(
        current_user, q, knowledge_type=knowledge_type, category_id=category_id
    )


@router.get("/bookmarks")
async def read_knowledge_bookmarks(
    current_user: InternalUser = Depends(require_capability("kms.bookmark")),
):
    return await list_bookmarks(current_user)


@router.get("/manage")
async def read_manage_knowledge(
    knowledge_type: str | None = None,
    category_id: str | None = None,
    status: str | None = None,
    search: str | None = None,
    current_user: InternalUser = Depends(require_capability("kms.manage")),
):
    types = (
        [knowledge_type]
        if knowledge_type
        else ["policy", "faq", "article", "video", "case_study"]
    )
    results: list[dict] = []
    for item_type in types:
        results.extend(
            await list_knowledge(
                item_type,
                current_user,
                category_id=category_id,
                status=status,
                search=search,
            )
        )
    return sorted(results, key=lambda item: str(item.get("updated_at") or ""), reverse=True)


@router.get("/attachments/{attachment_id}/download-url")
async def get_knowledge_attachment_download_url(
    attachment_id: str,
    current_user: InternalUser = Depends(require_capability("kms.view")),
):
    return await attachment_download_url(attachment_id, current_user)


@router.delete("/attachments/{attachment_id}")
async def remove_knowledge_attachment(
    attachment_id: str,
    current_user: InternalUser = Depends(require_capability("kms.manage")),
):
    return await delete_attachment(attachment_id, current_user)


@router.get("/{knowledge_type}")
async def read_knowledge_list(
    knowledge_type: str,
    category_id: str | None = None,
    published: bool | None = None,
    search: str | None = None,
    current_user: InternalUser = Depends(require_capability("kms.view")),
):
    return await list_knowledge(
        knowledge_type,
        current_user,
        category_id=category_id,
        published=published,
        search=search,
    )


@router.post("/{knowledge_type}", status_code=201)
async def add_knowledge_item(
    knowledge_type: str,
    payload: KnowledgeInput,
    current_user: InternalUser = Depends(require_capability("kms.manage")),
):
    return await create_knowledge(knowledge_type, payload, current_user)


@router.get("/{knowledge_type}/{item_id}")
async def read_knowledge_item(
    knowledge_type: str,
    item_id: str,
    current_user: InternalUser = Depends(require_capability("kms.view")),
):
    return await get_knowledge(knowledge_type, item_id, current_user)


@router.patch("/{knowledge_type}/{item_id}")
async def edit_knowledge_item(
    knowledge_type: str,
    item_id: str,
    payload: KnowledgeUpdateInput,
    current_user: InternalUser = Depends(require_capability("kms.manage")),
):
    return await update_knowledge(knowledge_type, item_id, payload, current_user)


@router.delete("/{knowledge_type}/{item_id}")
async def remove_knowledge_item(
    knowledge_type: str,
    item_id: str,
    current_user: InternalUser = Depends(require_capability("kms.manage")),
):
    return await delete_knowledge(knowledge_type, item_id, current_user)


@router.post("/{knowledge_type}/{item_id}/publish")
async def publish_internal_knowledge(
    knowledge_type: str,
    item_id: str,
    payload: KnowledgeLifecycleInput,
    current_user: InternalUser = Depends(require_capability("kms.manage")),
):
    return await publish_knowledge(knowledge_type, item_id, payload, current_user)


@router.post("/{knowledge_type}/{item_id}/archive")
async def archive_internal_knowledge(
    knowledge_type: str,
    item_id: str,
    payload: KnowledgeLifecycleInput,
    current_user: InternalUser = Depends(require_capability("kms.manage")),
):
    return await archive_knowledge(knowledge_type, item_id, payload, current_user)


@router.post("/{knowledge_type}/{item_id}/restore")
async def restore_internal_knowledge(
    knowledge_type: str,
    item_id: str,
    current_user: InternalUser = Depends(require_capability("kms.manage")),
):
    return await restore_knowledge(knowledge_type, item_id, current_user)


@router.get("/{knowledge_type}/{item_id}/versions")
async def read_knowledge_versions(
    knowledge_type: str,
    item_id: str,
    _: InternalUser = Depends(require_capability("kms.manage")),
):
    return await list_versions(knowledge_type, item_id)


@router.get("/{knowledge_type}/{item_id}/versions/{version_id}")
async def read_knowledge_version(
    knowledge_type: str,
    item_id: str,
    version_id: str,
    _: InternalUser = Depends(require_capability("kms.manage")),
):
    return await get_version(knowledge_type, item_id, version_id)


@router.post("/{knowledge_type}/{item_id}/versions/{version_id}/restore")
async def restore_knowledge_version(
    knowledge_type: str,
    item_id: str,
    version_id: str,
    current_user: InternalUser = Depends(require_capability("kms.manage")),
):
    return await restore_version(knowledge_type, item_id, version_id, current_user)


@router.post("/{knowledge_type}/{item_id}/attachments/upload-path")
async def create_knowledge_attachment_upload_path(
    knowledge_type: str,
    item_id: str,
    file_name: str,
    file_size: int,
    mime_type: str,
    current_user: InternalUser = Depends(require_capability("kms.manage")),
):
    return await create_attachment_upload_path(
        knowledge_type, item_id, file_name, file_size, mime_type, current_user
    )


@router.get("/{knowledge_type}/{item_id}/attachments")
async def read_knowledge_attachments(
    knowledge_type: str,
    item_id: str,
    current_user: InternalUser = Depends(require_capability("kms.view")),
):
    return await list_attachments(knowledge_type, item_id, current_user)


@router.post("/{knowledge_type}/{item_id}/attachments", status_code=201)
async def add_knowledge_attachment(
    knowledge_type: str,
    item_id: str,
    payload: AttachmentCreateInput,
    current_user: InternalUser = Depends(require_capability("kms.manage")),
):
    return await create_attachment(knowledge_type, item_id, payload, current_user)


@router.post("/{knowledge_type}/{item_id}/bookmark", status_code=201)
async def bookmark_knowledge_item(
    knowledge_type: str,
    item_id: str,
    current_user: InternalUser = Depends(require_capability("kms.bookmark")),
):
    return await add_bookmark(knowledge_type, item_id, current_user)


@router.delete("/{knowledge_type}/{item_id}/bookmark")
async def unbookmark_knowledge_item(
    knowledge_type: str,
    item_id: str,
    current_user: InternalUser = Depends(require_capability("kms.bookmark")),
):
    return await remove_bookmark(knowledge_type, item_id, current_user)
