from typing import List
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, desc
from app.database.session import get_db
from app.api.auth import current_account
from app.models.account import Account
from app.models.annotation import Annotation, Bookmark
from app.schemas.annotation import (
    AnnotationCreate, AnnotationUpdate, AnnotationResponse,
    BookmarkCreate, BookmarkResponse
)

router = APIRouter(tags=["Annotations"])

# ----------------- Annotations -----------------

@router.get("/api/documents/{document_id}/annotations", response_model=List[AnnotationResponse])
async def get_annotations(document_id: str, db: AsyncSession = Depends(get_db)):
    stmt = select(Annotation).where(Annotation.document_id == document_id).order_by(Annotation.page_number)
    res = await db.execute(stmt)
    return res.scalars().all()

@router.post("/api/documents/{document_id}/annotations", response_model=AnnotationResponse, status_code=status.HTTP_201_CREATED)
async def create_annotation(
    document_id: str,
    payload: AnnotationCreate,
    account: Account = Depends(current_account),
    db: AsyncSession = Depends(get_db)
):
    annotation = Annotation(
        document_id=document_id,
        user_id=account.id,
        page_number=payload.page_number,
        annotation_type=payload.annotation_type,
        color=payload.color,
        selected_text=payload.selected_text,
        bounding_box=payload.bounding_box,
        annotation_content=payload.annotation_content
    )
    db.add(annotation)
    await db.commit()
    await db.refresh(annotation)
    return annotation

@router.patch("/api/annotations/{annotation_id}", response_model=AnnotationResponse)
async def update_annotation(
    annotation_id: str,
    payload: AnnotationUpdate,
    db: AsyncSession = Depends(get_db)
):
    stmt = select(Annotation).where(Annotation.id == annotation_id)
    res = await db.execute(stmt)
    annotation = res.scalar_one_or_none()
    if not annotation:
        raise HTTPException(status_code=404, detail="Annotation not found")

    if payload.color is not None:
        annotation.color = payload.color
    if payload.annotation_content is not None:
        annotation.annotation_content = payload.annotation_content

    await db.commit()
    await db.refresh(annotation)
    return annotation

@router.delete("/api/annotations/{annotation_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_annotation(annotation_id: str, db: AsyncSession = Depends(get_db)):
    stmt = select(Annotation).where(Annotation.id == annotation_id)
    res = await db.execute(stmt)
    annotation = res.scalar_one_or_none()
    if not annotation:
        raise HTTPException(status_code=404, detail="Annotation not found")

    await db.delete(annotation)
    await db.commit()
    return None

# ----------------- Bookmarks -----------------

@router.get("/api/documents/{document_id}/bookmarks", response_model=List[BookmarkResponse])
async def get_bookmarks(document_id: str, db: AsyncSession = Depends(get_db)):
    stmt = select(Bookmark).where(Bookmark.document_id == document_id).order_by(Bookmark.page_number)
    res = await db.execute(stmt)
    return res.scalars().all()

@router.post("/api/documents/{document_id}/bookmarks", response_model=BookmarkResponse, status_code=status.HTTP_201_CREATED)
async def create_bookmark(
    document_id: str,
    payload: BookmarkCreate,
    account: Account = Depends(current_account),
    db: AsyncSession = Depends(get_db)
):
    bookmark = Bookmark(
        document_id=document_id,
        user_id=account.id,
        page_number=payload.page_number,
        title=payload.title
    )
    db.add(bookmark)
    await db.commit()
    await db.refresh(bookmark)
    return bookmark

@router.delete("/api/bookmarks/{bookmark_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_bookmark(bookmark_id: str, db: AsyncSession = Depends(get_db)):
    stmt = select(Bookmark).where(Bookmark.id == bookmark_id)
    res = await db.execute(stmt)
    bookmark = res.scalar_one_or_none()
    if not bookmark:
        raise HTTPException(status_code=404, detail="Bookmark not found")

    await db.delete(bookmark)
    await db.commit()
    return None
