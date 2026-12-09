import { useState, type ReactNode } from "react";
import {
  ArticleActions,
  ArticleHeader,
  AuthorProfileCard,
  Breadcrumb,
  Button,
  CodeBlock,
  Dialog,
  LinkCard,
  Prose,
  ShareIcon,
  TableOfContents,
  Tag,
  type DialogSize,
  type TagSize,
  type TagVariant,
} from "../components";
import { PUBLISHED_AT, articleHeading, breadcrumbs, codeSample, linkSamples, profile, tocItems } from "./fixtures";

const LIKES = 128;

export function TagToggleDemo({
  label,
  initial,
  variant,
  size,
}: {
  label: string;
  initial: boolean;
  variant?: TagVariant;
  size?: TagSize;
}) {
  const [selected, setSelected] = useState(initial);
  return <Tag label={label} variant={variant} size={size} selected={selected} onClick={() => setSelected((s) => !s)} />;
}

export function DialogDemo({
  size,
  title,
  description,
  children,
  withFooter = false,
}: {
  size?: DialogSize;
  title: string;
  description?: string;
  children?: ReactNode;
  withFooter?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return (
    <>
      <Button variant="secondary" iconStart={<ShareIcon size={16} />} onClick={() => setOpen(true)}>
        シェアする
      </Button>
      <Dialog
        open={open}
        onClose={close}
        size={size}
        title={title}
        description={description}
        footer={
          withFooter ? (
            <>
              <Button variant="ghost" onClick={close}>
                キャンセル
              </Button>
              <Button onClick={close}>シェアする</Button>
            </>
          ) : undefined
        }
      >
        {children}
      </Dialog>
    </>
  );
}

const copyWithoutClipboard = () => Promise.resolve();

export function ArticlePageDemo() {
  return (
    <div className="cv-article-page">
      <Breadcrumb items={breadcrumbs.deep} />
      <ArticleHeader
        title={articleHeading.title}
        lead={articleHeading.lead}
        cover={articleHeading.cover}
        author={profile.author}
        publishedAt={PUBLISHED_AT}
      />
      <ArticleActions likes={LIKES} />
      <TableOfContents items={tocItems} />
      <Prose>
        <h2 id="h-intro">はじめに</h2>
        <p>
          北向きのベランダは、冬になると<strong>直射日光がほとんど当たらない</strong>
          。それでも一年を通して収穫を続けるために、置き場所と土を見直した。
        </p>
        <h2 id="h-place">置き場所を決める</h2>
        <h3 id="h-light">日当たりを測る</h3>
        <p>
          スマートフォンの照度計アプリで、朝・昼・夕方の明るさを一週間記録した。値は<code>lux</code>
          で見る。
        </p>
        <ul>
          <li>朝：手すりの近くがいちばん明るい</li>
          <li>昼：室外機の上が意外と明るい</li>
        </ul>
        <blockquote>明るい場所は、季節によって動く。</blockquote>
      </Prose>
      <CodeBlock code={codeSample} language="ts" filename="water.ts" onCopy={copyWithoutClipboard} />
      <LinkCard {...linkSamples.base} thumbnail={linkSamples.thumbnail} />
      <div className="cv-article-page__tags">
        {["家庭菜園", "ハーブ", "ベランダ"].map((t) => (
          <Tag key={t} label={t} href="#group-tag" size="sm" />
        ))}
      </div>
      <ArticleActions likes={LIKES} />
      <AuthorProfileCard author={profile.author} bio={profile.bio} followers={profile.followers} />
    </div>
  );
}
