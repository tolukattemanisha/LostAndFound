import { useState, useEffect } from "react"
import { useNavigate } from "react-router-dom"
import { BeatLoader } from "react-spinners"
import { useAuth } from "../context/AuthContext"
import { API_BASE_URL, parseJsonSafe } from "../config/api"


const MyPostsPage = () => {
  const navigate = useNavigate()
  const [myItems, setMyItems] = useState([])
  const [isLoading, setIsLoading] = useState(true)

  const { token, logout } = useAuth()

  useEffect(() => {
    if (!token) {
      navigate("/login")
      return
    }

    const getMyItems = async () => {
      try {
        const response = await fetch(`${API_BASE_URL}/api/items/my-items`, {
          headers: {
            "Authorization": `Bearer ${token}`
          }
        })

        if (response.status === 401 || response.status === 403) {
          logout()
          navigate("/login")
          return
        }

        const data = await parseJsonSafe(response)
        if (!response.ok || !Array.isArray(data)) {
          setMyItems([])
          setIsLoading(false)
          return
        }

        const formattedData = data.map(each => ({
          id: each._id,
          title: each.title,
          description: each.description,
          type: each.type,
          status: each.status || "open",
          category: each.aiAttributes?.category || "other",
          date: new Date(each.date).toLocaleDateString("en-IN", {
            day: "numeric",
            month: "short",
            year: "numeric"
          }),
          locationText: each.locationText || each.reportedAt || "",
          eventTime: each.eventTime || "",
          collectFrom: each.collectFrom,
          contactName: each.contactName,
          contactPhone: each.contactPhone,
          privateDetails: each.privateDetails || "",
          visibleText: each.aiAttributes?.visibleText || "",
        }))

        setMyItems(formattedData)
      } catch (err) {
        console.error(err)
      } finally {
        setIsLoading(false)
      }
    }

    getMyItems()
  }, [token, logout, navigate])

  const handleDelete = async (itemId) => {
    const confirmed = window.confirm("Are you sure you want to delete this post?")
    if (!confirmed) return

    const res = await fetch(`${API_BASE_URL}/api/items/${itemId}`, {
      method: "DELETE",
      headers: {
        "Authorization": `Bearer ${token}`
      }
    })

    if (res.ok) {
      setMyItems(prev => prev.filter(item => item.id !== itemId))
    }
  }

  if (isLoading) {
    return (
      <div className="flex justify-center items-center min-h-[calc(100vh-5rem)]" role="status" aria-live="polite">
        <BeatLoader color="#DC2626" />
        <span className="sr-only">Loading your posts...</span>
      </div>
    )
  }

  return (
    <div className="min-h-[calc(100vh-5rem)] bg-[#FAFAFA] pt-10 pb-16 px-4 sm:px-6">
      <div className="max-w-3xl mx-auto">

        {/* HEADING */}
        <div className="mb-10">
          <p className="font-inter text-[10px] font-semibold uppercase tracking-[0.18em] text-red-500 mb-2">
            Dashboard
          </p>
          <h1 className="font-jakarta text-[28px] font-bold tracking-[-0.6px] text-gray-900 leading-tight">
            My Posts
          </h1>
          <p className="font-inter text-[12px] font-medium text-gray-600 mt-1">
            {myItems.length} {myItems.length === 1 ? "item" : "items"} posted
          </p>
        </div>

        {myItems.length === 0 ? (
          <div className="text-center py-24">
            <p className="text-4xl mb-3">📭</p>
            <p className="font-inter text-sm font-medium text-gray-500">
              You haven't posted anything yet.
            </p>
            <button
              onClick={() => navigate("/Post")}
              className="font-inter mt-5 px-5 py-2 rounded-full text-sm font-semibold bg-linear-to-r from-red-600 to-rose-500 text-white shadow-sm hover:scale-105 transition-all duration-200"
            >
              Post your first item
            </button>
          </div>
        ) : (
          <div className="grid gap-3">

            {myItems.map(item => (
              <div
                key={item.id}
                className="bg-white rounded-2xl border border-gray-100 hover:border-red-100 hover:shadow-[0_6px_24px_rgba(185,28,28,0.07)] transition-all duration-300 px-6 py-5"
              >
                <div className="flex justify-between items-start gap-4">

                  {/* LEFT CONTENT */}
                  <div className="flex-1 min-w-0">

                    <div className="flex items-center gap-2 mb-2">

                      {/* BADGE */}
                      <span
                        className={`font-inter inline-block px-2.5 py-0.5 text-[9.5px] font-bold rounded-full tracking-widest uppercase ${
                          item.type === "lost"
                            ? "bg-red-100 text-red-800"
                            : "bg-emerald-100 text-emerald-800"
                        }`}
                      >
                        {item.type}
                      </span>

                      {/* DATE */}
                      <p className="font-inter text-[11px] font-medium text-gray-500">
                        {item.date}
                      </p>

                    </div>

                    {/* TITLE */}
                    <h2 className="font-jakarta text-[16px] font-bold tracking-[-0.3px] text-gray-900 leading-snug truncate">
                      {item.title}
                    </h2>

                    {/* DESCRIPTION */}
                    <p className="font-inter text-[13px] text-gray-500 mt-1 line-clamp-2 leading-relaxed">
                      {item.description}
                    </p>

                    {/* EXTRA DETAILS */}
                    {(item.locationText || item.collectFrom || item.contactName || item.contactPhone || item.privateDetails || item.visibleText) && (
                      <div className="mt-3 pt-3 border-t border-gray-100 flex flex-wrap gap-x-5 gap-y-1">

                        {item.locationText && (
                          <p className="font-inter text-[12px] text-gray-500">
                            <span className="font-semibold text-gray-700">Location: </span>
                            {item.locationText}
                          </p>
                        )}

                        {item.collectFrom && (
                          <p className="font-inter text-[12px] text-gray-500">
                            <span className="font-semibold text-gray-700">Collect From: </span>
                            {item.collectFrom}
                          </p>
                        )}

                        {item.contactName && (
                          <p className="font-inter text-[12px] text-gray-500">
                            <span className="font-semibold text-gray-700">Contact: </span>
                            {item.contactName}
                          </p>
                        )}

                        {item.contactPhone && (
                          <p className="font-inter text-[12px] text-gray-500">
                            <span className="font-semibold text-gray-700">Phone: </span>
                            {item.contactPhone}
                          </p>
                        )}

                        {item.privateDetails && (
                          <p className="font-inter text-[12px] text-gray-500">
                            <span className="font-semibold text-gray-700">Private Details: </span>
                            {item.privateDetails}
                          </p>
                        )}

                        {item.visibleText && (
                          <p className="font-inter text-[12px] text-gray-500">
                            <span className="font-semibold text-gray-700">Visible Text: </span>
                            {item.visibleText}
                          </p>
                        )}

                      </div>
                    )}

                  </div>

                  {/* RIGHT ACTIONS */}
                  <div className="flex flex-col gap-2 shrink-0">

                    <button
                      onClick={() => navigate(`/item/${item.id}`)}
                      className="font-inter px-4 py-1.5 text-[12px] font-semibold rounded-full border border-gray-200 bg-white text-gray-600 hover:border-red-300 hover:text-red-600 transition-all duration-200"
                    >
                      Edit
                    </button>

                    <button
                      onClick={() => handleDelete(item.id)}
                      className="font-inter px-4 py-1.5 text-[12px] font-semibold rounded-full bg-red-50 text-red-600 border border-red-100 hover:bg-red-800 hover:text-white hover:border-red-600 transition-all duration-200"
                    >
                      Delete
                    </button>

                  </div>

                </div>
              </div>
            ))}

          </div>
        )}

      </div>
    </div>
  )
}

export default MyPostsPage