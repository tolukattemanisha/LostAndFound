const rawApiBaseUrl =
  import.meta.env.VITE_API_BASE_URL ||
  import.meta.env.VITE_API_URL ||
  "http://localhost:3000"

export const API_BASE_URL = rawApiBaseUrl.trim().replace(/\/+$/, "")

export const parseJsonSafe = async (response) => {
  try {
    return await response.json()
  } catch {
    return {}
  }
}

export const resolveImageUrl = (imagePath) => {
  if (!imagePath) return ""
  const trimmed = String(imagePath).trim()
  if (trimmed.startsWith("blob:") || trimmed.startsWith("data:")) {
    return trimmed
  }
  const localOriginMatch = trimmed.match(/^https?:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?(\/.*)$/i)
  if (localOriginMatch) {
    return `${API_BASE_URL}${localOriginMatch[1]}`
  }
  if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
    return trimmed
  }
  return `${API_BASE_URL}${trimmed.startsWith("/") ? "" : "/"}${trimmed}`
}
