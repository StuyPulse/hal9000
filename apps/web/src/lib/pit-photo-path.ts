const extensions: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/heic": "heic",
  "image/heif": "heif",
  "image/avif": "avif",
  "image/gif": "gif",
};

/** Built only from the photo's own IDs, so every retry of one photo writes to the same place. */
export function photoStoragePath(photo: {
  id: string;
  event_id: string;
  team_id: string;
  uploaded_by: string;
  type: string;
}) {
  return `${photo.uploaded_by}/${photo.event_id}/${photo.team_id}/${photo.id}.${extensions[photo.type] ?? "img"}`;
}

/** True when the server already has it: an earlier try arrived but its answer was lost. */
export function isAlreadyStored(error: { code?: string; message?: string }) {
  return error.code === "23505" || /already exists|duplicate/i.test(error.message ?? "");
}
