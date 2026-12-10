import { useState } from 'react'

/** Botão de exclusão em dois toques, sem diálogo do navegador. */
export function ConfirmButton({
  label,
  confirmLabel,
  disabled,
  onConfirm,
}: {
  label: string
  confirmLabel: string
  disabled?: boolean
  onConfirm: () => void
}) {
  const [asking, setAsking] = useState(false)

  if (!asking) {
    return (
      <button
        type="button"
        className="btn-ghost btn-danger"
        disabled={disabled}
        onClick={() => setAsking(true)}
      >
        {label}
      </button>
    )
  }

  return (
    <span className="btn-row">
      <button
        type="button"
        className="btn-ghost btn-danger"
        disabled={disabled}
        onClick={() => {
          setAsking(false)
          onConfirm()
        }}
      >
        {confirmLabel}
      </button>
      <button
        type="button"
        className="btn-ghost"
        disabled={disabled}
        onClick={() => setAsking(false)}
      >
        Cancelar
      </button>
    </span>
  )
}
