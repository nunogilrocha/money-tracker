from contextlib import asynccontextmanager
from html import escape
from pathlib import Path

from fastapi import APIRouter, Depends, FastAPI, HTTPException
from fastapi.responses import FileResponse, HTMLResponse, JSONResponse

from auth import AccessAuth
from config import ROOT, Settings, load_settings
from database import connect, prepare
from movements import ACCOUNT_BALANCES, expenses_router

DIST = ROOT / "frontend" / "dist"


def create_app(settings: Settings, dist: Path = DIST) -> FastAPI:
    @asynccontextmanager
    async def lifespan(_: FastAPI):
        prepare(settings.db_file, settings.seed_file)
        yield

    # The API docs are off because they would not sit behind the login check.
    app = FastAPI(lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)
    auth = AccessAuth(settings)
    current_user = auth.current_user
    api = APIRouter(prefix="/api", dependencies=[Depends(current_user)])

    @api.get("/me")
    def me(email: str = Depends(current_user)):
        return {"email": email, "app_name": settings.app_name}

    @api.get("/accounts")
    def accounts():
        with connect(settings.db_file) as db:
            rows = db.execute(ACCOUNT_BALANCES).fetchall()
        return [dict(r) for r in rows]

    @api.get("/categories")
    def categories():
        with connect(settings.db_file) as db:
            rows = db.execute(
                "SELECT id, name, kind, group_name FROM categories "
                "WHERE hidden = 0 ORDER BY kind, position, id"
            ).fetchall()
        return [dict(r) for r in rows]

    api.include_router(expenses_router(settings, auth))

    @api.api_route("/{path:path}", methods=["GET", "POST", "PUT", "PATCH", "DELETE"])
    def unknown_endpoint(path: str):
        raise HTTPException(404, "Not found")

    app.include_router(api)

    # Phones fetch the manifest and icons without the login cookie when installing,
    # so /public/ is the one path that Cloudflare Access lets through.
    @app.get("/public/manifest.webmanifest")
    def manifest():
        return JSONResponse(
            {
                "id": "/",
                "name": settings.app_name,
                "short_name": settings.app_name,
                "lang": "pt-PT",
                "start_url": "/",
                "scope": "/",
                "display": "standalone",
                "background_color": "#f3f5f1",
                "theme_color": "#12372f",
                "icons": [
                    {"src": "/public/icon-192.png", "sizes": "192x192", "type": "image/png"},
                    {"src": "/public/icon-512.png", "sizes": "512x512", "type": "image/png"},
                    {"src": "/public/icon-maskable-512.png", "sizes": "512x512",
                     "type": "image/png", "purpose": "maskable"},
                ],
            },
            media_type="application/manifest+json",
        )

    @app.get("/{path:path}")
    def frontend(path: str):
        # The path comes from the URL: only match it against files known to be in dist.
        root = dist.resolve()
        files = {p.relative_to(root).as_posix(): p for p in root.rglob("*") if p.is_file()}
        if path in files and path != "index.html":
            return FileResponse(files[path])
        if path.startswith(("assets/", "public/")) or "index.html" not in files:
            raise HTTPException(404, "Not found")
        # Always revalidate the page, so phones pick up new versions.
        page = files["index.html"].read_text().replace("%APP_NAME%", escape(settings.app_name))
        return HTMLResponse(page, headers={"Cache-Control": "no-cache"})

    return app


app = create_app(load_settings())
