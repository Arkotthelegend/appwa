import Markdown from 'react-markdown';
import rehypeKatex from 'rehype-katex';
import remarkMath from 'remark-math';
import 'katex/dist/katex.min.css';

export default function MarkdownBody({ text }: { text: string }) {
  return <div className="rich-text"><Markdown
    skipHtml
    disallowedElements={['img']}
    remarkPlugins={[remarkMath]}
    rehypePlugins={[[rehypeKatex, { trust: false, maxExpand: 100, maxSize: 12 }]]}
    urlTransform={(url) => /^https:\/\//i.test(url) ? url : ''}
    components={{ a: ({ href, children }) => href
      ? <a href={href} target="_blank" rel="noopener noreferrer">{children}</a>
      : <span>{children}</span> }}
  >{text}</Markdown></div>;
}
