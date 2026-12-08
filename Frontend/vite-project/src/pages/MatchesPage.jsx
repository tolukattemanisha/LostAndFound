import { useEffect, useState } from "react"
import { Link, useNavigate } from "react-router-dom"
import { BeatLoader } from "react-spinners"
import { useAuth } from "../context/AuthContext"
import { API_BASE_URL, parseJsonSafe, resolveImageUrl } from "../config/api"

const getScoreLabel = (score) => {
  if (score >= 75) return "Strong match"
  if (score >= 50) return "Possible match"
  return "Weak match"
}

const MatchesPage = () => {
  const navigate = useNavigate()
  const { token, logout } = useAuth()

  const [matches, setMatches] = useState([])
  const [notifications, setNotifications] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [verifyNoticeId, setVerifyNoticeId] = useState(null)

  useEffect(() => {
    if (!token) {
      navigate("/login")
      return
    }

    const loadData = async () => {
      try {
        const [matchesRes, notifRes] = await Promise.all([
          fetch(`${API_BASE_URL}/api/matches/mine`, {
            headers: { Authorization: `Bearer ${token}` },
          }),
          fetch(`${API_BASE_URL}/api/notifications`, {
            headers: { Authorization: `Bearer ${token}` },
          }),
        ])

        if (matchesRes.status === 401 || matchesRes.status === 403 || notifRes.status === 401 || notifRes.status === 403) {
          logout()
          navigate("/login")
          return
        }

        const matchesData = await parseJsonSafe(matchesRes)
        const notifData = await parseJsonSafe(notifRes)

        setMatches(Array.isArray(matchesData) ? matchesData : [])
        setNotifications(Array.isArray(notifData?.notifications) ? notifData.notifications : [])
      } catch (err) {
        console.error(err)
      } finally {
        setIsLoading(false)
      }
    }

    loadData()
  }, [token, logout, navigate])

  const handleMarkRead = async (notifId) => {
    try {
      const res = await fetch(`${API_BASE_URL}/api/notifications/${notifId}/read`, {
        method: "PATCH",
        headers: { Authorization: `Bearer ${token}` },
      })
      if (res.ok) {
        setNotifications((prev) =>
          prev.map((n) => (n._id === notifId ? { ...n, read: true } : n))
        )
        window.dispatchEvent(new Event("notifications-updated"))
      }
    } catch (err) {
      console.error(err)
    }
  }

  if (isLoading) {
    return (
      <div className="flex justify-center items-center min-h-screen">
        <BeatLoader color="#DC2626" />
      </div>
    )
  }

  const unreadNotifications = notifications.filter((n) => !n.read)

  return (
    <div className="min-h-screen bg-[#FAFAFA] pt-24 pb-16 px-4 sm:px-6">
      <div className="max-w-5xl mx-auto space-y-8">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-red-600 mb-1">
            AI Matching
          </p>
          <h1 className="text-3xl font-bold text-gray-900">Your Matches</h1>
        </div>

        {/* NOTIFICATIONS */}
        {unreadNotifications.length > 0 && (
          <section aria-labelledby="notifications-heading" className="bg-white rounded-2xl border border-red-100 p-5 shadow-sm">
            <h2 id="notifications-heading" className="text-sm font-semibold text-gray-900 mb-3">
              Notifications ({unreadNotifications.length} unread)
            </h2>
            <ul className="space-y-2">
              {unreadNotifications.map((notif) => (
                <li
                  key={notif._id}
                  className="flex items-center justify-between gap-4 bg-red-50/50 rounded-xl px-4 py-2.5 text-sm"
                >
                  <span className="text-gray-800">{notif.message}</span>
                  <button
                    type="button"
                    onClick={() => handleMarkRead(notif._id)}
                    className="shrink-0 text-xs font-semibold text-red-700 hover:underline"
                  >
                    Mark as read
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* MATCHES LIST */}
        {matches.length === 0 ? (
          <div className="bg-white rounded-2xl border border-gray-100 p-12 text-center">
            <p className="text-gray-500 text-sm">No matches found for your items yet.</p>
          </div>
        ) : (
          <div className="space-y-6">
            {matches.map((match) => {
              const scoreLabel = getScoreLabel(match.score)
              const breakdown = match.breakdown || {}

              return (
                <article
                  key={match._id}
                  className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6 space-y-5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 pb-4">
                    <div>
                      <span className="text-lg font-bold text-gray-900">
                        {match.score}% — {scoreLabel}
                      </span>
                      <p className="text-xs text-gray-500 mt-0.5">
                        Status: <span className="uppercase font-medium">{match.status}</span>
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setVerifyNoticeId(match._id)}
                      className="px-4 py-2 rounded-full text-xs font-semibold bg-red-800 text-white hover:bg-red-900 transition"
                    >
                      Verify ownership
                    </button>
                  </div>

                  {verifyNoticeId === match._id && (
                    <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2" role="status">
                      Ownership verification flow is coming soon. Please keep your private item details confidential until verified.
                    </p>
                  )}

                  {/* SIDE-BY-SIDE ITEMS */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {[
                      { label: "Lost Item", item: match.lostItem },
                      { label: "Found Item", item: match.foundItem },
                    ].map(({ label, item }) => (
                      <div key={label} className="rounded-xl border border-gray-100 bg-gray-50/60 p-4 flex gap-4">
                        {item?.image ? (
                          <img
                            src={resolveImageUrl(item.image)}
                            alt={item.title ? `${label}: ${item.title}` : `${label} image`}
                            className="w-24 h-24 rounded-lg object-cover shrink-0 border border-gray-200"
                          />
                        ) : (
                          <div className="w-24 h-24 rounded-lg bg-gray-200 flex items-center justify-center text-xs text-gray-500 shrink-0">
                            No image
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-red-700">
                              {label} {item?.isOwner ? "(Yours)" : ""}
                            </span>
                            <span className="text-[11px] text-gray-500">{item?.category || "other"}</span>
                          </div>
                          <Link
                            to={item?._id ? `/item/${item._id}` : "#"}
                            className="block font-semibold text-gray-900 text-sm mt-1 hover:text-red-700 truncate"
                          >
                            {item?.title || "Item"}
                          </Link>
                          <p className="text-xs text-gray-600 mt-1 line-clamp-2">
                            {item?.description || "No description"}
                          </p>
                          <p className="text-[11px] text-gray-500 mt-1.5">
                            Location: {item?.locationText || "Campus"}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* SCORE BREAKDOWN */}
                  <div>
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-gray-500 mb-2">
                      Score Breakdown
                    </h3>
                    <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 text-xs">
                      <div className="bg-gray-50 rounded-lg px-2.5 py-1.5">
                        <span className="text-gray-500 block">Category</span>
                        <span className="font-semibold text-gray-800">{breakdown.category ?? 0}/20</span>
                      </div>
                      <div className="bg-gray-50 rounded-lg px-2.5 py-1.5">
                        <span className="text-gray-500 block">Attributes</span>
                        <span className="font-semibold text-gray-800">{breakdown.attributes ?? 0}/25</span>
                      </div>
                      <div className="bg-gray-50 rounded-lg px-2.5 py-1.5">
                        <span className="text-gray-500 block">Embedding</span>
                        <span className="font-semibold text-gray-800">{breakdown.embedding ?? 0}/25</span>
                      </div>
                      <div className="bg-gray-50 rounded-lg px-2.5 py-1.5">
                        <span className="text-gray-500 block">Text</span>
                        <span className="font-semibold text-gray-800">{breakdown.text ?? 0}/10</span>
                      </div>
                      <div className="bg-gray-50 rounded-lg px-2.5 py-1.5">
                        <span className="text-gray-500 block">Time</span>
                        <span className="font-semibold text-gray-800">{breakdown.time ?? 0}/10</span>
                      </div>
                      <div className="bg-gray-50 rounded-lg px-2.5 py-1.5">
                        <span className="text-gray-500 block">Location</span>
                        <span className="font-semibold text-gray-800">{breakdown.location ?? 0}/10</span>
                      </div>
                    </div>
                  </div>

                  {/* EVIDENCE SENTENCE */}
                  {(match.imageVerdict?.evidence || match.reason) && (
                    <p className="text-xs text-gray-700 bg-gray-50 border border-gray-100 rounded-lg px-3.5 py-2.5">
                      <span className="font-semibold text-gray-900">Visual comparison evidence: </span>
                      {match.imageVerdict?.evidence || match.reason}
                    </p>
                  )}
                </article>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}

export default MatchesPage
