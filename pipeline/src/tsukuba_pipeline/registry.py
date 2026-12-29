from tsukuba_pipeline.adapters.ai_events import AI_EVENT_ADAPTERS
from tsukuba_pipeline.adapters.base import Adapter
from tsukuba_pipeline.adapters.bloom import BLOOM_ADAPTERS
from tsukuba_pipeline.adapters.event_picks import EVENT_PICKS
from tsukuba_pipeline.adapters.events import MORIYA_EVENTS, TSUKUBA_CALENDAR
from tsukuba_pipeline.adapters.facilities import AMI_FACILITIES, JOSO_FACILITIES, TSUCHIURA_FACILITIES
from tsukuba_pipeline.adapters.moriya_facilities import MORIYA_FACILITIES
from tsukuba_pipeline.adapters.parks import AMI_SPOTS, MORIYA_PARKS, TSUKUBA_PARKS
from tsukuba_pipeline.adapters.tsukuba_facilities import TSUKUBA_FACILITIES
from tsukuba_pipeline.adapters.tsukuba_halls import TSUKUBA_HALLS
from tsukuba_pipeline.adapters.tsukuba_monthly import TSUKUBA_MONTHLY
from tsukuba_pipeline.adapters.venues import VENUES
from tsukuba_pipeline.adapters.workspaces import WORKSPACES
from tsukuba_pipeline.extract_ai import AIBudget, PageModel
from tsukuba_pipeline.summarize import SummaryModel

RULE_ADAPTERS: dict[str, Adapter] = {
    adapter.spec.slug: adapter
    for adapter in (
        TSUCHIURA_FACILITIES,
        AMI_FACILITIES,
        JOSO_FACILITIES,
        MORIYA_FACILITIES,
        TSUKUBA_FACILITIES,
        TSUKUBA_PARKS,
        MORIYA_PARKS,
        AMI_SPOTS,
        MORIYA_EVENTS,
        TSUKUBA_CALENDAR,
        TSUKUBA_MONTHLY,
        VENUES,
        WORKSPACES,
        *BLOOM_ADAPTERS,
        TSUKUBA_HALLS,
        EVENT_PICKS,
    )
}

AI_ADAPTER_SLUGS = tuple(adapter.spec.slug for adapter in AI_EVENT_ADAPTERS)
ALL_SLUGS = tuple(sorted([*RULE_ADAPTERS, *AI_ADAPTER_SLUGS]))


def build_adapters(
    model: PageModel | None, budget: AIBudget | None, summary_model: SummaryModel | None = None
) -> dict[str, Adapter]:
    adapters: dict[str, Adapter] = dict(RULE_ADAPTERS)
    if model is not None and budget is not None:
        for adapter in AI_EVENT_ADAPTERS:
            adapters[adapter.spec.slug] = adapter.bind(model, budget, summary_model)
    return adapters
