# SEO

SEO（検索エンジンでの見つけやすさ）の方針を決める。検索から来た人が、目的の情報にすぐ着けるページだけを検索エンジンに載せる。データの薄いページや、需要のない組み合わせのページは作らないか、`noindex`にする。

## インデックスするページ

| ページ | インデックス | 条件 |
| --- | --- | --- |
| トップ、種類の一覧（`/events`など） | する | なし |
| 詳細（`/events/[id]`など） | する | `published`か`stale`。`archived`は`noindex` |
| 市町村またはエリアのまとめ（`/areas/[slug]`） | する | 公開データが合計10件以上 |
| 種類別、カテゴリ別の一覧（`/areas/[slug]/[kind]`、`/areas/[slug]/[kind]/[category]`） | する | その組み合わせの公開データが5件以上 |
| 検索条件つきの一覧（`?q=`、`?free=1`など、`page`以外のクエリパラメーターがある） | しない | `noindex`にし、canonical（正規のURLとして示すURL）を条件なしの一覧に向ける |
| ページ送りの2ページ目以降（`?page=2`） | する | canonicalは`page`だけを残した各ページ自身に向ける |
| 管理画面、`/canvas` | しない | `robots.txt`で禁じ、`noindex`も付ける |

件数の条件を満たさない組み合わせのページは、作るが`noindex`にし、サイトマップに載せない。市町村とエリアは同じ`/areas/[slug]`を使うため、エリアのslugに市町村のslugを使えないようにDBで止める。件数の基準は`web/src/lib/seo/config.ts`の1か所にまとめる。カテゴリは`/areas/[slug]/[kind]/[category]`のようにパスで表し、クエリパラメーターにしない。検索語で探されるカテゴリのページを、インデックスの対象にするためである。

## 想定する検索語とページ

| 検索語 | 受けるページ |
| --- | --- |
| つくば イベント 今週末 | `/areas/tsukuba/events`。今週末の開催を上に出す |
| 土浦 イベント | `/areas/tsuchiura/events` |
| つくば 図書館 | `/areas/tsukuba/facilities/library` |
| つくば 公園 駐車場 | `/areas/tsukuba/spots`。駐車場の有無を一覧に出す |
| つくば 勉強できる場所、つくば コワーキングスペース | `/areas/tsukuba/workspaces`（作業場所のページを作ってから） |
| つくば 無料 遊び場、守谷 子供 遊び場 | `/areas/tsukuba`と`/areas/moriya`で、無料と子供向けの一覧への導線を出す |
| 筑波大学 周辺 施設 | `/areas/tsukuba-univ`（エリアのまとめ。[implementation-plan.md](implementation-plan.md)のP6で作る） |

## ページごとのメタデータ

Next.jsの`generateMetadata`で、ページごとに次を出す。

| 項目 | 決めたこと |
| --- | --- |
| title | 詳細は「{名称}（{市町村}） \| つくばについて」。一覧は「つくば周辺の{種類}を探す \| つくばについて」。トップは「つくばについて｜つくば周辺のイベント・公共施設・公園を探す」 |
| description | 事実から組み立てる。イベントは日時、場所、料金を入れる。AIの文は使わない |
| canonical | `SITE_URL`を基にした絶対URL。クエリパラメーターを外す |
| OGP（SNSで共有したときの表示） | title、description、URL、サイト名。Xでは大きな画像のカード（`summary_large_image`）で出す。イベント、施設、スポットの詳細は、名称、市町村、種類、サイト名を描いた1200×630の画像をページごとに作る（`opengraph-image.tsx`と`twitter-image.tsx`）。日本語のフォント（Noto Sans JP）はGoogle Fontsから取ってサーバーのキャッシュに置き、3秒で取れなければ共通の画像を返す。トップ、一覧、地域のページは共通の1枚（`web/public/og.png`）を使う。共通の1枚も詳細と同じ配置で描き、白地に左上のサイト名と中央の見出しだけのシンプルな形に揃える。他サイトの画像は使わない |

## 構造化データ

Schema.org（検索エンジンが共通で読む語彙）に沿った構造化データを、JSON-LDの形式で出す。値がない項目は出さない。

| ページ | 型 |
| --- | --- |
| イベントの詳細 | `Event`（`eventStatus`に中止と日程変更を反映する）。開催日が複数あるときは、これからの開催日を1日1件ずつ、10件まで出す。説明文はページの説明文と同じにする。無料と分かっていて中止でないときだけ、0円の`offers`を出す（有料の料金は自由記述で、金額を決められないため） |
| 図書館の詳細 | `Library` |
| 公民館、体育館、文化施設などの詳細 | `CivicStructure`。体育館は`SportsActivityLocation` |
| 公園の詳細 | `Park` |
| 博物館・美術館の詳細 | `Museum` |
| 観光スポット、展望スポットの詳細 | `TouristAttraction` |
| 上の表にないカテゴリの施設とスポットの詳細 | `Place` |
| 作業場所の詳細 | `LocalBusiness` |
| 全てのページ | `BreadcrumbList` |
| 施設とスポットの詳細（上の型に共通） | ページの説明文（`description`）と、無料かどうか（`isAccessibleForFree`）。利用時間は自由記述で`openingHours`の書式に合わないため出さない |
| 全ての詳細 | `WebPage`。`dateModified`に`last_verified_at`、`isBasedOn`に出典のURLを入れ、AIが日付と出典つきで引用できるようにする |
| トップ | `WebSite`（`inLanguage`は`ja`） |

## サイトマップと`robots.txt`

- `web/src/app/sitemap.ts`で、インデックスするページだけをDBから出す。`lastmod`には`last_verified_at`を使う
- 件数が増えたら、種類ごとにサイトマップを分ける
- `web/src/app/robots.ts`で、`/admin`、`/canvas`、`/search`を禁じ、サイトマップの場所を書く

## AIの検索と回答（LLMO）

AIの回答で出典として引かれることを狙う。

- AIのクローラーも、検索エンジンと同じ条件で許可する。学習用と検索用を分けて禁じることはしない
- JavaScriptを動かさないクローラーには、title、description、canonicalを`<head>`の中で返す。Next.jsは既定では、メタデータを後から流し込む。そのため、AIのクローラーの名前を`web/src/lib/seo/bots.ts`に足し、`next.config.ts`の`htmlLimitedBots`に渡す。この設定はNext.jsの既定の一覧を置き換えるため、既定の一覧もつないで渡す
- `/llms.txt`で、サイトの概要と主な一覧ページ、サイトマップの場所をMarkdownで返す。個々の地域やページは載せず、サイトマップに任せる。主要なAIが`llms.txt`を読むかは確かでないため、置くだけにとどめる

## 存在しないページ

- 詳細のIDの形（16進数10文字）に合わないURLや、地域別ページの種類にないURLは、ページを作る前に`404`を返す（`web/src/lib/seo/paths.ts`）。詳細ページの下では、ページごとの共有画像（`opengraph-image`、`twitter-image`）だけを通す
- IDの形が正しくても、データがない、または公開を終えたページは、表示を始めたあとで分かるため`200`のまま`noindex`を付ける。検索エンジンは「ソフト404」として扱い、検索結果には出さない
- 404のページは日本語で、トップと一覧へのリンクを出す

## 検索エンジンへの登録

2026-12-10に、Google Search Consoleに`tsukuba-about.com`を「ドメイン」のプロパティとして登録した。所有権は、VercelのDNSに足したTXTレコードで確かめた。サイトマップは`https://tsukuba-about.com/sitemap.xml`を送信した。Bing Webmaster Toolsには、Search Consoleから取り込んで登録した。

HTMLタグで所有権を確かめる方法に切り替えるときは、`content`の値を環境変数`GOOGLE_SITE_VERIFICATION`に入れる。サイトマップは、DBから1,000件ずつ読んで全件を出す。

## 内部リンク

- 全てのページにパンくずを出す（トップ → 市町村 → 種類 → 詳細）
- 施設とスポットの詳細に、そこで開かれるイベントを出す。距離で近くの施設を出すリンクは、まだ作っていない
- イベントの詳細から、開催場所の施設の詳細へリンクする
- 施設、スポットの詳細に、同じ市町村の同じカテゴリの場所を6件まで出し、地域別のカテゴリ別の一覧へリンクする
- イベントの詳細に、同じ市町村のほかのイベントを6件まで出し、地域別のイベントの一覧へリンクする
