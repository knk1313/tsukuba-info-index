import type { Article, Author } from "../../components";
import { articlePath, withBase } from "../../routes";

const kotori: Author = { name: "山田 ことり", avatar: withBase("/samples/avatar-1.svg") };
const minato: Author = { name: "佐藤 みなと", avatar: withBase("/samples/avatar-2.svg") };

export const authorBios: Record<string, string> = {
  [kotori.name]: "週末の家庭菜園と、朝の文章習慣について書いています。ベランダは北向き、鉢は12個。",
  [minato.name]: "小さな町を歩いて、見たものを記録しています。",
};

const articles: Omit<Article, "href">[] = [
  {
    id: "a1",
    title: "朝の30分で文章を書く習慣を続けるためにやめた3つのこと",
    excerpt: "毎朝書くと決めてから半年。続けるために足したことより、やめたことのほうが効いていました。",
    thumbnail: withBase("/samples/cover-1.svg"),
    author: kotori,
    publishedAt: "2026-11-28T09:00:00+09:00",
    likes: 128,
  },
  {
    id: "a2",
    title: "山あいの町で過ごした一週間の記録",
    excerpt: "朝は霧、昼は畑、夜は図書館。小さな町の時間の流れ方について。",
    thumbnail: withBase("/samples/cover-2.svg"),
    author: minato,
    publishedAt: "2026-11-20T09:00:00+09:00",
    likes: 64,
    price: 300,
  },
  {
    id: "a3",
    title: "ベランダ菜園、冬越しの準備",
    excerpt: "寒くなる前にやっておくと春が楽になる、土と鉢の手入れ。",
    thumbnail: withBase("/samples/cover-3.svg"),
    author: kotori,
    publishedAt: "2026-11-12T09:00:00+09:00",
    likes: 42,
  },
];

export const sampleArticles: Article[] = articles.map((a) => ({ ...a, href: articlePath(a.id) }));

export function findArticle(id: string): Article | undefined {
  return sampleArticles.find((a) => a.id === id);
}
