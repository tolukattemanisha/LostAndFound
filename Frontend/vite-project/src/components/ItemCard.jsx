import { useState } from "react"
import { Link } from "react-router-dom"
import { resolveImageUrl } from "../config/api"

const ItemCard = ({ itemDetails }) => {
  const { title, description, type, id, date, image, category, locationText, status, isSensitive } = itemDetails
  const [failedSrc, setFailedSrc] = useState("")

  const resolvedImage = resolveImageUrl(image)
  const showImage = Boolean(resolvedImage && failedSrc !== resolvedImage)

  return (
    <li>
      <Link
        to={`/item/${id}`}
        className="group block bg-white rounded-2xl border border-gray-100 
        shadow-[0_6px_20px_rgba(0,0,0,0.05)] 
        hover:shadow-[0_12px_40px_rgba(0,0,0,0.1)] 
        hover:-translate-y-1 transition-all duration-300 overflow-hidden"
      >

        {/* IMAGE */}
        {image && (
          <div className="relative h-40 w-full bg-gray-100 rounded-t-2xl overflow-hidden">
            {showImage ? (
              <img
                src={resolvedImage}
                alt={title ? `${title} (${type})` : "Reported item photo"}
                onError={() => setFailedSrc(resolvedImage)}
                className={`w-full h-full object-cover group-hover:scale-105 transition-transform duration-500 ${isSensitive ? "blur-sm" : ""}`}
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-xs font-medium text-gray-500 bg-gray-100">
                Image unavailable
              </div>
            )}

            {/* gradient overlay */}
            <div className="absolute inset-0 bg-linear-to-t from-black/40 via-black/10 to-transparent" />

            {/* BADGE ON IMAGE */}
            <span
              className={`absolute bottom-2 right-2 px-3 py-1 text-[11px] font-semibold rounded-full 
              text-white tracking-wide z-10
              ${
                type === "lost"
                  ? "bg-red-600 shadow-[0_0_16px_rgba(220,38,38,0.7)]"
                  : "bg-emerald-500 shadow-[0_0_16px_rgba(16,185,129,0.7)]"
              }`}
            >
              {type.charAt(0).toUpperCase() + type.slice(1)}
            </span>
          </div>
        )}

        {/* CONTENT */}
        <div className="p-4 pt-3.5 relative">

          {/* BADGE (if no image) */}
          {!image && (
            <span
              className={`absolute bottom-3 right-3 px-3 py-1 text-[11px] font-semibold rounded-full 
              backdrop-blur-md shadow-lg border tracking-wide transition group-hover:scale-105
              ${
                type === "lost"
                  ? "bg-red-500/90 text-white border-red-300"
                  : "bg-emerald-500/90 text-white border-emerald-300"
              }`}
            >
              {type.charAt(0).toUpperCase() + type.slice(1)}
            </span>
          )}

          {/* DATE & CATEGORY */}
          <div className="flex items-center justify-between gap-2 mb-1">
            <p className="text-[11px] text-gray-600 font-medium tracking-wide">
              {date}
            </p>
            <span className="text-[10px] font-semibold uppercase tracking-wider text-gray-700 bg-gray-100 px-2 py-0.5 rounded-full">
              {category || "other"}
            </span>
          </div>

          {/* TITLE */}
          <h3 className="text-m font-bold text-gray-900 leading-snug group-hover:text-red-800 transition-colors duration-200">
            {title}
          </h3>

          {/* DESCRIPTION */}
          <p className="text-xs text-gray-700 mt-1.5 leading-relaxed line-clamp-2 font-medium">
            {description}
          </p>

          {(locationText || status) && (
            <div className="mt-2.5 flex items-center justify-between text-[11px] text-gray-700">
              <span className="truncate">{locationText ? `Location: ${locationText}` : ""}</span>
              {status && <span className="uppercase tracking-wider font-semibold">{status}</span>}
            </div>
          )}

        </div>
      </Link>
    </li>
  )
}

export default ItemCard