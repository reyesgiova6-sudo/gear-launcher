import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'

export function Markdown({ children }: { children: string }) {
  return (
    <div className="markdown text-[13px] text-white/65">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          a: ({ href, children: content }) => (
            <a
              href={href}
              onClick={(event) => {
                event.preventDefault()
                if (href && /^https?:\/\//i.test(href)) void window.gear.app.openExternal(href)
              }}
            >
              {content}
            </a>
          ),
          img: ({ src, alt }) => (
            <img src={src} alt={alt || ''} loading="lazy" className="max-w-full rounded-xl" />
          )
        }}
      >
        {children}
      </ReactMarkdown>
    </div>
  )
}
