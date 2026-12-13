"""Same-origin, redirect-preserving proxy for the independent PStudio Cloud Worker.

The browser talks to /cloud-api on the PStudio origin. This avoids relying on
third-party cookies for the Cloud session while keeping the Worker independent.
"""
from urllib.error import HTTPError, URLError
from urllib.parse import quote
from urllib.request import HTTPRedirectHandler, Request, build_opener

from flask import Response, current_app, jsonify, request


CLOUD_ORIGIN = "https://pstudio-cloud.sabu66641.workers.dev"
DEFAULT_ALLOWED_ORIGINS = {
    "https://pstudio-engine.abrdns.com",
    "https://pstudio.onrender.com",
}
ALLOWED_METHODS = {"GET", "POST", "PUT", "DELETE", "OPTIONS"}
CLOUD_USER_AGENT = "PStudio-Cloud/1.0 (+https://pstudio-engine.abrdns.com)"
FORWARDED_REQUEST_HEADERS = (
    "Accept",
    "Content-Type",
    "Cookie",
    "X-CSRF-Token",
    "Origin",
)
FORWARDED_RESPONSE_HEADERS = (
    "Cache-Control",
    "Content-Type",
    "Location",
    "Retry-After",
    "WWW-Authenticate",
)


class _NoRedirect(HTTPRedirectHandler):
    """Return upstream redirects to the browser instead of following them."""

    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


_OPENER = build_opener(_NoRedirect())


def _open_upstream(upstream_request, timeout):
    try:
        return _OPENER.open(upstream_request, timeout=timeout)
    except HTTPError as upstream_response:
        # HTTPError is also a readable response; preserve OAuth 302/4xx/5xx.
        return upstream_response


def register_cloud_proxy(app):
    """Register a tightly scoped proxy to the configured PStudio Cloud Worker."""

    @app.route(
        "/cloud-api",
        defaults={"proxy_path": ""},
        methods=sorted(ALLOWED_METHODS),
    )
    @app.route(
        "/cloud-api/<path:proxy_path>",
        methods=sorted(ALLOWED_METHODS),
    )
    def pstudio_cloud_proxy(proxy_path):
        if request.method not in ALLOWED_METHODS:
            return jsonify({"error": "METHOD_NOT_ALLOWED"}), 405

        if not proxy_path.startswith("v1/") or ".." in proxy_path.split("/"):
            return jsonify({"error": "NOT_FOUND"}), 404

        configured = current_app.config.get("PSTUDIO_CLOUD_ALLOWED_ORIGINS")
        allowed_origins = (
            set(configured)
            if configured is not None
            else set(DEFAULT_ALLOWED_ORIGINS)
        )
        origin = request.headers.get("Origin", "").strip()
        if origin and origin not in allowed_origins:
            return jsonify({"error": "ORIGIN_NOT_ALLOWED"}), 403

        safe_path = quote(proxy_path, safe="/-._~")
        upstream_url = CLOUD_ORIGIN + "/" + safe_path
        if request.query_string:
            upstream_url += "?" + request.query_string.decode("ascii", errors="strict")

        headers = {}
        for name in FORWARDED_REQUEST_HEADERS:
            value = request.headers.get(name)
            if value:
                headers[name] = value

        # This request originates from PStudio's server, not the user's browser.
        # Identify the application explicitly to avoid urllib's default User-Agent
        # being classified as a non-browser client by workers.dev Browser Integrity.
        headers["User-Agent"] = CLOUD_USER_AGENT

        body = request.get_data(cache=False)
        upstream_request = Request(
            upstream_url,
            data=body if request.method not in {"GET", "OPTIONS"} else None,
            headers=headers,
            method=request.method,
        )

        try:
            upstream_response = _open_upstream(upstream_request, timeout=20)
            try:
                payload = upstream_response.read()
                status = getattr(upstream_response, "status", None) or upstream_response.getcode()
                response_headers = upstream_response.headers
                response = Response(payload, status=status)
                for name in FORWARDED_RESPONSE_HEADERS:
                    value = response_headers.get(name)
                    if value:
                        response.headers[name] = value
                get_all = getattr(response_headers, "get_all", None)
                cookies = get_all("Set-Cookie") if get_all else None
                if cookies:
                    for cookie_value in cookies:
                        response.headers.add("Set-Cookie", cookie_value)
                else:
                    cookie_value = response_headers.get("Set-Cookie")
                    if cookie_value:
                        response.headers.add("Set-Cookie", cookie_value)
                response.headers["Cache-Control"] = "no-store"
                return response
            finally:
                close = getattr(upstream_response, "close", None)
                if close:
                    close()
        except (URLError, TimeoutError, OSError, ValueError):
            current_app.logger.warning("PStudio Cloud upstream unavailable", exc_info=True)
            return jsonify({"error": "CLOUD_UPSTREAM_UNAVAILABLE"}), 502
