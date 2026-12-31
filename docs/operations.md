# 運用

本番の環境、デプロイ、管理者の作り方、情報源の定期実行をまとめる。開発のコマンドは[AGENTS.md](../AGENTS.md)にある。

## 本番の環境

| 項目 | 内容 |
| --- | --- |
| サイト | `https://tsukuba-about.com`（Vercelのチーム`knk1313s-projects`のプロジェクト`tsukuba-info-index`）。2026-12-09に公開した |
| ドメイン | `tsukuba-about.com`はVercelで取得し、DNSもVercelにある。期限は2027-12-09で、更新しないと決めた（2026-12-10）。続けるときは`vercel domains renew tsukuba-about.com`を実行する。`www`付きと`tsukuba-info-index.vercel.app`へのリクエストは、本番では`tsukuba-about.com`へ転送する |
| DB | Supabaseのプロジェクト`jnwtbiefuajilqmxjcqi`（リージョンは`ap-northeast-1`、東京）。2026-12-10にシドニーの`svkfhpaakryxydamvcxh`から移した |
| 関数の地域 | Vercelの関数は、DBと同じ東京（`hnd1`）で動かす。ルートの`vercel.json`で決める。DBと離れた地域で動かすと、DBへの往復のたびに時間がかかる |
| Basic認証 | プレビューのデプロイにだけかける。本番にはかけない |
| アクセス解析 | GA4で、本番だけ計測する。`GA_MEASUREMENT_ID`は本番にだけ入れ、プレビューには入れない。登録の内容は[seo-strategy.md](seo-strategy.md)の「アクセス解析」にある |
| 新規登録 | Supabase Authの「Allow new users to sign up」を切っている。管理者のユーザーは手で作る |

## デプロイ

- VercelのプロジェクトをGitHubのリポジトリにつないである（2026-12-10）。`main`にpushすると本番に、ほかのブランチにpushするとプレビューにデプロイされる
- 手で出すときは、ルートで`vercel deploy --prod`を実行する。Vercelのプロジェクトのルートは`web`にしてある
- リポジトリは公開している。pushとPRのたびに、GitHub ActionsのCI（`.github/workflows/ci.yml`）がテスト、lint、型チェックを動かす。DBを使うテストは、`database`のジョブが空のSupabaseのDBを起動して動かす
- 環境変数は[architecture.md](architecture.md)の「環境と設定」にある。Vercelでは、本番とプレビューの両方に入れる（Basic認証はプレビューだけ、`GA_MEASUREMENT_ID`は本番だけ）

## 運営者のアクセスを集計から除く

GA4の数字に、運営者と、運営者が指示したClaudeの閲覧を混ぜないための仕組みである。自動操作のブラウザを見分けて一律に除くことはしない。ほかの人のClaudeや自動操作の訪問は、普通の訪問と同じに数える。

- 運営者の端末：ブラウザごとに1回、`https://tsukuba-about.com/count/off`を開く。ほかのサイトのリンクから来たときは印を付けずに`/count`を出すので、そこの「このブラウザを集計から除く」を押す。今の状態は`/count`に出る。戻すときは`/count/on`を開く
- Claude：本番を開くときは、最初の1ページを`https://tsukuba-about.com/count/off?to=/facilities`のように開く。印を付けてから、`to`のページへ移る。クラウドのブラウザは印がいつまで残るか分からないので、毎回この形で始める
- 印はCookie（`visit_count=off`）で、400日残る。Safariはスクリプトで保存した値を7日で消すことがあるため、サーバーから付ける
- 印のあるブラウザでは、Googleが用意した止め方（[`ga-disable-測定ID`](https://developers.google.com/tag-platform/security/guides/privacy)）でGA4への送信を止める。GA4の設定は変えない
- 除けないもの：Search Consoleのクリックと表示、印を付ける前の閲覧、印のないブラウザ（シークレットウィンドウ、アプリの中のブラウザ）の閲覧、先に開いてあり読み込み直していないタブの閲覧

GA4の内部トラフィックのフィルタはIPアドレスで見分けるため、回線の変わるスマホには合わず、採らなかった。

## マイグレーション

ルートで`supabase db push --remote`を実行する。本番に出す前に、ローカルで`supabase db reset`と`supabase test db`を通しておく。

## 管理者を作る

管理画面（`/admin`）には、メールで届くログインのリンクで入る。パスワードは使わない。`app_metadata.role`が`admin`のユーザーだけが使え、`app_metadata`はユーザー自身では書き換えられない。

ユーザーを作ってから、Supabase Studioか次のSQLで管理者にする。ローカルで送ったログインのリンクは、Mailpit（`http://127.0.0.1:54324`）で読める。

```sql
update auth.users
set raw_app_meta_data = raw_app_meta_data || '{"role": "admin"}'
where email = '<管理者のメールアドレス>';
```

## 情報源の定期実行

GitHub Actionsのワークフロー（`.github/workflows/pipeline.yml`）が、毎日、全ての情報源を取り込み、AIでの抽出も動かす。予定は16:17（UTC、日本時間の1時17分）で、実際の開始はGitHubの都合で数時間遅れる。朝のうちに終わるよう、早めにしてある（2026-12-18〜29は、5時の予定に対して3〜7時間遅れた）。動かすのに使う設定は次のとおり。

- シークレット：`DATABASE_URL`、`SUPABASE_URL`、`SUPABASE_SERVICE_ROLE_KEY`、`ANTHROPIC_API_KEY`
- 変数：`PIPELINE_ENABLED`（`true`）、`AI_MODEL`、`AI_MAX_DOCUMENTS`、`AI_MAX_COST_USD`、`AI_MAX_DAILY_COST_USD`、`SITE_URL`

取り込みの後に、`pipeline dedupe`で保存済みのデータ全体から重複の候補を探す。続けて`pipeline expire-events`で、終了から30日を過ぎたイベントを公開から外す（[data-pipeline.md](data-pipeline.md)の「鮮度」）。最後に`pipeline classify-events`で、イベントに名前と対象者からカテゴリを付ける。この2つの手順は、取り込みが失敗した日にも動かす。

茨城オープンデータポータルの3つ（`ami-facilities`、`ami-spots`、`joso-facilities`）は、ワークフローでは`--exclude`で外す。GitHubのサーバーからは`robots.txt`がエラーになり、取れないためである。月に1回ほど、`pipeline/`で`uv run --env-file .env.production.local pipeline run --source <情報源のID>`を手元から実行する。

取り込みは、前回と中身が同じファイルを読み直さない。読み取り方を変えたときは、マイグレーション、`main`へのマージの順に出してから、変えた情報源を1つずつ、`--force`を付けて動かす。手元の同じコマンドのほか、GitHub Actionsの手動の実行でも、`source`に情報源のIDを入れて`force`を選べば動かせる。住所や日程がなくて確認待ちになった場所とイベントは、後から値が入っても自動では公開されない。管理画面の確認待ちで「承認して公開する」を押す。順番が前後して、カテゴリがDBにないまま取り込んだときは、エラーを記録し、カテゴリが入るまで次回も同じファイルを読み直す。

## 住所からの位置

座標のない場所には、国土交通省の街区レベル位置参照情報から、おおよその位置を付ける。利用約款を読んでから、茨城県のCSV（約110MB。リポジトリには入れない）を手元に置き、`pipeline/`で`uv run --env-file .env.production.local pipeline locate-places --points <CSV>`を実行する。

- 番地まで当たり、代表点が細かい場所だけに付ける（基準と理由は`tests/test_address_points.py`）。取り込みで住所が変わると、その場所の位置は外れる。場所が増えたときと、年に1回の更新のときに動かす
- 番地が位置参照情報にない公園は、国土地理院の地図で読んだ位置を`park_positions.json`に書く（2026-12-30に10件）。市の案内図や説明と、地図の名前か地形の2つが合うものだけを入れ、Googleの地図とOpenStreetMapの座標は写さない。直したら`tsukuba-parks`か`moriya-parks`を`--force`で取り込む。つくば市のスポーツ施設のうち、さくら運動公園のテニスコートと野球場、小貝川スポーツ公園のテニスコート、大池公園の野球場も、同じ表に`tennis:名前`の形の鍵で書き、`tsukuba-facilities`を取り込む。`locate-places`の位置より優先し、市の表に座標が載れば、市の座標を使う
- 位置をまだ決められない守谷市の公園：あけぼのすぎ公園、さくら公園、さつき公園、つばき公園、ひまわり公園、星の広場、中之台児童公園、天の川公園、守谷城址公園（別に城山公園があり、地図の城山がどちらか分からない）
- 新しい年度のデータを使ったら、`web/src/app/_site/NearbyParks.tsx`と`ParkFinder.tsx`の出典の年も直す

## テンプレートの取り込み

画面の部品はテンプレート（`knk1313/blog-ui-template`）が持ち、このリポジトリにはコピーを置く。部品の直し方は、テンプレートの[area-parts.md](https://github.com/knk1313/blog-ui-template/blob/main/docs/area-parts.md)に書く。

`.github/workflows/template-sync.yml`が、6時間ごとにテンプレートの`main`を見る。部品が違っていれば、丸ごとコピーしたPRを作る。手で動かすこともできる。

- コピーする範囲は`web/scripts/template-sync.mts`にある
- テスト、lint、型チェックがすべて通れば、PRを自動でマージする。落ちたときと、部品の使うパッケージが足りないときは、PRを開いたまま残す
- 2027年1月25日までは自動でマージせず、`template-sync-held`のラベルを付けてPRのまま残す。まとめ公開の効果を測る間に、見た目が変わるのを防ぐためである。日付はワークフローの`MERGE_ITSELF_FROM`にある
- ここで部品を直すと、`web/template-files.json`のハッシュと合わなくなり、`npm test`が落ちる
- 新しい取り込みのPRを作るときは、前の取り込みのPRを閉じる
- リポジトリの設定で「Allow GitHub Actions to create and approve pull requests」を有効にしておく
