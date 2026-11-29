import { useEffect, useMemo, useRef, useState } from 'react'
import { Check, ChevronDown, Search } from 'lucide-react'
import { cn } from '../lib/utils'

export interface ComboOption {
  value: string
  label: string
  hint?: string
}

export function Combobox({
  value,
  onChange,
  options,
  placeholder = 'Seleccionar…',
  searchPlaceholder = 'Buscar…',
  disabled,
  emptyLabel = 'Sin opciones',
  className,
  maxVisible = 80
}: {
  value: string
  onChange: (value: string) => void
  options: ComboOption[]
  placeholder?: string
  searchPlaceholder?: string
  disabled?: boolean
  emptyLabel?: string
  className?: string
  maxVisible?: number
}) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const wrapper = useRef<HTMLDivElement>(null)
  const selected = options.find((option) => option.value === value)

  useEffect(() => {
    if (!open) return
    const onClick = (event: MouseEvent): void => {
      if (!wrapper.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onClick)
    return () => document.removeEventListener('mousedown', onClick)
  }, [open])

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase()
    if (!needle) return options
    return options.filter(
      (option) =>
        option.label.toLowerCase().includes(needle) || option.value.toLowerCase().includes(needle)
    )
  }, [options, query])

  return (
    <div ref={wrapper} className={cn('relative', className)}>
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen((current) => !current)}
        className={cn(
          'input flex items-center justify-between gap-2 text-left',
          disabled && 'cursor-not-allowed opacity-50'
        )}
      >
        <span className={cn('truncate', selected ? 'text-white' : 'text-white/30')}>
          {selected?.label || placeholder}
        </span>
        <ChevronDown
          size={15}
          className={cn('shrink-0 text-white/35 transition', open && 'rotate-180')}
        />
      </button>

      {open && (
        <div className="absolute left-0 right-0 top-[calc(100%+6px)] z-40 animate-fade-in overflow-hidden rounded-xl border border-white/10 bg-[#10101a]/98 shadow-[0_30px_70px_-20px_rgba(0,0,0,0.95)] backdrop-blur-2xl">
          <div className="flex items-center gap-2 border-b border-white/[0.07] px-3 py-2">
            <Search size={13} className="text-white/30" />
            <input
              autoFocus
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={searchPlaceholder}
              className="w-full bg-transparent text-xs text-white placeholder-white/25 outline-none"
            />
          </div>
          <div className="max-h-60 overflow-y-auto p-1">
            {filtered.length === 0 && (
              <p className="px-3 py-4 text-center text-xs text-white/30">{emptyLabel}</p>
            )}
            {filtered.slice(0, maxVisible).map((option) => (
              <button
                key={option.value}
                type="button"
                onClick={() => {
                  onChange(option.value)
                  setOpen(false)
                  setQuery('')
                }}
                className={cn(
                  'flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs transition',
                  option.value === value
                    ? 'bg-[var(--accent)]/15 text-white'
                    : 'text-white/60 hover:bg-white/[0.06] hover:text-white'
                )}
              >
                <span className="flex-1 truncate">{option.label}</span>
                {option.hint && <span className="text-[10px] text-white/25">{option.hint}</span>}
                {option.value === value && <Check size={13} className="text-[var(--accent)]" />}
              </button>
            ))}
            {filtered.length > maxVisible && (
              <p className="px-3 py-2 text-center text-[10px] text-white/25">
                +{filtered.length - maxVisible} resultados… afina la búsqueda
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
