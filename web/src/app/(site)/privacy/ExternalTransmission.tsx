import { Prose } from "@/components";
import { SITE } from "@/site";

const LEAD = "このサイトでは、利用者の情報を次の外部サービスに送っています。";

function MapTransmission() {
  return (
    <>
      <h2>地図（地理院タイル）</h2>
      <p>{`${SITE.mapPages}のページで地図を表示するときに、地図の画像を国土地理院のサーバーから読み込みます。ほかのページでは送りません。`}</p>
      <table>
        <tbody>
          <tr>
            <th scope="row">送り先</th>
            <td>国土地理院</td>
          </tr>
          <tr>
            <th scope="row">送る情報</th>
            <td>IPアドレス、ブラウザの種類、このサイトのドメイン、表示した地図の範囲</td>
          </tr>
          <tr>
            <th scope="row">目的</th>
            <td>{`${SITE.mapThings}などの地図の表示`}</td>
          </tr>
          <tr>
            <th scope="row">送り先での扱い</th>
            <td>
              <a href="https://www.gsi.go.jp/GSI/puraibasi-porisi.htm">国土地理院のプライバシーポリシー</a>
              （同院のウェブサイトのもので、地図の画像のサーバーについては書かれていません）
            </td>
          </tr>
        </tbody>
      </table>
    </>
  );
}

export function ExternalTransmission({ analytics }: { analytics: boolean }) {
  if (!analytics) {
    return (
      <Prose>
        <p>{LEAD}</p>
        <MapTransmission />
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
      <MapTransmission />
    </Prose>
  );
}
