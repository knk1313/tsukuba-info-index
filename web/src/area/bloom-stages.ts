export type BloomStage = "bud" | "opening" | "peak" | "falling" | "over";

export const BLOOM_STAGES: Readonly<Record<BloomStage, { label: string }>> = {
  peak: { label: "見ごろ・満開" },
  opening: { label: "咲き始め" },
  falling: { label: "散り始め" },
  bud: { label: "つぼみ" },
  over: { label: "終わり" },
};
