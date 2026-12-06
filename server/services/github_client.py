import base64
import io
import zipfile
from urllib.parse import quote

import requests


class GitHubError(Exception):
    def __init__(self, message, status=0):
        super().__init__(message)
        self.message = message
        self.status = status


class GitHubClient:
    def __init__(self, token, api="https://api.github.com"):
        self.session = requests.Session()
        self.session.headers.update({
            "Accept": "application/vnd.github+json",
            "X-GitHub-Api-Version": "2022-11-28",
            "User-Agent": "qwoj-server",
        })
        if token:
            self.session.headers["Authorization"] = "Bearer " + token
        self.api = api.rstrip("/")

    def _request(self, method, url, **kwargs):
        kwargs.setdefault("timeout", 30)
        try:
            resp = self.session.request(method, url, **kwargs)
        except requests.RequestException as exc:
            raise GitHubError("连接 GitHub 失败: " + str(exc), 0)
        if resp.status_code >= 400:
            raise GitHubError(str(resp.status_code) + " " + resp.text[:300], resp.status_code)
        return resp

    def dispatch(self, repo, payload):
        self._request("POST", self.api + "/repos/" + repo + "/dispatches", json=payload)

    def list_runs(self, repo, per_page=100, max_pages=10):
        """Fetch recent dispatch runs across pages instead of silently missing busy contests."""
        runs = []
        for page in range(1, max_pages + 1):
            resp = self._request(
                "GET", self.api + "/repos/" + repo + "/actions/runs",
                params={"event": "repository_dispatch", "per_page": per_page, "page": page},
            )
            batch = resp.json().get("workflow_runs", [])
            runs.extend(batch)
            if len(batch) < per_page:
                break
        return runs

    def get_run(self, repo, run_id):
        resp = self._request("GET", self.api + "/repos/" + repo + "/actions/runs/" + str(run_id))
        return resp.json()

    def list_artifacts(self, repo, run_id):
        resp = self._request(
            "GET", self.api + "/repos/" + repo + "/actions/runs/" + str(run_id) + "/artifacts"
        )
        return resp.json().get("artifacts", [])

    def download_artifact(self, repo, artifact_id):
        resp = self._request(
            "GET", self.api + "/repos/" + repo + "/actions/artifacts/" + str(artifact_id) + "/zip",
            allow_redirects=True,
        )
        return resp.content

    def contents(self, repo, path, ref=None):
        url = self.api + "/repos/" + repo + "/contents/" + quote(path)
        params = {"ref": ref} if ref else None
        resp = self._request("GET", url, params=params)
        return resp.json()

    def file_text(self, repo, path, ref=None):
        data = self.contents(repo, path, ref)
        if not isinstance(data, dict) or "content" not in data:
            raise GitHubError("不是文件: " + path, 404)
        return base64.b64decode(data["content"]).decode("utf-8", errors="replace")


def read_result_from_zip(raw):
    try:
        with zipfile.ZipFile(io.BytesIO(raw)) as zf:
            matches = [name for name in zf.namelist() if name == "result.json" or name.endswith("/result.json")]
            if len(matches) != 1:
                raise GitHubError("artifact 中 result.json 缺失或不唯一", 404)
            return zf.read(matches[0]).decode("utf-8")
    except (zipfile.BadZipFile, UnicodeDecodeError) as exc:
        raise GitHubError("artifact ZIP 损坏或编码无效", 422) from exc
