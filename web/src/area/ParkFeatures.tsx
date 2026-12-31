import { AmenityName } from "../components";
import type { ParkFeature } from "./park";
import "./ParkFeatures.css";

export function FeatureName({ feature, size }: { feature: ParkFeature; size: number }) {
  return <AmenityName amenity={{ key: feature, value: "yes" }} size={size} />;
}

export function ParkFeatures({ features }: { features: readonly ParkFeature[] }) {
  if (features.length === 0) return null;
  return (
    <ul className="app__park-features" aria-label="設備と料金">
      {features.map((feature) => (
        <li key={feature}>
          <FeatureName feature={feature} size={14} />
        </li>
      ))}
    </ul>
  );
}
