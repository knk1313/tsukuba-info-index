import time
from collections.abc import Callable
from dataclasses import dataclass, field
from urllib.parse import urlsplit
from urllib.robotparser import RobotFileParser

import httpx


class RobotsDisallowed(Exception):
    pass


@dataclass(frozen=True)
class FetchResult:
    url: str
    status: int
    content_type: str | None
    body: bytes
    final_url: str | None = None


@dataclass
class PoliteFetcher:
    client: httpx.Client
    user_agent: str
    min_interval: float = 1.0
    clock: Callable[[], float] = time.monotonic
    sleep: Callable[[float], None] = time.sleep
    _last_request: dict[str, float] = field(default_factory=dict)
    _robots: dict[str, RobotFileParser] = field(default_factory=dict)

    def get(self, url: str) -> FetchResult:
        return self._request("GET", url)

    def post(self, url: str, data: dict[str, str]) -> FetchResult:
        return self._request("POST", url, data=data)

    def _request(self, method: str, url: str, data: dict[str, str] | None = None) -> FetchResult:
        if not self._allowed(url):
            raise RobotsDisallowed(url)
        self._wait_turn(url)
        response = self.client.request(
            method, url, data=data, headers={"User-Agent": self.user_agent}, follow_redirects=True
        )
        response.raise_for_status()
        return FetchResult(
            url=url,
            status=response.status_code,
            content_type=response.headers.get("content-type"),
            body=response.content,
            final_url=str(response.url),
        )

    def _wait_turn(self, url: str) -> None:
        host = urlsplit(url).netloc
        last = self._last_request.get(host)
        if last is not None:
            remaining = self.min_interval - (self.clock() - last)
            if remaining > 0:
                self.sleep(remaining)
        self._last_request[host] = self.clock()

    def _allowed(self, url: str) -> bool:
        parts = urlsplit(url)
        origin = f"{parts.scheme}://{parts.netloc}"
        parser = self._robots.get(origin)
        if parser is None:
            parser = self._load_robots(origin)
            self._robots[origin] = parser
        return parser.can_fetch(self.user_agent, url)

    def _load_robots(self, origin: str) -> RobotFileParser:
        parser = RobotFileParser()
        self._wait_turn(origin + "/robots.txt")
        response = self.client.get(
            origin + "/robots.txt", headers={"User-Agent": self.user_agent}, follow_redirects=True
        )
        if response.status_code == 200 and "text/plain" in response.headers.get("content-type", ""):
            parser.parse(response.text.splitlines())
        elif 400 <= response.status_code < 500 or response.status_code == 200:
            parser.parse([])
        else:
            parser.parse(["User-agent: *", "Disallow: /"])
        return parser
