# 設計の文書

「つくばについて」の設計の文書の索引と、文書で使う用語をまとめる。

## 文書

| 文書 | 中身 |
| --- | --- |
| [product-spec.md](product-spec.md) | 作るもの、作らないもの、画面、データの状態 |
| [architecture.md](architecture.md) | 全体の構成、技術の選定、環境変数 |
| [database-schema.md](database-schema.md) | テーブルと権限 |
| [data-sources.md](data-sources.md) | 使う情報源と使わない情報源 |
| [data-pipeline.md](data-pipeline.md) | 取得から公開までの処理 |
| [seo-strategy.md](seo-strategy.md) | 検索エンジンに載せるページとメタデータ |
| [implementation-plan.md](implementation-plan.md) | 段階（P0〜P6）とタスク |
| [operations.md](operations.md) | 本番の環境、デプロイ、管理者の作り方、情報源の定期実行 |

## 用語

| 用語 | 意味 |
| --- | --- |
| 運営者 | このサービスを作り、運営する人。設計の判断を決める |
| 閲覧者 | サイトを見て情報を探す人 |
| テンプレート | 運営者のリポジトリ`knk1313/blog-ui-template`。Reactの部品集で、画面の部品はここで作ってから取り込む |
| P0〜P6 | [implementation-plan.md](implementation-plan.md)の実装の段階 |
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
