import { memo, type CSSProperties } from "react";
import { SURFACE_ATTR } from "./controller";
import { GROUP_WIDTH, groupElementId } from "./layout";
import type { CanvasGroup } from "./types";

export const surface = { [SURFACE_ATTR]: "" };

export const GroupView = memo(function GroupView({ group }: { group: CanvasGroup }) {
  const titleId = `${groupElementId(group.id)}-title`;
  return (
    <section
      id={groupElementId(group.id)}
      className="cv-group"
      style={{ width: GROUP_WIDTH }}
      aria-labelledby={titleId}
      {...surface}
    >
      <h2 id={titleId} className="cv-group__title">
        {group.title}
      </h2>
      <div className="cv-group__frame" {...surface}>
        {group.comparisons.map((cmp) => (
          <div key={cmp.id} className="cv-cmp" {...surface}>
            <h3 className="cv-cmp__title">{cmp.title}</h3>
            <div
              className="cv-slots"
              style={{ "--cv-slot-min": `${cmp.minSlotWidth ?? 160}px` } as CSSProperties}
              {...surface}
            >
              {cmp.slots.map((slot) => (
                <div key={slot.label} className="cv-slot" {...surface}>
                  <span className="cv-slot__label">{slot.label}</span>
                  <div className="cv-slot__preview" {...surface}>
                    {slot.render()}
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
});
