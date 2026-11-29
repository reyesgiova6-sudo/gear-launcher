import { cn } from '../lib/utils'

export function Toggle({
  checked,
  onChange,
  disabled
}: {
  checked: boolean
  onChange: (value: boolean) => void
  disabled?: boolean
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        'relative h-[22px] w-[38px] shrink-0 rounded-full border transition-all duration-200',
        checked
          ? 'border-transparent bg-[var(--accent)] shadow-[0_0_18px_-6px_var(--accent)]'
          : 'border-white/10 bg-white/10',
        disabled && 'opacity-40'
      )}
    >
      <span
        className={cn(
          'absolute top-[3px] h-4 w-4 rounded-full bg-white shadow transition-all duration-200',
          checked ? 'left-[19px]' : 'left-[3px]'
        )}
      />
    </button>
  )
}
