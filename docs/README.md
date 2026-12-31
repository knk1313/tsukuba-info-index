# 設計の文書

「つくばについて」の設計の文書の索引と、文書で使う用語をまとめる。

## 文書

| 文書 | 中身 |
| --- | --- |
| [product-spec.md](product-spec.md) | 作るもの、作らないもの、画面、データの状態 |
| [architecture.md](architecture.md) | 全体の構成、技術の選定、環境変数 |
| [database-schema.md](database-schema.md) | テーブルと権限 |
| [data-sources.md](data-sources.md) | 使う情報源と使わない情報源 |
| [workspaces.md](workspaces.md) | 作業場所を手で入れる決まりと、載せていない場所 |
| [venues.md](venues.md) | 公共施設を手で入れる決まりと、載せていない施設 |
| [event-picks.md](event-picks.md) | 季節の催しを手で入れる決まり |
| [park-play.md](park-play.md) | つくば市の公園の遊具と砂場を確かめる決まりと、分からない公園 |
| [data-pipeline.md](data-pipeline.md) | 取得から公開までの処理 |
| [seo-strategy.md](seo-strategy.md) | 検索エンジンに載せるページとメタデータ |
| [featured-places.md](featured-places.md) | トップと地域のページで先に出す施設と公園の選び方、見直し方 |
| [season-pages.md](season-pages.md) | 季節のページの出し方、中身の書き方、見直す時期 |
| [site-copy.md](site-copy.md) | 公開ページの文の書き方。出す文と出さない文 |
| [ai-extraction.md](ai-extraction.md) | AIでの抽出の決まり、概要と対象者の生成、APIを使わない抽出 |
| [operations.md](operations.md) | 本番の環境、デプロイ、管理者の作り方、情報源の定期実行 |
| [shared-files.md](shared-files.md) | ほかのリポジトリからコピーするファイル、直す場所、つくばだけを変えるとき |
| [improvement-log/](improvement-log/README.md) | サイトの改善のKPI、判定待ちの施策、1日ごとの実行の記録 |

## 用語

| 用語 | 意味 |
| --- | --- |
| 運営者 | このサービスを作り、運営する人。設計の判断を決める |
| 閲覧者 | サイトを見て情報を探す人 |
| テンプレート | 運営者のリポジトリ`knk1313/blog-ui-template`。Reactの部品集で、画面の部品はここで作ってから取り込む |
| Must、Should | Mustは初回の公開に必須の機能、Shouldは初回の公開の後でもよい機能 |
| オープンデータ | 自治体などが、二次利用を許すライセンスで公開したデータ |
| CC BY 4.0 | 出典を示せば、商用を含めて自由に使えるライセンス |
| ODbL | OpenStreetMapのライセンス。出典の表示と、改変したデータを同じライセンスで公開することを求める |
| 県ポータル | 茨城オープンデータポータル（`www.ibaraki-opendata.jp`） |
| アダプター | 情報源1つに合わせた、取得と抽出の処理 |
| 根拠 | AIが値と一緒に出す、元の文書からそのまま抜き出した文字列 |
| RLS | PostgreSQLの行単位の権限。公開用の鍵で読める行を、公開済みのデータに限る |
| PostGIS | PostgreSQLで位置と範囲を扱う拡張 |
| PGroonga | PostgreSQLで日本語の全文検索をする拡張 |
| `noindex` | 検索エンジンにページを載せないよう求める指定 |

## まだ作っていないもの

- 公園の位置（OpenStreetMap）：ODbLの条件（[data-sources.md](data-sources.md)）を守るため、位置はOSMだけから取り、自治体のデータと混ぜない
- 施設の概要と、施設内の区画（プール、売店など）：イベントの概要の仕組み（[ai-extraction.md](ai-extraction.md)）を施設に広げる。公式サイトの取得と、区画の保存先が要る
