const WEEKDAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']

export function WeekdayPicker({
  legend,
  value,
  onChange,
}: {
  legend: string
  value: number[]
  onChange: (days: number[]) => void
}) {
  return (
    <fieldset className="field">
      <legend>{legend}</legend>
      <div className="chips">
        {WEEKDAYS.map((label, d) => (
          <label key={d} className="chip">
            <input
              type="checkbox"
              checked={value.includes(d)}
              onChange={() =>
                onChange(
                  value.includes(d)
                    ? value.filter((x) => x !== d)
                    : [...value, d],
                )
              }
            />
            {label}
          </label>
        ))}
      </div>
    </fieldset>
  )
}
