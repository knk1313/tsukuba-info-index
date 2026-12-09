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

```text
```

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
- 一覧の検索条件はURLのクエリパラメーターから読む。絞り込みのフォームはJavaScriptがなくても送信できるようにする
- 管理画面は`/admin`の下に置き、Supabase Authでログインした管理者だけが使える。書き込みはサーバー側の処理（Server Actions）で行い、RLSで管理者に限る
- 部品はテンプレートから複製して`web/src/components`に置く。テンプレートと同じく、部品の種類を並べて見る画面`/canvas`を持つ

## パイプライン（`pipeline/`）

- 情報源ごとに取得の部品（アダプター）を1つ作る。アダプターは「取得」と「抽出」の2つの処理を持つ
- CSV、Excel、JSONの情報源は、AIを使わずに決まった変換で取り込む
- HTML、RSS、PDFの情報源だけ、AIで項目を取り出す
- 段階ごとの処理は[data-pipeline.md](data-pipeline.md)に書く

## 環境と設定

ローカルでは、Supabase CLIでDBを立ち上げて開発する。本番のSupabaseとVercelは、[implementation-plan.md](implementation-plan.md)のP3（公開ページ）までがローカルで動いてから作る。

| 環境変数 | 使う所 | 中身 |
| --- | --- | --- |
| `SITE_URL` | web | サイトのURL。仮の値は`https://tsukuba-about.com` |
| `NEXT_PUBLIC_SUPABASE_URL` | web | SupabaseのURL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | web | 公開用の鍵。RLSで読める範囲が決まる |
| `GOOGLE_SITE_VERIFICATION` | web | Google Search Consoleの所有権の確認に使う値。設定したときだけメタタグを出す |
| `BASIC_AUTH_USER`、`BASIC_AUTH_PASSWORD` | web | 両方を設定したときだけ、全ページにBasic認証をかける。公開前の確認用 |
| `DATABASE_URL` | pipeline | PostgreSQLへの直接の接続先 |
| `SUPABASE_URL` | pipeline | SupabaseのURL |
| `SUPABASE_SERVICE_ROLE_KEY` | pipeline | RLSを越えて書き込む鍵。パイプラインとGitHub Actionsのシークレットだけに置き、webには置かない |
| `ANTHROPIC_API_KEY` | pipeline | Claude APIの鍵。`ant auth login`でログインしていれば要らない |
| `AI_MODEL`、`AI_MAX_DOCUMENTS` | pipeline | 抽出に使うモデル（初期値`claude-haiku-5-5`）と、1回の実行でAIに渡す文書の上限（初期値200） |
| `PACKAGES_TOKEN` | 開発 | 既に`.env.local`にある。テンプレートの部品を取り込むときに使うかを確かめる |

## 地図と自然言語検索を後から足す形

- 位置は全て`geography(Point)`で持つ。地図表示を足すときは、一覧と同じ検索条件で位置を返すだけでよい
- 一覧の検索は、条件を表すオブジェクト（例：`{ kind, cities, dateRange, amenities }`）を受け取る関数にまとめる。自然言語検索を足すときは、文を条件のオブジェクトに変える処理を前に置く

## 未決のこと

| 項目 | 推奨 | 決める人 |
| --- | --- | --- |
| 本番のSupabaseとVercelを作る時期 | P3（Webの一覧と詳細）が手元で動いてから | 運営者 |
| AIのモデル | 運営者の指定で初期値は`claude-haiku-5-5`。根拠の不一致が多いときは、実際の記事で`claude-sonnet-5-5`と精度を比べる | 運営者 |
