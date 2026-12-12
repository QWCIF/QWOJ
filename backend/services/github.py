"""GitHub REST 客户端：题库读取、repository_dispatch、Actions run/artifact。"""


import base64
import io
import zipfile
from urllib.parse import quote

import requests


class GitHubError(Exception):
    def __init__(self, message: str, status: int = 0):
        super().__init__(message)
        self.message = message
        self.status = status


def _error_message(response: requests.Response) -> str:
    try:
        payload = response.json()
    except ValueError:
        payload = None
    if isinstance(payload, dict):
        message = payload.get("message")
        if message:
            return f"{response.status_code} {message}"
    return f"{response.status_code} {response.text[:200]}"


class GitHubClient:
    def __init__(self, token: str = "", api: str = "https://api.github.com", timeout: int = 30):
        self.api = api.rstrip("/")
        self.timeout = timeout
        self.session = requests.Session()
        self.session.headers.update(
            {
                "Accept": "application/vnd.github+json",
                "X-GitHub-Api-Version": "2022-11-28",
                "User-Agent": "qwoj-backend",
            }
        )
        if token:
            self.session.headers["Authorization"] = "Bearer " + token

    # ---------- 通用 ----------
    def _request(self, method: str, url: str, **kwargs) -> requests.Response:
        kwargs.setdefault("timeout", self.timeout)
        try:
            response = self.session.request(method, url, **kwargs)
        except requests.RequestException as exc:
            raise GitHubError(f"连接 GitHub 失败: {exc}", 0) from exc
        if response.status_code >= 400:
            raise GitHubError(_error_message(response), response.status_code)
        return response

    # ---------- 题库 ----------
    def contents(self, repo: str, path: str = "", ref: str | None = None):
        url = f"{self.api}/repos/{repo}/contents/{quote(path)}"
        params = {"ref": ref} if ref else None
        response = self._request("GET", url, params=params)
        return response.json()

    def file_text(self, repo: str, path: str, ref: str | None = None) -> str:
        data = self.contents(repo, path, ref)
        if not isinstance(data, dict) or data.get("type") != "file":
            raise GitHubError(f"不是文件: {path}", 404)
        content = data.get("content") or ""
        try:
            return base64.b64decode(content).decode("utf-8", errors="replace")
        except (ValueError, TypeError) as exc:
            raise GitHubError(f"无法解码文件: {path}", 500) from exc

    # ---------- 评测 ----------
    def dispatch(self, repo: str, client_payload: dict, event_type: str = "judge") -> None:
        url = f"{self.api}/repos/{repo}/dispatches"
        self._request("POST", url, json={"event_type": event_type, "client_payload": client_payload})

    def list_dispatch_runs(self, repo: str, per_page: int = 100, max_pages: int = 3) -> list[dict]:
        runs: list[dict] = []
        for page in range(1, max_pages + 1):
            url = f"{self.api}/repos/{repo}/actions/runs"
            response = self._request(
                "GET",
                url,
                params={
                    "event": "repository_dispatch",
                    "per_page": per_page,
                    "page": page,
                },
            )
            batch = response.json().get("workflow_runs", [])
            runs.extend(batch)
            if len(batch) < per_page:
                break
        return runs

    def get_run(self, repo: str, run_id: str) -> dict:
        url = f"{self.api}/repos/{repo}/actions/runs/{run_id}"
        return self._request("GET", url).json()

    def list_artifacts(self, repo: str, run_id: str) -> list[dict]:
        url = f"{self.api}/repos/{repo}/actions/runs/{run_id}/artifacts"
        return self._request("GET", url).json().get("artifacts", [])

    def download_artifact(self, repo: str, artifact_id: int | str) -> bytes:
        url = f"{self.api}/repos/{repo}/actions/artifacts/{artifact_id}/zip"
        return self._request("GET", url, allow_redirects=True).content


def read_result_from_zip(raw: bytes) -> dict:
    import json

    try:
        with zipfile.ZipFile(io.BytesIO(raw)) as archive:
            matches = [
                name
                for name in archive.namelist()
                if name == "result.json" or name.endswith("/result.json")
            ]
            if len(matches) != 1:
                raise GitHubError("artifact 中 result.json 缺失或不唯一", 404)
            text = archive.read(matches[0]).decode("utf-8")
    except (zipfile.BadZipFile, UnicodeDecodeError) as exc:
        raise GitHubError("artifact ZIP 损坏或编码无效", 422) from exc
    try:
        payload = json.loads(text)
    except ValueError as exc:
        raise GitHubError("result.json 不是合法 JSON", 422) from exc
    if not isinstance(payload, dict):
        raise GitHubError("result.json 顶层必须是对象", 422)
    return payload
