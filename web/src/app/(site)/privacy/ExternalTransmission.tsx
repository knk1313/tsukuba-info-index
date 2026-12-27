import { Prose } from "@/components";

const LEAD = "このサイトを見たときに、利用者の情報を外部の事業者に送るかどうかと、その内容をお知らせします。";

export function ExternalTransmission({ analytics }: { analytics: boolean }) {
  if (!analytics) {
    return (
      <Prose>
        <p>{LEAD}</p>
        <p>このサイトから外部に送る情報はありません。</p>
      </Prose>
    );
  }
  return (
    <Prose>
      <p>{LEAD}</p>
      <h2>Google アナリティクス 4</h2>
      <table>
        <tbody>
          <tr>
            <th scope="row">送り先</th>
            <td>Google LLC</td>
          </tr>
          <tr>
            <th scope="row">送る情報</th>
            <td>閲覧したページのURL、参照元、ページ内で押した外部リンクのURL、ブラウザと端末の種類、おおよその地域、Cookieなどの識別子</td>
          </tr>
          <tr>
            <th scope="row">目的</th>
            <td>利用状況の分析と、サイトの改善</td>
          </tr>
          <tr>
            <th scope="row">送り先での扱い</th>
            <td>
              <a href="https://policies.google.com/privacy">Googleのプライバシーポリシー</a>
            </td>
          </tr>
          <tr>
            <th scope="row">止める方法</th>
            <td>
              <a href="https://tools.google.com/dlpage/gaoptout">Google アナリティクス オプトアウト アドオン</a>
              を入れるか、ブラウザでCookieを拒否してください。
            </td>
          </tr>
        </tbody>
      </table>
    </Prose>
  );
}
