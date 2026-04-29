import { Link } from "react-router-dom"

const ItemCard = ({ itemDetails }) => {
  const { title, description, type, id, date, image } = itemDetails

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
<div className="relative h-40 w-full bg-gray-50 rounded-t-2xl">
            <img
              src={image}
              alt={title}
              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
            />

            {/* gradient overlay */}
          <div className="absolute inset-0 bg-linear
            -to-t from-black/40 via-black/10 to-transparent" />

            {/* BADGE ON IMAGE */}
            <span
              className={`absolute -bottom-2 -right-2 px-3 py-1 text-[11px] font-semibold rounded-full 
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

          {/* DATE */}
          <p className="text-[11px] text-gray-400 mb-1 font-medium tracking-wide">
            {date}
          </p>

          {/* TITLE */}
          <h3 className="text-m font-bold text-gray-900 leading-snug group-hover:text-red-700 transition-colors duration-200">
            {title}
          </h3>

          {/* DESCRIPTION */}
          <p className="text-xs text-gray-500 mt-1.5 leading-relaxed line-clamp-2 font-semibold">
            {description}
          </p>

        </div>
      </Link>
    </li>
  )
}

export default ItemCard