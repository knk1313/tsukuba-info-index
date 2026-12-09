import type { ReactNode } from "react";

export interface CanvasSlot {
  label: string;
  render: () => ReactNode;
}

export interface CanvasComparison {
  id: string;
  title: string;
  prop?: string;
  minSlotWidth?: number;
  slots: CanvasSlot[];
}

export interface CanvasGroup {
  id: string;
  title: string;
  comparisons: CanvasComparison[];
}
