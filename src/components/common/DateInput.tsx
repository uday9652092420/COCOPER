import {
  forwardRef,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FocusEventHandler,
  type InputHTMLAttributes,
} from 'react'
import { CalendarDays } from 'lucide-react'
import { formatDateDDMMYYYY, parseDateToIso } from '@/utils/dateFormat'

type DateInputProps = Omit<
  InputHTMLAttributes<HTMLInputElement>,
  'type' | 'value' | 'defaultValue' | 'onChange' | 'onBlur' | 'min' | 'max'
> & {
  value?: string
  defaultValue?: string
  min?: string
  max?: string
  onChange?: (event: ChangeEvent<HTMLInputElement>) => void
  onBlur?: FocusEventHandler<HTMLInputElement>
}

function formatPartialDate(value: string): string {
  const digits = value.replace(/\D/g, '').slice(0, 8)
  if (digits.length <= 2) return digits
  if (digits.length <= 4) return `${digits.slice(0, 2)}-${digits.slice(2)}`
  return `${digits.slice(0, 2)}-${digits.slice(2, 4)}-${digits.slice(4)}`
}

const DateInput = forwardRef<HTMLInputElement, DateInputProps>(function DateInput(
  {
    value,
    defaultValue,
    min,
    max,
    name,
    className = '',
    placeholder = 'dd-mm-yyyy',
    required,
    disabled,
    readOnly,
    onChange,
    onBlur,
    onInvalid,
    ...inputProps
  },
  forwardedRef,
) {
  const calendarRef = useRef<HTMLInputElement>(null)
  const inputRef = useRef<HTMLInputElement | null>(null)
  const initialValue = parseDateToIso(value ?? defaultValue)
  const [isoValue, setIsoValue] = useState(initialValue)
  const [displayValue, setDisplayValue] = useState(
    formatDateDDMMYYYY(initialValue) || String(value ?? defaultValue ?? ''),
  )

  useEffect(() => {
    if (value === undefined) return
    const iso = parseDateToIso(value)
    setIsoValue(iso)
    setDisplayValue(formatDateDDMMYYYY(iso) || (value ? String(value) : ''))
  }, [value])

  const setRefs = (element: HTMLInputElement | null) => {
    inputRef.current = element
    if (typeof forwardedRef === 'function') forwardedRef(element)
    else if (forwardedRef) forwardedRef.current = element
  }

  const emitChange = (event: ChangeEvent<HTMLInputElement>, iso: string) => {
    if (!onChange) return
    const target = { name: name ?? '', type: 'text', value: iso }
    onChange({
      ...event,
      target,
      currentTarget: target,
    } as unknown as ChangeEvent<HTMLInputElement>)
  }

  const updateDate = (event: ChangeEvent<HTMLInputElement>, iso: string, display: string) => {
    setIsoValue(iso)
    setDisplayValue(display)
    if (inputRef.current) inputRef.current.setCustomValidity('')
    emitChange(event, iso)
  }

  const handleTextChange = (event: ChangeEvent<HTMLInputElement>) => {
    const display = formatPartialDate(event.target.value)
    setDisplayValue(display)
    const iso = parseDateToIso(display)
    if (!display) {
      updateDate(event, '', '')
      return
    }

    if (!iso) {
      event.currentTarget.setCustomValidity(display.length === 10
        ? 'Enter a valid date in dd-mm-yyyy format.'
        : '')
      return
    }
    if ((min && iso < min) || (max && iso > max)) {
      event.currentTarget.setCustomValidity('Date is outside the allowed range.')
      return
    }

    updateDate(event, iso, formatDateDDMMYYYY(iso))
  }

  const handleTextBlur: FocusEventHandler<HTMLInputElement> = (event) => {
    const parsed = parseDateToIso(displayValue)
    if (!displayValue || !parsed || (min && parsed < min) || (max && parsed > max)) {
      event.currentTarget.setCustomValidity(
        displayValue && (!parsed || (min && parsed < min) || (max && parsed > max))
          ? 'Enter a valid date in dd-mm-yyyy format.'
          : '',
      )
    }
    onBlur?.(event)
  }

  const handleCalendarChange = (event: ChangeEvent<HTMLInputElement>) => {
    const iso = event.target.value
    updateDate(event, iso, formatDateDDMMYYYY(iso))
  }

  const wrapperClass = `relative min-w-0 ${className.split(/\s+/).includes('w-full') ? 'w-full' : 'inline-block'}`

  return (
    <div className={wrapperClass}>
      <input
        {...inputProps}
        ref={setRefs}
        type="text"
        name={onChange ? name : undefined}
        value={displayValue}
        placeholder={placeholder}
        required={required}
        disabled={disabled}
        readOnly={readOnly}
        maxLength={10}
        pattern="\d{2}-\d{2}-\d{4}"
        inputMode="numeric"
        className={`${className} pr-9`}
        onChange={handleTextChange}
        onBlur={handleTextBlur}
        onInvalid={onInvalid}
      />
      <button
        type="button"
        aria-label={`Choose ${name || 'date'}`}
        disabled={disabled || readOnly}
        onClick={() => {
          try {
            calendarRef.current?.showPicker()
          } catch {
            calendarRef.current?.focus()
          }
        }}
        className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-500 disabled:cursor-not-allowed"
      >
        <CalendarDays size={16} aria-hidden="true" />
      </button>
      <input
        ref={calendarRef}
        type="date"
        name={!onChange ? name : undefined}
        tabIndex={-1}
        aria-hidden="true"
        value={isoValue}
        min={min}
        max={max}
        disabled={disabled || readOnly}
        onChange={handleCalendarChange}
        className="pointer-events-none absolute h-px w-px opacity-0"
      />
    </div>
  )
})

export default DateInput
