# データベース設計

PostgreSQL（Supabase）に、公開するデータと、収集の記録を分けて持つ。地理情報はPostGISで、日本語の検索はPGroongaで扱う。実際の定義はマイグレーション（`supabase/migrations/`）が正であり、この文書は設計の考え方と主な列を示す。

## 設計の方針

- イベント、施設、スポット、作業場所は、共通の親テーブル`entities`を持つ。出典、タグ、関連、変更履歴、確認待ちは全て`entities.id`を参照する
- 施設、スポット、作業場所は、項目の大半が共通するため1つの`places`テーブルにまとめ、`kind`で見分ける
- AIが取り出した値（`extractions`）と、公開している値（`events`、`places`）を分ける。公開している値の各項目に、AI由来か人の確定かを記録する
- 行は削除しない。公開を終えるときは`archived`にする
- `entities`の行は、パイプラインの照合の段階で、新規のデータを見つけた時点で作る（状態は`extracted`か`pending_review`）。公開する前の行も同じテーブルに持つ

### 選ばなかった案

- 種類ごとに独立したテーブル（`facilities`、`spots`、`workspaces`）：出典やタグのテーブルが種類ごとに要るか、参照先が曖昧になる
- 全ての項目をJSONBに入れる：絞り込みに使う列に索引を張りにくい

## テーブル

### 地域

| テーブル | 主な列 | 補足 |
| --- | --- | --- |
| `cities` | `id`、`slug`（例：`tsukuba`）、`name`、`pref_code`、`city_code`（全国地方公共団体コード）、`boundary`（ポリゴン） | 都道府県を足すときは`pref_code`で見分ける |
| `areas` | `id`、`slug`、`name`、`boundary`（ポリゴン）、`towns`（町名の一覧）、`description` | 研究学園、つくば駅周辺など。町名の一覧と範囲で決める |
| `area_cities` | `area_id`、`city_id` | エリアが市町村をまたぐときに複数の行を持つ |
| `entity_areas` | `entity_id`、`area_id` | 場所がどのエリアに入るか |

場所とイベントを保存すると、トリガーがエリアを決め直し、`entity_areas`に書く。住所が市町村名の後にエリアの町名で始まるか、位置が`areas.boundary`の中にあれば入れる。会場の場所に結び付いたイベントは、その場所のエリアにも入る。エリアの町名や範囲を変えたときは、全ての場所とイベントを決め直す。市町村は`cities.boundary`ではなく、住所の市町村名で決める。

### 公開するデータ

`entities`は、種類によらない共通の列を持つ。

| 列 | 中身 |
| --- | --- |
| `id` | UUID |
| `public_id` | URLに使う短いID。16進数10文字（例：`a272fb76a7`）。一度決めたら変えない |
| `kind` | `event`、`facility`、`spot`、`workspace` |
| `status` | 公開状態。`discovered`、`extracted`、`pending_review`、`published`、`stale`、`archived` |
| `verification` | 行全体の確認の状態。`ai_extracted`（AIの抽出のまま）、`rule_extracted`（公式サイトの構造化データを決まった変換で取り込んだまま）、`human_verified`（人が確かめた）、`open_data`（オープンデータの値のまま）。項目ごとの出どころは`field_origins`に持ち、`verification`はその要約として扱う |
| `name`、`summary` | 名称と概要。概要は、オープンデータの説明や備考の列の値か、人が書いた文か、AIが本文から書いた文 |
| `city_id`、`category_id` | 市町村とカテゴリ |
| `first_seen_at`、`last_fetched_at`、`last_verified_at` | 初回取得、最終取得、最終確認の日時 |
| `published_at` | 公開した日時 |
| `field_origins` | 項目ごとの出どころ。`by`は`ai`、`rule`、`human`、`open_data`のどれか。例：`{"fee": {"by": "ai", "extraction_id": "..."}, "hours": {"by": "open_data", "extraction_id": "..."}}`。ほかの情報源から補った料金には、`filled_from`にその情報源のID、`filled_key`にその情報源での番号も持つ |
| `search_text` | 名称、概要、住所などをつないだ検索用の文。PGroongaの索引を張る |

`events`はイベントだけの列を持つ。

| 列 | 中身 |
| --- | --- |
| `entity_id` | `entities.id` |
| `starts_at`、`ends_at`、`all_day` | 最初の開催の開始と、最後の開催の終了。1日の開催で終了の時刻が開始より早ければ、翌日に終わるものとする |
| `event_status` | `scheduled`、`ongoing`、`ended`、`cancelled`、`postponed`、`unknown` |
| `place_id` | 開催場所の`places.entity_id`。結び付けられないときは空 |
| `venue_name`、`address`、`location` | 開催場所の名前、住所、位置。`place_id`がないときに使う |
| `is_free`、`fee_text` | 無料かどうか（不明なら空）と、料金の記載 |
| `audiences` | 対象者の配列（例：`children`、`adults`） |
| `organization_id` | 主催者 |
| `official_url`、`application_url` | 公式ページ、申込ページ |

`event_occurrences`は、毎月の催しや午前と午後の回のように何度もある開催を、日と開始の時刻ごとに1行ずつ持つ。「今週末」などの日付の絞り込みは、このテーブルで行う。

| 列 | 中身 |
| --- | --- |
| `event_id` | `events.entity_id` |
| `starts_on`、`ends_on` | 開催の初日と最終日（日本時間の日付） |
| `start_time`、`end_time` | 開始と終了の時刻。書かれていなければ空 |

`places`は施設、スポット、作業場所の列を持つ。

| 列 | 中身 |
| --- | --- |
| `entity_id` | `entities.id` |
| `address`、`location` | 住所と位置（`geography(Point, 4326)`） |
| `hours`、`hours_text` | 営業時間。曜日ごとの構造（JSONB）と、元の記載 |
| `closed_days_text` | 休館日 |
| `is_free`、`fee_text` | 無料かどうかと、料金の記載 |
| `reservation_text`、`conditions_text` | 予約の方法、利用の条件 |
| `access_text` | アクセス |
| `official_url` | 公式サイト |
| `attributes` | 種類ごとの項目（JSONB）。スキーマで検証する |

`place_amenities`は設備を持つ。絞り込みに使うため、列に分ける。

| 列 | 中身 |
| --- | --- |
| `place_id`、`amenity` | 場所と設備（`wifi`、`power`、`parking`、`food_allowed`、`private_room`、`playground`（遊具）、`sandbox`（砂場）など） |
| `value` | `yes`、`no`、`unknown` |

ほかに次のテーブルを持つ。

| テーブル | 中身 |
| --- | --- |
| `organizations` | 主催者と運営者。名前、公式URL |
| `categories` | `kind`ごとのカテゴリ。`parent_id`で親子にする |
| `tags`、`entity_tags` | 自由なタグと、その付与 |
| `entity_relations` | 関連。`from_id`、`to_id`、`relation`（`held_at`：イベントの会場、`near`：近くの場所、`same_series`：同じ催しの別の回） |

### 収集の記録

| テーブル | 中身 |
| --- | --- |
| `sources` | 情報源。名前、URL、取得方法（`csv`、`xlsx`、`json`、`rss`、`html`、`pdf`、`manual`）、ライセンス、出典の表示文、`commercial_use`（商用可否）、`permission_required`（許諾の要否）、取得の間隔、`enabled`（取得するかどうか） |
| `ingestion_jobs` | 取得ジョブ。情報源、開始と終了の日時、状態、件数、エラー |
| `source_documents` | 取得した文書。URL、取得日時、中身のハッシュ、Storageのパス、前回からの変化の有無。中身はStorageの非公開のバケット`raw-documents`に置く |
| `extractions` | 抽出の結果。文書、抽出の方法（`rule`か`ai`）、モデル名、プロンプトの版、出力のJSON、項目ごとの根拠、検証の結果 |
| `entity_sources` | 公開データと文書の対応。初回と最後に見た日時、その文書で見つからなくなった日時 |
| `review_queue` | 確認待ち。対象の`entity_id`と、きっかけの`extraction_id`、理由（`new`：新規、`important_change`：重要な変更、`evidence_mismatch`：根拠の不一致、`missing_required`：必須の項目が空、`duplicate`：重複の疑い、`stale`：古い）、状態、担当、決めた内容 |
| `duplicate_candidates` | 重複の候補。2つの`entities.id`、似ている度合い、根拠、判定 |
| `entity_revisions` | 変更履歴。変更前と後の差分、変えた主体（`ai`、`rule`、`human`、`open_data`、`system`）、理由、日時 |
| `job_errors` | 取得と抽出のエラー。ジョブ、文書、段階、内容 |
| `ai_usage` | AIの呼び出しごとの費用。日時、モデル、入力と出力のトークン数、費用（ドル）。1日の費用の上限に使う。公開用の鍵とログインした利用者からは読めない |
| `bloom_reports` | 花の名所の、日ごとの咲き具合。ページ（`guide`）、場所（`spot`）、品種、日、段階、短い言葉、情報源、市が取り下げた日時（`withdrawn_at`。入った行は見えない）。場所は`web/src/lib/seasons/`のIDで、`entities`とは結び付けない。ほかは誰でも読める |

`sources`のライセンスと商用可否は、情報源を登録するときに必ず埋める。許諾が要る、または商用可否が分からない情報源は、`enabled`を真にできない。DBの制約（CHECK制約）で止める。

## 権限（RLS）

- 公開用の鍵（anon）は、`status`が`published`か`stale`の行と、それにひもづく地域、カテゴリ、出典だけを読める
- 管理者（`app_metadata.role = 'admin'`のユーザー）は全ての行を読み書きできる
- パイプラインはservice roleの鍵で書き込む
- 公開してよい行かを決める関数（`is_public_entity`）は、RLSから使うが、APIからは呼べない`private`スキーマに置く

## 関数

画面とパイプラインがDBに対して行う操作は、関数にまとめる。定義は`supabase/migrations/`にある。

| 関数 | 使う人 | 中身 |
| --- | --- | --- |
| `search_events`、`search_places`、`get_entity` | 誰でも | 公開済みのデータの検索と詳細。イベントは開催日の近い順に並べる。すでに始まっているイベントは終了日の位置に、一覧の始まりの日（今日か、期間の指定の初日）から1週間より先まで続くものは、その1週間先の位置に置く。一年中の健診などが、近日のイベントより上に並ばないようにするためである。今日のうちに終わったイベントは、これから行けるイベントの後ろに置く。後の日にも開催があれば、その日を出す |
| `nearby_places` | 誰でも | イベントや場所から2km以内にある、指定したカテゴリの場所を近い順に返す。住所から求めた位置も使う。`get_entity`は、住所から求めた位置を返さない |
| `entity_content_changes` | 誰でも | 公開中のデータごとに、ページに見える値が最後に変わった日時を返す。変更履歴のうち、外に出すのは日時だけである。見える項目は`private.shown_value`に並べてあり、履歴に書く項目を増やしたら、ここにも足す |
| `list_regions`、`region_counts` | 誰でも | 地域（市町村とエリア）の一覧と、種類やカテゴリごとの件数 |
| `admin_snapshot` | 管理者 | データの今の値を、項目名をキーにした1つのJSONで返す |
| `admin_update_entity` | 管理者 | 値を直し、項目の出どころを`human`にし、変更前と後を履歴に残す |
| `admin_list_reviews`、`admin_review_sources` | 管理者 | 確認待ちの一覧と、絞り込みに使う情報源の一覧 |
| `admin_approve_review`、`admin_reject_review` | 管理者 | 確認待ちを承認して公開する、または却下する。却下した新規のデータは削除せず`archived`にする |
| `admin_set_status` | 管理者 | 公開、確認待ち、`archived`を手で切り替える |
| `admin_create_entity` | 管理者 | 手で新しいデータを入れる。出典は「運営者が確かめた情報」になる |

管理者用の関数は、中で管理者かどうかを確かめ、管理者でなければ拒む。

## 索引

- `entities.search_text`にPGroonga（日本語の全文検索の拡張）の索引
- `places.location`、`events.location`、`cities.boundary`、`areas.boundary`にGiSTの索引
- `events.starts_at`、`entities(kind, status, city_id)`に通常の索引

## 未決のこと

| 項目 | 推奨 | 決める人 |
| --- | --- | --- |
| 市町村の境界の出典 | 国土数値情報の行政区域データ。使用許諾条件が商用可かを確かめる。今は境界を持たず、住所の市町村名で決めている | 運営者 |
