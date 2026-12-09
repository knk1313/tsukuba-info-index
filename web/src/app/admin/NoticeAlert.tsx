import { cookies } from "next/headers";
import { Alert } from "@/components";
import { NOTICE_COOKIE, decodeNotice } from "@/lib/admin/notice";
import { ClearNotice } from "./ClearNotice";

const TITLES = { success: "完了しました", error: "できませんでした", warning: "注意", info: "お知らせ" } as const;

export async function NoticeAlert() {
  const notice = decodeNotice((await cookies()).get(NOTICE_COOKIE)?.value);
  if (!notice) return null;
  return (
    <>
      <ClearNotice />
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
    </>
  );
}
