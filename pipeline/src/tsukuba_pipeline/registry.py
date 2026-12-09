from tsukuba_pipeline.adapters.base import Adapter
from tsukuba_pipeline.adapters.events import MORIYA_EVENTS, TSUKUBA_CALENDAR
from tsukuba_pipeline.adapters.facilities import AMI_FACILITIES, JOSO_FACILITIES, TSUCHIURA_FACILITIES

ADAPTERS: dict[str, Adapter] = {
    adapter.spec.slug: adapter
    for adapter in (
        TSUCHIURA_FACILITIES,
        AMI_FACILITIES,
        JOSO_FACILITIES,
        MORIYA_EVENTS,
        TSUKUBA_CALENDAR,
    )
}
