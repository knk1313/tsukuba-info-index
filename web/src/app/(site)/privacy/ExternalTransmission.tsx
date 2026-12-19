export function ExternalTransmission({ analytics }: { analytics: boolean }) {
  if (!analytics) {
    return <p>このサイトから外部に送る情報はありません。</p>;
  }
  return (
    <section className="app__section">
      <h2>Google アナリティクス 4</h2>
      <dl>
        <dt>送り先</dt>
        <dd>Google LLC</dd>
        <dt>送る情報</dt>
        <dd>閲覧したページのURL、参照元、ブラウザと端末の種類、おおよその地域、Cookieなどの識別子</dd>
        <dt>目的</dt>
        <dd>利用状況の分析と、サイトの改善</dd>
        <dt>送り先での扱い</dt>
        <dd>
          <a href="https://policies.google.com/privacy">Googleのプライバシーポリシー</a>
        </dd>
        <dt>止める方法</dt>
        <dd>
          <a href="https://tools.google.com/dlpage/gaoptout">Google アナリティクス オプトアウト アドオン</a>
          を入れるか、ブラウザでCookieを拒否してください。
        </dd>
      </dl>
    </section>
  );
}
