# アーキテクチャ

Webアプリと、データの収集・加工の仕組み（パイプライン）を分け、両者はPostgreSQLのデータベースだけでつなぐ。Webアプリは収集に関わらない。公開ページは公開済みのデータだけを読み、管理画面だけが確認の結果と手での修正を書き込む。

## 構成

```text
.
├── web/        Next.js。公開ページと管理画面
├── pipeline/   Python。取得、抽出、検証、重複検出
├── supabase/   マイグレーションと初期データ（市町村、カテゴリ、エリア）
└── docs/       設計の文書
```

データは次の順に流れる。

```text
情報源 ─取得→ Storage（生データ） ─抽出→ extractions ─検証・照合→ review_queue
   ─人の確認→ entities / events / places（published） ─読み取り→ web
```

`extractions`は抽出の結果、`review_queue`は確認待ち、`entities`、`events`、`places`は公開するデータのテーブルである。照合の段階で`entities`の行を作り、確認で承認すると状態が`published`に変わる（[data-pipeline.md](data-pipeline.md)）。

- パイプラインは、GitHub Actionsの定期実行（cron）で動かす。手元からも同じコマンドで動かせる
- 管理画面での確認と公開は、`web`の`/admin`が行う
- 生データは公開しない。抽出のための情報の解析にだけ使う

## 技術の選定

| 用途 | 使うもの | 選んだ理由 | 選ばなかった案 |
| --- | --- | --- | --- |
| Web | Next.js（App Router）、TypeScript | サーバーで描画でき、ページごとにメタデータを出せる | テンプレートと同じVite：SPAのため検索エンジン向けの描画を自前で作る必要がある |
| UI | `knk1313/blog-ui-template`（運営者のReactの部品集。以下、テンプレート）の部品、素のCSSとCSS変数 | 運営者の指定。部品と見た目をテンプレートにそろえる | Tailwind、shadcn/ui：部品の作り方が二重になる |
| DB | Supabase（PostgreSQL、PostGIS、PGroonga） | 認証、Storage、RLSが1つにまとまる | 自前のPostgreSQL：運用が増える |
| 日本語の検索 | PGroonga | 2文字の語（「公園」など）も検索できる | pg_trgm：3文字に満たない語を検索できない |
| 認証 | Supabase Auth | 管理者だけがログインする。DBの権限（RLS）と同じ仕組みで制御できる | なし |
| パイプライン | Python 3.13（uvで管理） | CSV、Excel、HTML、PDFを扱う部品がそろっている | Node.js：PDFとExcelの扱いが弱い |
| HTMLの解析 | httpx、BeautifulSoup | 対象のページは静的なHTMLで、JSで描画されたデータもJSファイルを直接読める | Playwright：MVPの情報源では要らない。要る情報源が出てから足す |
| AI | Claude API | 運営者の決定。1社にそろえる | Gemini |
| 定期実行 | GitHub Actions | リポジトリがGitHubにあり、追加のサービスが要らない | Supabaseの定期実行：Pythonを動かせない |
| ホスティング | Vercel（web）、Supabase（DB） | Next.jsとの相性 | なし |

## Web（`web/`）

- ページはサーバーコンポーネントで描画し、DBから公開済みのデータだけを読む
- 公開済みのデータを読む関数（`web/src/lib/search/repository.ts`）は、結果を全てのサーバーで共有するキャッシュ（`"use cache: remote"`）に覚える。1分は問い合わせずに使い、5分たつと裏で取り直し、1時間で捨てる。管理画面でデータを変えたときは、その場でキャッシュを捨てる。毎日の取り込みの結果は、最大5分ほど遅れて出る
- 公開済みのデータの読み取りが一時的に失敗したとき（接続の切断、5xx、429）は、少し待って読み直す（`web/src/lib/retrying-fetch.ts`）。ビルド中は3回まで、公開中のページでは1回だけ。それでも失敗すれば、空のページは出さない。ビルドは止め、公開中のページには読み直すボタンを出す（`web/src/app/(site)/error.tsx`）
- 詳細ページは、初めて開かれたときに作り、ページごとキャッシュする。カレンダー、公共施設の一覧、公園マップ、季節のページ、サイトマップも、開かれたときに作る。ビルドで作ると、1時間より長く開かれないときに、次の人に公開した日の中身が出るためである。日時で決まる表示は、最長5分ほど遅れて変わる
- 一覧の検索条件はURLのクエリパラメーターから読む。絞り込みのフォームはJavaScriptがなくても送信できるようにする
- 管理画面は`/admin`の下に置き、Supabase Authでログインした管理者だけが使える。書き込みはサーバー側の処理（Server Actions）で行い、RLSで管理者に限る
- 部品と、横浜・川崎のサイトと同じファイルは、[ほかのリポジトリからコピーする](shared-files.md)。サイトごとの言葉は`web/src/site`に置く。部品の種類を並べて見る画面`/canvas`を持つ
- 全てのリクエストは、ページを作る前に`web/src/proxy.ts`を通る。プレビューのBasic認証、本番の正規のホストへの転送、形の合わないURL、公開中のデータがない詳細ページ、地域やカテゴリがない地域別ページの`404`、管理画面のログインの確認をここで行う
- セキュリティ用のHTTPヘッダー（CSP、`X-Frame-Options`など）は、`web/src/lib/security-headers.ts`で決める。`next.config.ts`で全てのページに付ける。書体（Noto Sans JP）は外部から読まず、自分のサイトから配る
- 書体の定義は`web/src/styles/noto-sans-jp.css`を使う。かなと漢字がどのブラウザでも行の縦の中央に来るよう、書体のファイル（WOFF2）の中の高さの数値を書き換えて配る。CSSの`ascent-override`は、Safariでは27.3からしか効かないため使わない。数値と理由は`web/src/styles/fontMetrics.ts`とそのテストにある。書き換えたファイルはGitに入れず、`npm run build`と`npm run dev`の前に`npm run fonts`が自動で作る。`@fontsource/noto-sans-jp`を更新したら、`web/`で`npm run fonts`を実行し、変わった`noto-sans-jp.css`をコミットする。テンプレートは今も`ascent-override`を使うため、テンプレート側の`fontMetrics.ts`の変更は自動では取り込めない
- iPhoneのSafariが幅の広い文だけ字を拡大するのを、`tokens.css`の`html`で止めている。iPhone向けの書き方がビルドで消えないように、`web/package.json`の`browserslist`に`ios_saf`を入れている

## パイプライン（`pipeline/`）

- 情報源ごとに取得の部品（アダプター）を1つ作る。アダプターは「取得」と「抽出」の2つの処理を持つ
- CSV、Excel、JSONの情報源は、AIを使わずに決まった変換で取り込む
- HTML、RSSの情報源だけ、AIで項目を取り出す（PDFは未対応）
- 段階ごとの処理は[data-pipeline.md](data-pipeline.md)に書く

## 環境と設定

ローカルでは、Supabase CLIでDBを立ち上げて開発する。本番の環境とデプロイは[operations.md](operations.md)にある。

| 環境変数 | 使う所 | 中身 |
| --- | --- | --- |
| `SITE_URL` | web、pipeline | サイトの正規のURL（本番は`https://tsukuba-about.com`）。webでは正規のURL、サイトマップ、共有の画像の絶対URLに使う。本番では、これと違うホストへのリクエストをこのURLへ転送する。pipelineではUser-Agentの連絡先に使う |
| `NEXT_PUBLIC_SUPABASE_URL` | web | SupabaseのURL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | web | 公開用の鍵。RLSで読める範囲が決まる |
| `GOOGLE_SITE_VERIFICATION` | web | Google Search Consoleの所有権の確認に使う値。設定したときだけメタタグを出す |
| `GA_MEASUREMENT_ID` | web | GA4の測定ID（`G-`から始まる値）。設定したときだけ公開ページにタグを出し、CSPにGoogleの送り先を足す |
| `BASIC_AUTH_USER`、`BASIC_AUTH_PASSWORD` | web | 両方を設定したときだけ、全ページにBasic認証をかける。Vercelではプレビューにだけ設定している |
| `DATABASE_URL` | pipeline | PostgreSQLへの直接の接続先 |
| `SUPABASE_URL` | pipeline | SupabaseのURL |
| `SUPABASE_SERVICE_ROLE_KEY` | pipeline | RLSを越えて書き込む鍵。パイプラインとGitHub Actionsのシークレットだけに置き、webには置かない |
| `ANTHROPIC_API_KEY` | pipeline | Claude APIの鍵。`ant auth login`でログインしていれば要らない |
| `AI_MODEL`、`AI_MAX_DOCUMENTS` | pipeline | 抽出に使うモデル（初期値`claude-haiku-5-5`。概要の生成はこの値によらずHaikuに固定）と、1回の実行でAIに渡す文書の上限（初期値200）。`AI_MAX_COST_USD`は1回の実行の費用の上限（初期値0.5ドル）、`AI_MAX_DAILY_COST_USD`は1日の費用の上限（初期値1.7ドル） |
| `PACKAGES_TOKEN` | 開発 | 今は使っていない。テンプレートは公開のリポジトリなので、取り込みに鍵は要らない |

## 地図と自然言語検索を後から足す形

- 位置は全て`geography(Point)`で持つ。APIは`geography`をEWKBの16進の文字列で返すため、公園の地図とまわりの地図では`web/src/lib/parks/point.ts`で読む
- 一覧の検索は、条件を表すオブジェクト（例：`{ kind, cities, dateRange, amenities }`）を受け取る関数にまとめる。自然言語検索を足すときは、文を条件のオブジェクトに変える処理を前に置く

## 未決のこと

| 項目 | 推奨 | 決める人 |
| --- | --- | --- |
| AIのモデル | 運営者の指定で初期値は`claude-haiku-5-5`。根拠の不一致が多いときは、実際の記事で`claude-sonnet-5-5`と精度を比べる | 運営者 |
