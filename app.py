from contextlib import asynccontextmanager
from html import escape
from pathlib import Path

from fastapi import APIRouter, Depends, FastAPI, HTTPException
from fastapi.responses import FileResponse, HTMLResponse, JSONResponse

from accounts import accounts_router
from auth import AccessAuth
from categories import categories_router
from config import ROOT, Settings, load_settings
from database import prepare
from movements import movements_router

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

    api.include_router(accounts_router(settings, auth))
    api.include_router(categories_router(settings))
    api.include_router(movements_router(settings, auth))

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
            # Asset names change with their content; everything else is checked every time.
            fixed = path.startswith("assets/")
            return FileResponse(files[path], headers={
                "Cache-Control": "private, max-age=31536000, immutable" if fixed else "no-cache"})
        if path.startswith(("assets/", "public/")) or "index.html" not in files:
            raise HTTPException(404, "Not found")
        # Always revalidate the page, so phones pick up new versions.
        page = files["index.html"].read_text().replace("%APP_NAME%", escape(settings.app_name))
        return HTMLResponse(page, headers={"Cache-Control": "no-cache"})

    return app


app = create_app(load_settings())
