import httpx
import pytest
import respx

from tsukuba_pipeline.http import PoliteFetcher, RobotsDisallowed


class FakeClock:
    def __init__(self) -> None:
        self.now = 100.0
        self.slept: list[float] = []

    def __call__(self) -> float:
        return self.now

    def sleep(self, seconds: float) -> None:
        self.slept.append(seconds)
        self.now += seconds


def fetcher(client: httpx.Client, clock: FakeClock) -> PoliteFetcher:
    return PoliteFetcher(client=client, user_agent="test-bot", clock=clock, sleep=clock.sleep)


@respx.mock
def test_refuses_paths_disallowed_by_robots_txt():
    respx.get("https://a.example/robots.txt").respond(
        200, text="User-agent: *\nDisallow: /private/", headers={"content-type": "text/plain"}
    )
    respx.get("https://a.example/open").respond(200, text="ok")
    clock = FakeClock()
    with httpx.Client() as client:
        f = fetcher(client, clock)
        assert f.get("https://a.example/open").body == b"ok"
        with pytest.raises(RobotsDisallowed):
            f.get("https://a.example/private/x")


@respx.mock
def test_treats_a_missing_robots_txt_as_allowing_everything():
    respx.get("https://b.example/robots.txt").respond(404, text="<html>not found</html>")
    respx.get("https://b.example/data.csv").respond(200, content=b"a,b")
    with httpx.Client() as client:
        assert fetcher(client, FakeClock()).get("https://b.example/data.csv").status == 200


@respx.mock
def test_treats_a_server_error_on_robots_txt_as_disallowing_everything():
    respx.get("https://c.example/robots.txt").respond(503)
    with httpx.Client() as client, pytest.raises(RobotsDisallowed):
        fetcher(client, FakeClock()).get("https://c.example/data.csv")


@respx.mock
def test_waits_at_least_one_second_between_requests_to_the_same_host():
    respx.get("https://d.example/robots.txt").respond(404)
    respx.get("https://d.example/1").respond(200)
    respx.get("https://d.example/2").respond(200)
    clock = FakeClock()
    with httpx.Client() as client:
        f = fetcher(client, clock)
        f.get("https://d.example/1")
        f.get("https://d.example/2")
    assert clock.slept == [1.0, 1.0]


@respx.mock
def test_sends_its_own_user_agent():
    respx.get("https://e.example/robots.txt").respond(404)
    route = respx.get("https://e.example/x").respond(200)
    with httpx.Client() as client:
        fetcher(client, FakeClock()).get("https://e.example/x")
    assert route.calls.last.request.headers["user-agent"] == "test-bot"


@respx.mock
def test_keeps_the_requested_address_and_also_tells_where_a_redirect_ended():
    respx.get("https://f.example/robots.txt").respond(404)
    respx.get("https://f.example/old").respond(301, headers={"location": "https://f.example/new"})
    respx.get("https://f.example/new").respond(200, text="ok")
    with httpx.Client() as client:
        result = fetcher(client, FakeClock()).get("https://f.example/old")
    assert (result.url, result.final_url) == ("https://f.example/old", "https://f.example/new")
