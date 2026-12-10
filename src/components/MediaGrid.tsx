import { isImageUrl, isVideoUrl } from '../utils/media'

/** Fotos e vídeos anexados. Com `onRemove`, cada item pode ser removido. */
export function MediaGrid({
  urls,
  disabled,
  onRemove,
}: {
  urls: string[]
  disabled?: boolean
  onRemove?: (url: string) => void
}) {
  if (urls.length === 0) return null
  return (
    <div className="training-media-grid" aria-label="Mídias anexadas">
      {urls.map((url) => (
        <div key={url} className="training-media-item">
          <MediaPreview url={url} />
          {onRemove && (
            <button
              type="button"
              className="training-media-remove"
              disabled={disabled}
              onClick={() => onRemove(url)}
              aria-label="Remover mídia"
            >
              Remover
            </button>
          )}
        </div>
      ))}
    </div>
  )
}

function MediaPreview({ url }: { url: string }) {
  if (isVideoUrl(url)) {
    return (
      <video
        className="training-media-preview"
        src={url}
        controls
        preload="metadata"
      />
    )
  }
  return (
    <a href={url} target="_blank" rel="noreferrer" aria-label="Abrir mídia">
      {isImageUrl(url) ? (
        <img
          className="training-media-preview"
          src={url}
          alt="Mídia anexada"
          loading="lazy"
          decoding="async"
        />
      ) : (
        <span className="training-media-fallback">
          <span className="pill pill-soft pill-tiny">Abrir mídia</span>
        </span>
      )}
    </a>
  )
}
