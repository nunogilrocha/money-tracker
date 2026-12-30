"""Editing categories. Past movements always keep their category or follow a merge."""
import sqlite3
from typing import Annotated, Literal

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, StringConstraints

from config import Settings
from database import connect, fold

Name = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=40)]

CATEGORIES = """
    SELECT c.id, c.name, c.kind, c.group_name, c.hidden,
           (SELECT COUNT(*) FROM movements m WHERE m.category_id = c.id) AS used
    FROM categories c ORDER BY c.kind, c.position, c.id
"""


class CategoryUpdate(BaseModel):
    name: Name
    group_name: Name
    hidden: bool = False


class CategoryCreate(BaseModel):
    kind: Literal["expense", "income"]
    name: Name
    group_name: Name


class GroupRename(BaseModel):
    kind: Literal["expense", "income"]
    name: str
    new_name: Name


class Merge(BaseModel):
    into_id: int


class Order(BaseModel):
    ids: list[int]


def _get(db: sqlite3.Connection, category_id: int) -> sqlite3.Row:
    row = db.execute("SELECT * FROM categories WHERE id = ?", (category_id,)).fetchone()
    if not row:
        raise HTTPException(404, "Category not found")
    return row


def _check_name(db: sqlite3.Connection, kind: str, name: str, own_id: int | None = None) -> None:
    for row in db.execute("SELECT id, name FROM categories WHERE kind = ?", (kind,)):
        if row["id"] != own_id and fold(row["name"]) == fold(name):
            raise HTTPException(409, "name_taken")


def _keep_one_visible(db: sqlite3.Connection, category: sqlite3.Row) -> None:
    if not db.execute(
        "SELECT 1 FROM categories WHERE kind = ? AND hidden = 0 AND id <> ?",
        (category["kind"], category["id"]),
    ).fetchone():
        raise HTTPException(409, "last_one")


def categories_router(settings: Settings) -> APIRouter:
    router = APIRouter(prefix="/categories")

    @router.get("")
    def list_categories():
        with connect(settings.db_file) as db:
            rows = db.execute(CATEGORIES).fetchall()
        return [{**dict(r), "hidden": bool(r["hidden"])} for r in rows]

    @router.post("", status_code=201)
    def create_category(body: CategoryCreate):
        with connect(settings.db_file) as db:
            _check_name(db, body.kind, body.name)
            created = db.execute(
                "INSERT INTO categories (name, kind, group_name, position) VALUES (?, ?, ?, "
                "(SELECT COALESCE(MAX(position), -1) + 1 FROM categories WHERE kind = ?))",
                (body.name, body.kind, body.group_name, body.kind),
            )
            return {"id": created.lastrowid}

    @router.put("/order", status_code=204)
    def order_categories(body: Order):
        with connect(settings.db_file) as db:
            for position, category_id in enumerate(body.ids):
                db.execute("UPDATE categories SET position = ? WHERE id = ?", (position, category_id))

    @router.put("/group", status_code=204)
    def rename_group(body: GroupRename):
        """A group is only a name shared by its categories, so all of them change."""
        with connect(settings.db_file) as db:
            groups = {r[0] for r in db.execute(
                "SELECT DISTINCT group_name FROM categories WHERE kind = ?", (body.kind,))}
            if body.name not in groups:
                raise HTTPException(404, "Group not found")
            if fold(body.new_name) in {fold(g) for g in groups - {body.name}}:
                raise HTTPException(409, "name_taken")
            db.execute("UPDATE categories SET group_name = ? WHERE kind = ? AND group_name = ?",
                       (body.new_name, body.kind, body.name))

    @router.put("/{category_id}", status_code=204)
    def update_category(category_id: int, body: CategoryUpdate):
        with connect(settings.db_file) as db:
            category = _get(db, category_id)
            _check_name(db, category["kind"], body.name, category_id)
            if body.hidden:
                _keep_one_visible(db, category)
            db.execute(
                "UPDATE categories SET name = ?, group_name = ?, hidden = ? WHERE id = ?",
                (body.name, body.group_name, body.hidden, category_id),
            )

    @router.post("/{category_id}/merge", status_code=204)
    def merge_category(category_id: int, body: Merge):
        """Move every movement to another category, then remove this one."""
        with connect(settings.db_file) as db:
            category, target = _get(db, category_id), _get(db, body.into_id)
            if category["id"] == target["id"] or category["kind"] != target["kind"]:
                raise HTTPException(422, "These categories cannot be merged")
            if target["hidden"]:
                _keep_one_visible(db, category)
            db.execute("UPDATE movements SET category_id = ? WHERE category_id = ?",
                       (target["id"], category["id"]))
            db.execute("DELETE FROM categories WHERE id = ?", (category["id"],))

    @router.delete("/{category_id}", status_code=204)
    def delete_category(category_id: int):
        with connect(settings.db_file) as db:
            category = _get(db, category_id)
            if db.execute("SELECT 1 FROM movements WHERE category_id = ?", (category_id,)).fetchone():
                raise HTTPException(409, "in_use")
            _keep_one_visible(db, category)
            db.execute("DELETE FROM categories WHERE id = ?", (category_id,))

    return router
