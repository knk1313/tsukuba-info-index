export const JOB_STATUS: Record<string, { label: string; tone: "success" | "warning" | "danger" | "info" }> = {
  succeeded: { label: "成功", tone: "success" },
  partial: { label: "一部失敗", tone: "warning" },
  failed: { label: "失敗", tone: "danger" },
  running: { label: "実行中", tone: "info" },
};
