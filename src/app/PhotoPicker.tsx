import { useState, type ChangeEvent, type DragEvent } from "react";
import { getLabel, MAX_PHOTOS, MIN_PHOTOS, type Photo } from "./photos";

type Props = {
  photos: Photo[];
  loading: boolean;
  onAdd: (files: File[]) => void;
  onChange: (photos: Photo[]) => void;
};

function movePhoto(photos: Photo[], from: number, to: number): Photo[] {
  const next = [...photos];
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved);
  return next;
}

export function PhotoPicker({ photos, loading, onAdd, onChange }: Props) {
  const [dragging, setDragging] = useState(false);

  function handleSelect(event: ChangeEvent<HTMLInputElement>) {
    onAdd(Array.from(event.target.files ?? []));
    event.target.value = "";
  }

  function handleDrop(event: DragEvent) {
    event.preventDefault();
    setDragging(false);
    if (!loading) onAdd(Array.from(event.dataTransfer.files));
  }

  function handleDragOver(event: DragEvent) {
    event.preventDefault();
    setDragging(true);
  }

  return (
    <section>
      <div className="section-head">
        <h2>1. Add your photos</h2>
        {photos.length > 0 && (
          <button className="link" onClick={() => onChange([])}>
            Remove all
          </button>
        )}
      </div>
      {photos.length < MAX_PHOTOS && (
        <label
          className={dragging ? "dropzone active" : "dropzone"}
          onDragOver={handleDragOver}
          onDragLeave={() => setDragging(false)}
          onDrop={handleDrop}
        >
          <input type="file" accept="image/*,.heic,.heif" multiple disabled={loading} onChange={handleSelect} />
          <strong>{loading ? "Preparing photos…" : photos.length ? "Add more photos" : "Choose photos"}</strong>
          <span>
            {photos.length
              ? `${photos.length} of ${MAX_PHOTOS} added`
              : `12 is ideal. Anything from ${MIN_PHOTOS} to ${MAX_PHOTOS} works.`}
          </span>
        </label>
      )}
      {photos.length > 0 && (
        <ol className="photos">
          {photos.map((photo, i) => (
            <li key={photo.id}>
              <div className="thumb">
                <img src={photo.previewSrc ?? photo.src} alt={`Photo ${i + 1}`} />
                <button
                  className="remove"
                  aria-label={`Remove photo ${i + 1}`}
                  onClick={() => onChange(photos.filter((other) => other.id !== photo.id))}
                >
                  ×
                </button>
              </div>
              <input
                type="text"
                maxLength={24}
                aria-label={`Caption for photo ${i + 1}`}
                value={getLabel(photos, i)}
                onChange={(event) =>
                  onChange(photos.map((other) => (other.id === photo.id ? { ...other, label: event.target.value } : other)))
                }
              />
              <div className="move">
                <button aria-label={`Move photo ${i + 1} earlier`} disabled={i === 0} onClick={() => onChange(movePhoto(photos, i, i - 1))}>
                  ←
                </button>
                <button
                  aria-label={`Move photo ${i + 1} later`}
                  disabled={i === photos.length - 1}
                  onClick={() => onChange(movePhoto(photos, i, i + 1))}
                >
                  →
                </button>
              </div>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
