import unittest
from unittest.mock import patch

from flask import Flask

import pstudio_cloud_proxy


class FakeHeaders(dict):
    def __init__(self, *args, cookies=None, **kwargs):
        super().__init__(*args, **kwargs)
        self.cookies = cookies or []

    def get_all(self, name):
        return self.cookies if name.lower() == "set-cookie" else None


class FakeUpstreamResponse:
    def __init__(self, status=200, headers=None, body=b"{}"):
        self.status = status
        self.headers = headers or FakeHeaders()
        self.body = body
        self.closed = False

    def read(self):
        return self.body

    def getcode(self):
        return self.status

    def close(self):
        self.closed = True


class PStudioCloudProxyTests(unittest.TestCase):
    def setUp(self):
        self.app = Flask(__name__)
        self.app.config["TESTING"] = True
        pstudio_cloud_proxy.register_cloud_proxy(self.app)
        self.client = self.app.test_client()

    def test_proxies_api_cookie_and_csrf_same_origin(self):
        upstream = FakeUpstreamResponse(
            headers=FakeHeaders(
                {"Content-Type": "application/json"},
                cookies=["ps_session=opaque; Path=/; HttpOnly; Secure; SameSite=Lax"],
            )
        )
        self.client.set_cookie("ps_session", "opaque")
        with patch("pstudio_cloud_proxy._open_upstream", return_value=upstream) as opened:
            response = self.client.post(
                "/cloud-api/v1/auth/oauth/exchange?source=account",
                json={"code": "one-time-code"},
                headers={
                    "Origin": "https://pstudio-engine.abrdns.com",
                    "X-CSRF-Token": "csrf-value",
                },
            )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.get_json(), {})
        self.assertIn("ps_session=opaque", response.headers.get("Set-Cookie", ""))
        sent = opened.call_args.args[0]
        self.assertEqual(sent.full_url, pstudio_cloud_proxy.CLOUD_ORIGIN + "/v1/auth/oauth/exchange?source=account")
        self.assertEqual(sent.get_header("Cookie"), "ps_session=opaque")
        self.assertEqual(sent.get_header("X-csrf-token"), "csrf-value")
        self.assertEqual(sent.get_header("Origin"), "https://pstudio-engine.abrdns.com")
        self.assertTrue(upstream.closed)

    def test_forwards_browser_user_agent_for_oauth_navigation(self):
        browser_user_agent = (
            "Mozilla/5.0 (Linux; Android 9; SO-01K) "
            "AppleWebKit/537.36 (KHTML, like Gecko) "
            "Chrome/138.0.0.0 Mobile Safari/537.36"
        )
        upstream = FakeUpstreamResponse(
            status=302,
            headers=FakeHeaders(
                {"Location": "https://github.com/login/oauth/authorize"}
            ),
            body=b"",
        )
        with patch("pstudio_cloud_proxy._open_upstream", return_value=upstream) as opened:
            response = self.client.get(
                "/cloud-api/v1/auth/oauth/github?return_to=https%3A%2F%2Fpstudio-engine.abrdns.com",
                headers={
                    "User-Agent": browser_user_agent,
                    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
                    "Accept-Language": "ja,en-US;q=0.9,en;q=0.8",
                    "Referer": "https://pstudio-engine.abrdns.com/",
                    "Sec-CH-UA": '"Chromium";v="138", "Google Chrome";v="138", "Not-A.Brand";v="99"',
                    "Sec-CH-UA-Mobile": "?1",
                    "Sec-CH-UA-Platform": '"Android"',
                    "Sec-Fetch-Dest": "document",
                    "Sec-Fetch-Mode": "navigate",
                    "Sec-Fetch-Site": "same-origin",
                    "Upgrade-Insecure-Requests": "1",
                },
            )

        self.assertEqual(response.status_code, 302)
        sent = opened.call_args.args[0]
        self.assertEqual(sent.get_header("User-agent"), browser_user_agent)
        self.assertEqual(
            sent.get_header("Accept"),
            "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        )
        self.assertEqual(
            sent.get_header("Accept-language"),
            "ja,en-US;q=0.9,en;q=0.8",
        )
        self.assertEqual(sent.get_header("Referer"), "https://pstudio-engine.abrdns.com/")
        self.assertEqual(sent.get_header("Sec-ch-ua-mobile"), "?1")
        self.assertEqual(sent.get_header("Sec-ch-ua-platform"), '"Android"')
        self.assertEqual(sent.get_header("Sec-fetch-dest"), "document")
        self.assertEqual(sent.get_header("Sec-fetch-mode"), "navigate")
        self.assertEqual(sent.get_header("Sec-fetch-site"), "same-origin")
        self.assertEqual(sent.get_header("Upgrade-insecure-requests"), "1")

    def test_preserves_oauth_redirect_instead_of_following_it(self):
        upstream = FakeUpstreamResponse(
            status=302,
            headers=FakeHeaders({"Location": "https://github.com/login/oauth/authorize"}),
            body=b"",
        )
        with patch("pstudio_cloud_proxy._open_upstream", return_value=upstream):
            response = self.client.get(
                "/cloud-api/v1/auth/oauth/github?return_to=https%3A%2F%2Fpstudio-engine.abrdns.com"
            )

        self.assertEqual(response.status_code, 302)
        self.assertEqual(
            response.headers.get("Location"),
            "https://github.com/login/oauth/authorize",
        )

    def test_proxies_provider_callback_without_exposing_worker_redirect(self):
        upstream = FakeUpstreamResponse(
            status=302,
            headers=FakeHeaders({"Location": "https://pstudio-engine.abrdns.com/?pstudio_oauth=exchange#pstudio_oauth_code=opaque"}),
            body=b"",
        )
        with patch("pstudio_cloud_proxy._open_upstream", return_value=upstream) as opened:
            response = self.client.get(
                "/cloud-api/v1/auth/oauth/github/callback?code=provider-code&state=opaque-state"
            )

        self.assertEqual(response.status_code, 302)
        self.assertEqual(response.headers.get("Location"), "https://pstudio-engine.abrdns.com/?pstudio_oauth=exchange#pstudio_oauth_code=opaque")
        sent = opened.call_args.args[0]
        self.assertEqual(sent.full_url, pstudio_cloud_proxy.CLOUD_ORIGIN + "/v1/auth/oauth/github/callback?code=provider-code&state=opaque-state")

    def test_rejects_unapproved_browser_origin(self):
        with patch("pstudio_cloud_proxy._open_upstream") as opened:
            response = self.client.post(
                "/cloud-api/v1/auth/oauth/exchange",
                json={"code": "one-time-code"},
                headers={"Origin": "https://attacker.example"},
            )

        self.assertEqual(response.status_code, 403)
        self.assertEqual(response.get_json()["error"], "ORIGIN_NOT_ALLOWED")
        opened.assert_not_called()

    def test_rejects_paths_outside_versioned_api(self):
        with patch("pstudio_cloud_proxy._open_upstream") as opened:
            response = self.client.get("/cloud-api/health")

        self.assertEqual(response.status_code, 404)
        opened.assert_not_called()


if __name__ == "__main__":
    unittest.main()
