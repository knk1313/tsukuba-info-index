import { FormField, TriStateField, type FormFieldType } from "@/components";
import { AMENITY_FIELDS, editableFields, formatOccurrences, type EntityKind, type Occurrence } from "@/lib/admin/changes";
import { provenanceOf } from "@/lib/admin/view";

export interface FormOptions {
  cities: { slug: string; name: string }[];
  categories: { kind: string; slug: string; name: string }[];
}

const TYPE: Record<string, FormFieldType> = {
  text: "text",
  textarea: "textarea",
  url: "url",
  number: "text",
  list: "textarea",
  occurrences: "textarea",
  boolean: "select",
  select: "select",
};

function valueOf(field: string, value: unknown): string | null {
  if (value === null || value === undefined) return null;
  if (field === "occurrences") return formatOccurrences(value as Occurrence[]);
  if (Array.isArray(value)) return value.join("\n");
  if (typeof value === "boolean") return value ? "true" : "false";
  return String(value);
}

export function EntityFields({
  kind,
  snapshot,
  origins,
  options,
  errors = {},
}: {
  kind: EntityKind;
  snapshot: Readonly<Record<string, unknown>>;
  origins: Readonly<Record<string, { by?: string } | undefined>>;
  options: FormOptions;
  errors?: Readonly<Record<string, string>>;
}) {
  const amenities = (snapshot.amenities ?? {}) as Record<string, "yes" | "no" | "unknown">;
  const sourceOf = (name: string) => (origins[name]?.by ? provenanceOf(origins[name]?.by) : null);
  const selectOptions = (name: string, fallback?: readonly { value: string; label: string }[]) => {
    if (name === "city_slug") return [{ value: "", label: "未設定" }, ...options.cities.map((c) => ({ value: c.slug, label: c.name }))];
    if (name === "category_slug") {
      return [
        { value: "", label: "未設定" },
        ...options.categories.filter((c) => c.kind === kind).map((c) => ({ value: c.slug, label: c.name })),
      ];
    }
    if (name === "is_free") {
      return [
        { value: "", label: "不明" },
        { value: "true", label: "無料" },
        { value: "false", label: "有料" },
      ];
    }
    return fallback ?? [];
  };
  return (
    <>
      <section className="admin__section">
        <h2>{kind === "event" ? "イベントの情報" : "場所の情報"}</h2>
        {editableFields(kind)
          .filter((f) => f.type !== "amenities")
          .map((f) => (
            <FormField
              key={f.name}
              type={TYPE[f.type]}
              name={f.name}
              label={f.formLabel ?? f.label}
              required={f.name === "name"}
              defaultValue={valueOf(f.name, snapshot[f.name])}
              options={TYPE[f.type] === "select" ? selectOptions(f.name, f.options) : undefined}
              error={errors[f.name] ?? null}
              source={sourceOf(f.name)}
              rows={f.type === "occurrences" ? 6 : undefined}
            />
          ))}
      </section>
      {kind !== "event" && (
        <section className="admin__section">
          <h2>設備</h2>
          <div className="admin__amenities">
            {AMENITY_FIELDS.map((a) => (
              <TriStateField
                key={a.name}
                name={`amenity.${a.name}`}
                label={a.label}
                value={amenities[a.name] ?? null}
                source={sourceOf("amenities")}
              />
            ))}
          </div>
        </section>
      )}
    </>
  );
}
