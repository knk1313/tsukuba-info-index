import type { ReactNode } from "react";
import { BucketIcon, ParkingIcon, SwingIcon, YenIcon } from "@/components";
import { FEATURE_LABELS, type ParkFeature } from "@/lib/parks/parks";

const ICONS: Record<ParkFeature, (props: { size: number }) => ReactNode> = {
  playground: SwingIcon,
  sandbox: BucketIcon,
  parking: ParkingIcon,
  free: YenIcon,
};

export function FeatureName({ feature, size }: { feature: ParkFeature; size: number }) {
  const FeatureIcon = ICONS[feature];
  return (
    <>
      <FeatureIcon size={size} />
      {FEATURE_LABELS[feature]}
    </>
  );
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
