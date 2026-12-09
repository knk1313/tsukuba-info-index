# つくばについて

つくば周辺の地域情報（イベント、公共施設、公園・スポット、作業場所）を、出典と最終確認日時つきで探せるデータベース型のWebサービスである。サイトのURLは仮に`https://tsukuba-about.com/`とする（ドメインは未取得）。

設計は[docs/](docs/README.md)に、開発のコマンドとルールは[AGENTS.md](AGENTS.md)にある。

## 構成

| ディレクトリ | 中身 | 技術 |
| --- | --- | --- |
| `web/` | 公開ページと管理画面 | Next.js、React、素のCSS（部品はテンプレート`knk1313/blog-ui-template`から複製） |
| `pipeline/` | 情報源の取得、抽出、検証、照合 | Python 3.13、uv、Claude API |
| `supabase/` | マイグレーション、初期データ、DBのテスト | Supabase（PostgreSQL、PostGIS、PGroonga） |
| `docs/` | 設計の文書 | Markdown |

## 始め方

Docker、Node.js、uv、Supabase CLIを入れておく。

1. ルートで`supabase start`を実行し、ローカルのDBを起動する
2. `.env.example`を見て、`web/.env.local`と`pipeline/.env.local`を作る。ローカルの値は`supabase status`で確かめる
3. `pipeline/`で`uv sync`を実行し、`uv run --env-file .env.local pipeline run --all`で情報源を取り込む
4. `web/`で`npm install`と`npm run dev`を実行する。部品の一覧は`/canvas`で見られる

AIで抽出する情報源（`pipeline run --ai`）は、Claude APIの認証情報が要る。`ant auth login`でログインするか、`ANTHROPIC_API_KEY`を設定する。

## 管理画面の管理者を作る

管理画面（`/admin`）には、メールで届くログインのリンクで入る。パスワードは使わない。管理画面は、Supabase Authのユーザーのうち、`app_metadata.role`が`admin`のユーザーだけが使える。`app_metadata`はユーザー自身では書き換えられない。

ローカルでは、Supabase Studioか次のSQLで管理者にする。メールアドレスは、先にSupabase Authで作ったユーザーのものにする。ローカルで送ったログインのリンクは、Mailpit（`http://127.0.0.1:54324`）で読める。

```sql
update auth.users
set raw_app_meta_data = raw_app_meta_data || '{"role": "admin"}'
where email = '<管理者のメールアドレス>';
```

## 本番

| 項目 | 内容 |
| --- | --- |
| サイト | `https://tsukuba-info-index.vercel.app`（Vercelのチーム`knk1313s-projects`のプロジェクト`tsukuba-info-index`）。2026-12-09に公開した。Basic認証は使っていない（`BASIC_AUTH_USER`と`BASIC_AUTH_PASSWORD`を設定すると、全ページにかけられる） |
| DB | Supabaseのプロジェクト`svkfhpaakryxydamvcxh`（リージョンは`ap-southeast-2`） |
| デプロイ | `main`にpushすると本番に、ほかのブランチにpushするとプレビューにデプロイされる。手で出すときは、ルートで`vercel deploy --prod`を実行する（Vercelのプロジェクトのルートは`web`） |
| マイグレーション | ルートで`supabase db push --remote`を実行する |
