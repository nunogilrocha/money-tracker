"""Cloudflare Access login check.

Access signs every request it lets through. Verifying that signature here means a
request that did not pass the login is refused, even if it reaches the backend.
"""
import jwt
from fastapi import HTTPException, Request

from config import Settings


class AccessAuth:
    def __init__(self, settings: Settings):
        self.settings = settings
        self.issuer = f"https://{settings.access_team_domain}"
        self.keys = jwt.PyJWKClient(f"{self.issuer}/cdn-cgi/access/certs")

    def current_user(self, request: Request) -> str:
        """Return the logged-in email, or raise 401. Refuses everyone if not configured."""
        s = self.settings
        if s.access_team_domain and s.access_aud:
            return self._verify(request.headers.get("Cf-Access-Jwt-Assertion", ""))
        # Development only: ignored as soon as Access is configured, and never
        # accepted for a request that came through the tunnel.
        if s.dev_user_email and "cf-ray" not in request.headers:
            return s.dev_user_email
        raise HTTPException(401, "Login is not configured")

    def _verify(self, token: str) -> str:
        if not token:
            raise HTTPException(401, "Not logged in")
        try:
            key = self.keys.get_signing_key_from_jwt(token).key
            claims = jwt.decode(
                token, key, algorithms=["RS256"],
                audience=self.settings.access_aud, issuer=self.issuer,
                options={"require": ["exp", "aud", "iss", "email"]},
            )
        except jwt.PyJWKClientConnectionError:
            raise HTTPException(503, "Could not reach the login service")
        except jwt.PyJWTError:
            raise HTTPException(401, "Not logged in")
        return claims["email"]
