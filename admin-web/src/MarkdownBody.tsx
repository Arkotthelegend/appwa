import Markdown from 'react-markdown';
import rehypeKatex from 'rehype-katex';
import remarkMath from 'remark-math';
import 'katex/dist/katex.min.css';
import 'katex/contrib/mhchem';
import { normalizeFormulaMarkdown } from './formulaText';

export default function MarkdownBody({ text }: { text: string }) {
  const prepared = normalizeFormulaMarkdown(text);
  return <div className="rich-text"><Markdown
    skipHtml
    disallowedElements={['img']}
    remarkPlugins={[remarkMath]}
    rehypePlugins={[[rehypeKatex, { trust: false, maxExpand: 500, maxSize: 12, strict: 'ignore', throwOnError: false }]]}
    urlTransform={(url) => /^https:\/\//i.test(url) ? url : ''}
    components={{ a: ({ href, children }) => href
      ? <a href={href} target="_blank" rel="noopener noreferrer">{children}</a>
      : <span>{children}</span> }}
  >{prepared}</Markdown></div>;
}
