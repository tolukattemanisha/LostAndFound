import { useCallback, useEffect, useState } from "react"
import { Link, useNavigate } from "react-router-dom"
import { BeatLoader } from "react-spinners"
import { useAuth } from "../context/useAuth"
import { API_BASE_URL, parseJsonSafe, resolveImageUrl } from "../config/api"

const TEN_MINUTES_MS = 10 * 60 * 1000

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
  const [openItems, setOpenItems] = useState([])
  const [searchSummaries, setSearchSummaries] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [isSearching, setIsSearching] = useState(false)
  const [searchStatusText, setSearchStatusText] = useState("")
  const [searchError, setSearchError] = useState("")

  const runSearchForItems = useCallback(async (itemsToSearch) => {
    if (!token) {
      navigate("/login")
      return
    }
    if (!itemsToSearch || itemsToSearch.length === 0) {
      setSearchError("You do not have any open items to search.")
      return
    }

    setSearchError("")
    setIsSearching(true)
    setSearchStatusText(
      `AI is comparing ${itemsToSearch.length} ${itemsToSearch.length === 1 ? "item" : "items"}...`
    )

    try {
      const summaries = []
      const latestReturnedMatches = []

      for (const item of itemsToSearch) {
        if (!item?._id) continue
        const res = await fetch(`${API_BASE_URL}/api/items/${item._id}/find-matches`, {
          method: "POST",
          headers: { Authorization: `Bearer ${token}` },
        })
        if (res.status === 401 || res.status === 403) {
          logout()
          navigate("/login")
          return
        }
        const data = await parseJsonSafe(res)
        if (!res.ok) {
          if (res.status === 429) {
            setSearchError("Too many searches, try again later")
          } else {
            setSearchError(
              data.message || data.error || `Failed to run AI search (HTTP ${res.status})`
            )
          }
          return
        }

        summaries.push({
          itemId: data.itemId || item._id,
          title: data.title || item.title,
          oppositeType: data.oppositeType || (item.type === "lost" ? "found" : "lost"),
          comparedCount: Number(data.comparedCount ?? 0),
          bestScore: Number(data.bestScore ?? 0),
        })

        if (Array.isArray(data.matches)) {
          latestReturnedMatches.push(...data.matches)
        }
      }

      if (summaries.length > 0) {
        setSearchSummaries((prev) => {
          const map = new Map(prev.map((s) => [s.itemId, s]))
          for (const s of summaries) map.set(s.itemId, s)
          return Array.from(map.values())
        })
      }

      const [matchesRes, notifRes, myItemsRes] = await Promise.all([
        fetch(`${API_BASE_URL}/api/matches/mine`, {
          headers: { Authorization: `Bearer ${token}` },
        }),
        fetch(`${API_BASE_URL}/api/notifications`, {
          headers: { Authorization: `Bearer ${token}` },
        }),
        fetch(`${API_BASE_URL}/api/items/my-items`, {
          headers: { Authorization: `Bearer ${token}` },
        }),
      ])

      const matchesData = await parseJsonSafe(matchesRes)
      const notifData = await parseJsonSafe(notifRes)
      const myItemsData = await parseJsonSafe(myItemsRes)

      if (Array.isArray(matchesData)) {
        setMatches(matchesData)
      } else if (latestReturnedMatches.length > 0) {
        setMatches(latestReturnedMatches)
      }
      if (Array.isArray(notifData?.notifications)) setNotifications(notifData.notifications)
      if (Array.isArray(myItemsData)) {
        setOpenItems(myItemsData.filter((i) => !i.status || i.status === "open"))
      }

      window.dispatchEvent(new Event("notifications-updated"))
    } catch (err) {
      console.error(err)
      setSearchError("Could not reach the server to run AI search.")
    } finally {
      setIsSearching(false)
      setSearchStatusText("")
    }
  }, [token, logout, navigate])

  useEffect(() => {
    if (!token) {
      navigate("/login")
      return
    }

    const loadData = async () => {
      try {
        const [matchesRes, notifRes, myItemsRes] = await Promise.all([
          fetch(`${API_BASE_URL}/api/matches/mine`, {
            headers: { Authorization: `Bearer ${token}` },
          }),
          fetch(`${API_BASE_URL}/api/notifications`, {
            headers: { Authorization: `Bearer ${token}` },
          }),
          fetch(`${API_BASE_URL}/api/items/my-items`, {
            headers: { Authorization: `Bearer ${token}` },
          }),
        ])

        if (
          matchesRes.status === 401 ||
          matchesRes.status === 403 ||
          notifRes.status === 401 ||
          notifRes.status === 403 ||
          myItemsRes.status === 401 ||
          myItemsRes.status === 403
        ) {
          logout()
          navigate("/login")
          return
        }

        const matchesData = await parseJsonSafe(matchesRes)
        const notifData = await parseJsonSafe(notifRes)
        const myItemsData = await parseJsonSafe(myItemsRes)

        const savedMatches = Array.isArray(matchesData) ? matchesData : []
        const userItems = Array.isArray(myItemsData) ? myItemsData : []
        const userOpenItems = userItems.filter((i) => !i.status || i.status === "open")

        setMatches(savedMatches)
        setNotifications(Array.isArray(notifData?.notifications) ? notifData.notifications : [])
        setOpenItems(userOpenItems)
        setIsLoading(false)

        const matchedItemIds = new Set()
        for (const m of savedMatches) {
          if (m.lostItem?._id) matchedItemIds.add(String(m.lostItem._id))
          if (m.foundItem?._id) matchedItemIds.add(String(m.foundItem._id))
        }

        const now = Date.now()
        const needsSearch = userOpenItems.filter((item) => {
          const hasMatch = matchedItemIds.has(String(item._id))
          const lastSearched = item.lastMatchedAt ? new Date(item.lastMatchedAt).getTime() : 0
          const stale = !lastSearched || now - lastSearched > TEN_MINUTES_MS
          return !hasMatch || stale
        })

        if (needsSearch.length > 0) {
          await runSearchForItems(needsSearch)
        }
      } catch (err) {
        console.error(err)
        setSearchError("Failed to load matches from the server.")
        setIsLoading(false)
      }
    }

    loadData()
  }, [token, logout, navigate, runSearchForItems])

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
      <div className="flex justify-center items-center min-h-[calc(100vh-5rem)]" role="status" aria-live="polite">
        <BeatLoader color="#DC2626" />
        <span className="sr-only">Loading matches...</span>
      </div>
    )
  }

  const unreadNotifications = notifications.filter((n) => !n.read)

  return (
    <div className="min-h-[calc(100vh-5rem)] bg-[#FAFAFA] pt-10 pb-16 px-4 sm:px-6">
      <div className="max-w-5xl mx-auto space-y-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-red-600 mb-1">
              AI Matching
            </p>
            <h1 className="text-3xl font-bold text-gray-900">Your Matches</h1>
          </div>

          <button
            type="button"
            onClick={() => runSearchForItems(openItems)}
            disabled={isSearching}
            className="px-5 py-2.5 rounded-full text-xs font-semibold bg-red-800 text-white hover:bg-red-900 transition disabled:opacity-50"
          >
            {isSearching ? "Searching..." : "Run AI search"}
          </button>
        </div>

        {isSearching && (
          <div
            role="status"
            aria-live="polite"
            className="bg-red-50 border border-red-200 text-red-800 text-sm font-medium rounded-xl px-4 py-3"
          >
            {searchStatusText}
          </div>
        )}

        {searchError && (
          <div
            role="alert"
            className="bg-red-100 border border-red-300 text-red-900 text-sm font-medium rounded-xl px-4 py-3"
          >
            {searchError}
          </div>
        )}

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

        {/* MATCHES LIST OR DIAGNOSTIC EMPTY STATE */}
        {matches.length === 0 ? (
          <section aria-labelledby="empty-matches-heading" className="bg-white rounded-2xl border border-gray-100 p-8 space-y-4">
            <h2 id="empty-matches-heading" className="text-base font-semibold text-gray-900">
              No strong matches found yet
            </h2>

            {openItems.length === 0 ? (
              <p className="text-sm text-gray-600">
                You do not have any open lost or found items yet. Post an item to start AI matching.
              </p>
            ) : searchSummaries.length > 0 ? (
              <ul className="space-y-2.5">
                {searchSummaries.map((summary) => (
                  <li
                    key={summary.itemId}
                    className="text-sm text-gray-700 bg-gray-50 border border-gray-100 rounded-xl px-4 py-3"
                  >
                    Compared <span className="font-semibold text-gray-900">{summary.title}</span> with{" "}
                    {summary.comparedCount} {summary.oppositeType} item{summary.comparedCount === 1 ? "" : "s"}.{" "}
                    Best similarity: <span className="font-semibold">{summary.bestScore}%</span>.{" "}
                    Nothing above the threshold yet. We&apos;ll notify you when a similar item is posted.
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-gray-600">
                {isSearching
                  ? "Comparing your open items against campus listings..."
                  : `You have ${openItems.length} open item(s). Click "Run AI search" to compare against recent campus listings.`}
              </p>
            )}
          </section>
        ) : (
          <div className="space-y-6">
            {matches.map((match) => {
              const scoreLabel = getScoreLabel(match.score)
              const breakdown = match.breakdown || {}
              const sharedAttributes = Array.isArray(match.sharedAttributes) ? match.sharedAttributes : []
              const differences = Array.isArray(match.imageVerdict?.differences)
                ? match.imageVerdict.differences
                : []
              const confidencePct = Math.round((match.imageVerdict?.confidence ?? 0) * 100)
              const counterpartItem = match.lostItem?.isOwner ? match.foundItem : match.lostItem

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
                        Visual confidence: <span className="font-semibold text-gray-700">{confidencePct}%</span> •{" "}
                        Status: <span className="uppercase font-medium">{match.status}</span>
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      {counterpartItem?._id && (
                        <Link
                          to={`/item/${counterpartItem._id}`}
                          className="px-4 py-2 rounded-full text-xs font-semibold border border-gray-200 text-gray-700 hover:border-red-300 hover:text-red-700 transition"
                        >
                          View item details
                        </Link>
                      )}
                      {match.lostItem?.isOwner && (
                        <Link
                          to={`/verify/${match._id}`}
                          className="px-4 py-2 rounded-full text-xs font-semibold bg-red-800 text-white hover:bg-red-900 transition"
                        >
                          {match.status === "verified" ? "View finder contact" : "This is mine, verify"}
                        </Link>
                      )}
                    </div>
                  </div>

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
                            onError={(e) => {
                              e.currentTarget.style.display = "none"
                            }}
                            className="w-24 h-24 rounded-lg object-cover shrink-0 border border-gray-200 bg-gray-100"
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

                  {/* SHARED ATTRIBUTES */}
                  {sharedAttributes.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-semibold text-gray-700">Shared attributes:</span>
                      {sharedAttributes.map((attr, idx) => (
                        <span
                          key={idx}
                          className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200"
                        >
                          {attr}
                        </span>
                      ))}
                    </div>
                  )}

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

                  {/* POSSIBLE DIFFERENCES */}
                  {differences.length > 0 && (
                    <div className="bg-amber-50/70 border border-amber-200 rounded-lg px-3.5 py-2.5 text-xs">
                      <h3 className="font-semibold text-amber-900 mb-1">Possible differences</h3>
                      <ul className="list-disc list-inside space-y-0.5 text-amber-800">
                        {differences.map((diff, idx) => (
                          <li key={idx}>{diff}</li>
                        ))}
                      </ul>
                    </div>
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
