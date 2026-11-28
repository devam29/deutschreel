export type Article = 'der' | 'die' | 'das';

/*
 * Article chip: colour AND the article word, never colour alone.
 * Solid style: dark ink on the article colour (>= 8:1).
 * Soft style: article colour on a faint tint, for dense lists.
 */
const SOLID: Record<Article, string> = {
  der: 'bg-der text-on-primary',
  die: 'bg-die text-on-primary',
  das: 'bg-das text-on-primary',
};

const SOFT: Record<Article, string> = {
  der: 'gender-der border',
  die: 'gender-die border',
  das: 'gender-das border',
};

interface ArticleTagProps {
  article: Article;
  variant?: 'solid' | 'soft';
  className?: string;
}

export function ArticleTag({ article, variant = 'solid', className = '' }: ArticleTagProps) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-3 py-[3px] text-[13px] font-extrabold leading-tight ${
        variant === 'solid' ? SOLID[article] : SOFT[article]
      } ${className}`}
    >
      {article}
    </span>
  );
}

/** Reads "der Bahnhof" → "der"; returns null when there is no article. */
export function articleOf(text: string): Article | null {
  const m = text.trim().match(/^(der|die|das)\b/i);
  return m ? (m[1].toLowerCase() as Article) : null;
}
