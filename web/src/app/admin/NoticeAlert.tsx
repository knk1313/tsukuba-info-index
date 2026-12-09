import { Alert } from "@/components";
import { readNotice } from "@/lib/admin/notice";

const TITLES = { success: "完了しました", error: "できませんでした", warning: "注意", info: "お知らせ" } as const;

export function NoticeAlert({ params }: { params: Readonly<Record<string, string | string[] | undefined>> }) {
  const notice = readNotice(params);
  if (!notice) return null;
  return (
    <Alert tone={notice.tone} title={TITLES[notice.tone]}>
      {notice.message}
      {notice.errors.length > 0 && (
        <ul>
          {notice.errors.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      )}
    </Alert>
  );
}
