import { useState, useEffect } from 'react'
import { useParams, useNavigate, Link } from 'react-router-dom'
import { BeatLoader } from "react-spinners"
import {IoArrowBack} from 'react-icons/io5'
import { useAuth } from '../context/useAuth'
import { API_BASE_URL, parseJsonSafe, resolveImageUrl } from '../config/api'

const ItemDetailsPage = () => {
  const navigate = useNavigate()
  const { token, userCurrentData: loggedInUser } = useAuth()
  const [itemDetails, setItemDetails] = useState({})
  const [ownerMatches, setOwnerMatches] = useState([])
  const [agentLogs, setAgentLogs] = useState([])
  const [isReprocessing, setIsReprocessing] = useState(false)
  const [reprocessError, setReprocessError] = useState("")
  const [isLoading, setIsLoading] = useState(true)
  const [imgFailed, setImgFailed] = useState(false)
  const [isEditing, setIsEditing] = useState(false)
  const { id } = useParams()

  // edit form states
  const [title, setTitle] = useState("")
  const [description, setDescription] = useState("")
  const [reportedAt, setReportedAt] = useState("")
  const [collectFrom, setCollectFrom] = useState("")
  const [type, setType] = useState("")
  const [contactName, setContactName] = useState("")
  const [contactPhone, setContactPhone] = useState("")

  useEffect(() => {
    const getItems = async () => {
      const headers = token ? { Authorization: `Bearer ${token}` } : {}
      const response = await fetch(`${API_BASE_URL}/api/items/${id}`, { headers })
      const data = await response.json()
      const formattedData = {
        id: data._id,
        ownerId: data.ownerId,
        isOwner: Boolean(data.isOwner),
        isSensitive: Boolean(data.isSensitive),
        category: data.category || data.aiAttributes?.category || "other",
        status: data.status || "open",
        date: new Date(data.date).toLocaleDateString("en-IN", {
          day: "numeric",
          month: "short",
          year: "numeric"
        }),
        title: data.title,
        description: data.description,
        type: data.type,
        reportedAt: data.locationText || data.reportedAt || "",
        collectFrom: data.collectFrom || "",
        contactName: data.contactName || "",
        contactPhone: data.contactPhone || "",
        privateDetails: data.privateDetails || "",
        visibleText: data.aiAttributes?.visibleText || "",
        aiAttributes: data.aiAttributes || null,
        image: data.image,
      }

      setItemDetails(formattedData)

      // pre-fill edit form
      setTitle(data.title || "")
      setDescription(data.description || "")
      setReportedAt(data.locationText || data.reportedAt || "")
      setCollectFrom(data.collectFrom || "")
      setType(data.type || "")
      setContactName(data.contactName || "")
      setContactPhone(data.contactPhone || "")

      const ownerCheck = Boolean(data.isOwner || (loggedInUser && data.ownerId === loggedInUser.id))
      if (ownerCheck && token) {
        try {
          const [matchesRes, logsRes] = await Promise.all([
            fetch(`${API_BASE_URL}/api/items/${id}/matches`, {
              headers: { Authorization: `Bearer ${token}` },
            }),
            fetch(`${API_BASE_URL}/api/items/${id}/agent-log`, {
              headers: { Authorization: `Bearer ${token}` },
            }),
          ])
          if (matchesRes.ok) {
            const mData = await parseJsonSafe(matchesRes)
            setOwnerMatches(Array.isArray(mData) ? mData : [])
          }
          if (logsRes.ok) {
            const lData = await parseJsonSafe(logsRes)
            setAgentLogs(Array.isArray(lData) ? lData : [])
          }
        } catch (err) {
          console.error(err)
        }
      }

      setIsLoading(false)
    }
    getItems()
  }, [id, token, loggedInUser])


  const isOwner = Boolean(itemDetails.isOwner || (loggedInUser && itemDetails.ownerId === loggedInUser.id))

  const handleReprocess = async () => {
    if (!token || isReprocessing) return
    setIsReprocessing(true)
    setReprocessError("")

    try {
      const res = await fetch(`${API_BASE_URL}/api/items/${id}/reprocess`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      })
      const data = await parseJsonSafe(res)

      if (!res.ok) {
        setReprocessError(data.message || "Failed to re-run AI analysis")
        return
      }

      if (Array.isArray(data.agentLogs)) {
        setAgentLogs(data.agentLogs)
      }

      if (data.item) {
        setItemDetails((prev) => ({
          ...prev,
          title: data.item.title ?? prev.title,
          description: data.item.description ?? prev.description,
          category: data.item.aiAttributes?.category || prev.category,
          aiAttributes: data.item.aiAttributes || prev.aiAttributes,
          visibleText: data.item.aiAttributes?.visibleText || prev.visibleText,
        }))
      }

      const matchesRes = await fetch(`${API_BASE_URL}/api/items/${id}/matches`, {
        headers: { Authorization: `Bearer ${token}` },
      })
      if (matchesRes.ok) {
        const mData = await parseJsonSafe(matchesRes)
        setOwnerMatches(Array.isArray(mData) ? mData : [])
      }
      window.dispatchEvent(new Event("notifications-updated"))
    } catch {
      setReprocessError("Cannot connect to backend server")
    } finally {
      setIsReprocessing(false)
    }
  }

  const handleDelete = async () => {
    // const token = localStorage.getItem("token")
    const res = await fetch(`${API_BASE_URL}/api/items/${id}`, {
      method: "DELETE",
      headers: {
        "Authorization": `Bearer ${token}`
      }
    })
    if (res.ok) {
      navigate("/")
    }
  }

  const handleUpdate = async (e) => {
    e.preventDefault()
    // const token = localStorage.getItem("token")

    const updatedItem = {
      title,
      description,
      locationText: reportedAt,
      reportedAt,
      collectFrom,
      type,
      contactName,
      contactPhone
    }

    const res = await fetch(`${API_BASE_URL}/api/items/${id}`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${token}`
      },
      body: JSON.stringify(updatedItem)
    })

    if (res.ok) {
      setItemDetails(prev => ({
        ...prev,
        ...updatedItem
      }))
      setIsEditing(false)
    }
  }

  const renderEditForm = () => (
    <div className="max-w-2xl mx-auto p-6 bg-white shadow-lg rounded-lg mt-6 border border-gray-200">
      <h1 className="text-2xl font-bold text-gray-900 mb-4">Edit Item</h1>
      <form onSubmit={handleUpdate} className="space-y-4">

        <div>
          <label htmlFor="edit-title" className="block text-sm font-semibold text-gray-700 mb-1">Title</label>
          <input
            id="edit-title"
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-900"
            required
          />
        </div>

        <div>
          <label htmlFor="edit-description" className="block text-sm font-semibold text-gray-700 mb-1">Description</label>
          <textarea
            id="edit-description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-900"
            rows="3"
          />
        </div>

        <div>
          <label htmlFor="edit-location" className="block text-sm font-semibold text-gray-700 mb-1">Location</label>
          <input
            id="edit-location"
            type="text"
            value={reportedAt}
            onChange={(e) => setReportedAt(e.target.value)}
            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-900"
            required
          />
        </div>

        <div>
          <label htmlFor="edit-collect" className="block text-sm font-semibold text-gray-700 mb-1">Collect From</label>
          <input
            id="edit-collect"
            type="text"
            value={collectFrom}
            onChange={(e) => setCollectFrom(e.target.value)}
            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-900"
          />
        </div>

        <div>
          <span className="block text-sm font-semibold text-gray-700 mb-1">Type</span>
          <div className="flex gap-6">
            <label htmlFor="edit-type-lost" className="flex items-center cursor-pointer">
              <input
                id="edit-type-lost"
                type="radio"
                value="lost"
                checked={type === "lost"}
                onChange={(e) => setType(e.target.value)}
                className="w-4 h-4"
              />
              <span className="ml-2 text-gray-700">Lost</span>
            </label>
            <label htmlFor="edit-type-found" className="flex items-center cursor-pointer">
              <input
                id="edit-type-found"
                type="radio"
                value="found"
                checked={type === "found"}
                onChange={(e) => setType(e.target.value)}
                className="w-4 h-4"
              />
              <span className="ml-2 text-gray-700">Found</span>
            </label>
          </div>
        </div>

        <div>
          <label htmlFor="edit-contact-name" className="block text-sm font-semibold text-gray-700 mb-1">Contact Name</label>
          <input
            id="edit-contact-name"
            type="text"
            value={contactName}
            onChange={(e) => setContactName(e.target.value)}
            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-900"
          />
        </div>

        <div>
          <label htmlFor="edit-contact-phone" className="block text-sm font-semibold text-gray-700 mb-1">Phone</label>
          <input
            id="edit-contact-phone"
            type="tel"
            value={contactPhone}
            onChange={(e) => setContactPhone(e.target.value)}
            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-900"
            required
          />
        </div>

        <div className="flex gap-3 mt-4">
          <button
            type="submit"
            className="px-6 py-2 bg-red-900 text-white rounded-lg hover:bg-red-800"
          >
            Save
          </button>
          <button
            type="button"
            onClick={() => setIsEditing(false)}
            className="px-6 py-2 border border-gray-400 text-gray-700 rounded-lg hover:bg-gray-100"
          >
            Cancel
          </button>
        </div>

      </form>
    </div>
  )

  const renderItemDetails = () => {
    const {
      date,
      title,
      description,
      type,
      category,
      status,
      reportedAt,
      collectFrom,
      contactName,
      contactPhone,
      privateDetails,
      visibleText,
      aiAttributes,
      isSensitive,
    } = itemDetails

    const confidencePercent = Math.round((aiAttributes?.confidence ?? 0) * 100)
    const confidenceLabel =
      confidencePercent >= 80
        ? "High confidence"
        : confidencePercent >= 50
          ? "Medium confidence"
          : "Low confidence"

    return (
     <div className="max-w-2xl mx-auto mt-6 bg-white rounded-2xl 
     shadow-[0_20px_60px_rgba(0,0,0,0.08)] border border-gray-200 overflow-hidden">

  {itemDetails.image && (
    imgFailed ? (
      <div className="w-full h-64 bg-gray-100 flex items-center justify-center text-sm text-gray-500">
        Image unavailable
      </div>
    ) : (
      <img
        src={resolveImageUrl(itemDetails.image)}
        alt={itemDetails.title || "Reported item image"}
        onError={() => setImgFailed(true)}
        className={`w-full h-64 object-cover ${!isOwner && isSensitive ? "blur-sm" : ""}`}
      />
    )
  )}

  <div className="p-6">

    {/* HEADER */}
    <div className="flex items-center justify-between mb-4">
      <h1 className="text-xl font-semibold text-gray-900">
        {title}
      </h1>

      <span
        className={`px-3 py-1 text-xs font-semibold rounded-full ${
          type === "lost"
            ? "bg-red-50 text-red-600"
            : "bg-emerald-50 text-emerald-600"
        }`}
      >
        {type}
      </span>
    </div>

    {/* DESCRIPTION */}
    <p className="text-gray-500 text-sm leading-relaxed mb-6">
      {description}
    </p>

    {/* INFO GRID */}
    <div className="grid grid-cols-2 gap-y-3 text-sm">

      <p><span className="text-gray-600">Date:</span> <span className="text-gray-700 font-medium">{date}</span></p>

      <p><span className="text-gray-600">Category:</span> <span className="text-gray-700 font-medium">{category}</span></p>

      <p><span className="text-gray-600">Location:</span> <span className="text-gray-700 font-medium">{reportedAt || "Campus"}</span></p>

      <p><span className="text-gray-600">Status:</span> <span className="text-gray-700 font-medium uppercase text-xs">{status}</span></p>

      {isOwner ? (
        <>
          {collectFrom && (
            <p><span className="text-gray-600">Collect From:</span> <span className="text-gray-700 font-medium">{collectFrom}</span></p>
          )}
          {contactName && (
            <p><span className="text-gray-600">Contact:</span> <span className="text-gray-700 font-medium">{contactName}</span></p>
          )}
          {contactPhone && (
            <p className="col-span-2">
              <span className="text-gray-600">Phone:</span>{" "}
              <span className="text-gray-600 font-medium">{contactPhone}</span>
            </p>
          )}
          {privateDetails && (
            <p className="col-span-2">
              <span className="text-gray-600">Private Details:</span>{" "}
              <span className="text-gray-700 font-medium">{privateDetails}</span>
            </p>
          )}
          {visibleText && (
            <p className="col-span-2">
              <span className="text-gray-600">AI Visible Text:</span>{" "}
              <span className="text-gray-700 font-medium">{visibleText}</span>
            </p>
          )}
        </>
      ) : (
        <p className="col-span-2 text-xs text-gray-600 mt-2">
          Contact details are hidden to protect privacy and will be shared with a verified claimant.
        </p>
      )}

    </div>

    {/* AI ANALYSIS (OWNER ONLY) */}
    {isOwner && aiAttributes && (
      <section
        aria-labelledby="ai-analysis-heading"
        className="mt-6 pt-5 border-t border-gray-100"
      >
        <div className="flex items-center justify-between mb-3">
          <h2 id="ai-analysis-heading" className="text-sm font-semibold text-gray-900">
            AI analysis
          </h2>
          <p className="text-xs text-gray-600">Generated by Gemini</p>
        </div>

        <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm bg-gray-50 p-4 rounded-xl border border-gray-100">
          <div>
            <dt className="text-xs font-medium text-gray-500">Category</dt>
            <dd className="text-gray-800 font-medium">{aiAttributes.category || "—"}</dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-gray-500">Brand</dt>
            <dd className="text-gray-800 font-medium">{aiAttributes.brand || "—"}</dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-gray-500">Colors</dt>
            <dd className="text-gray-800 font-medium">
              {aiAttributes.colors?.length ? aiAttributes.colors.join(", ") : "—"}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-gray-500">Confidence</dt>
            <dd className="text-gray-800 font-medium">
              {confidencePercent}% ({confidenceLabel})
            </dd>
          </div>
          <div className="sm:col-span-2">
            <dt className="text-xs font-medium text-gray-500">Distinguishing features</dt>
            <dd className="text-gray-800 font-medium">
              {aiAttributes.distinguishingFeatures?.length
                ? aiAttributes.distinguishingFeatures.join(", ")
                : "—"}
            </dd>
          </div>
        </dl>
      </section>
    )}

    {/* POSSIBLE MATCHES (OWNER ONLY) */}
    {isOwner && (
      <section
        aria-labelledby="possible-matches-heading"
        className="mt-6 pt-5 border-t border-gray-100"
      >
        <div className="flex items-center justify-between mb-3">
          <h2 id="possible-matches-heading" className="text-sm font-semibold text-gray-900">
            Possible matches
          </h2>
          <Link to="/matches" className="text-xs font-medium text-red-700 hover:underline">
            View all matches
          </Link>
        </div>

        {ownerMatches.length === 0 ? (
          <p className="text-xs text-gray-500">No matches found yet.</p>
        ) : (
          <ul className="space-y-2.5">
            {ownerMatches.map((m) => (
              <li
                key={m._id}
                className="flex items-center justify-between gap-3 bg-gray-50 p-3 rounded-xl border border-gray-100 text-sm"
              >
                <div className="min-w-0">
                  <Link
                    to={`/item/${m.counterpartItem?._id}`}
                    className="font-semibold text-gray-900 hover:text-red-700 truncate block"
                  >
                    {m.counterpartItem?.title || "Matched item"}
                  </Link>
                  <p className="text-xs text-gray-500 truncate">
                    Location: {m.counterpartItem?.locationText || "Campus"} • {m.imageVerdict?.evidence || m.reason}
                  </p>
                </div>
                <span className="shrink-0 px-2.5 py-1 rounded-full text-xs font-bold bg-red-100 text-red-800">
                  {m.score}%
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    )}

    {/* AGENT ACTIVITY TIMELINE (OWNER ONLY) */}
    {isOwner && (
      <section
        aria-labelledby="agent-activity-heading"
        className="mt-6 pt-5 border-t border-gray-100"
      >
        <div className="flex items-center justify-between gap-3 mb-3">
          <h2 id="agent-activity-heading" className="text-sm font-semibold text-gray-900">
            Agent activity
          </h2>
          <button
            type="button"
            onClick={handleReprocess}
            disabled={isReprocessing}
            className="px-3.5 py-1.5 rounded-full text-xs font-semibold border border-red-200 text-red-800 bg-red-50 hover:bg-red-100 transition disabled:opacity-50"
          >
            {isReprocessing ? "Re-running AI analysis..." : "Re-run AI analysis"}
          </button>
        </div>

        {reprocessError && (
          <p className="text-xs text-red-700 mb-2" role="alert">{reprocessError}</p>
        )}

        {agentLogs.length === 0 ? (
          <p className="text-xs text-gray-500">No agent activity recorded yet.</p>
        ) : (
          <ol className="space-y-2 border-l-2 border-red-100 pl-4">
            {agentLogs.map((log) => (
              <li key={log._id} className="text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-gray-800">
                    {log.agent} — {log.action}
                  </span>
                  <span className="text-gray-600">{log.durationMs}ms</span>
                </div>
                {log.summary && <p className="text-gray-600 mt-0.5">{log.summary}</p>}
              </li>
            ))}
          </ol>
        )}
      </section>
    )}

    {/* ACTIONS */}
    {isOwner && (
      <div className="flex gap-3 mt-6">
        <button
          onClick={() => setIsEditing(true)}
          className="px-5 py-2 rounded-full text-sm font-medium 
          border border-gray-200 bg-white text-gray-700 
          hover:border-red-200 hover:text-red-600 
          hover:shadow-sm transition-all duration-200"
        >
          Edit
        </button>

        <button
          onClick={handleDelete}
          className="px-5 py-2 rounded-full text-sm font-medium 
          bg-red-700 text-white 
          hover:bg-red-900 hover:shadow-sm 
          transition-all duration-200"
        >
          Delete
        </button>

      </div>
    )}

  </div>
</div>
    )
  }

  const renderLoader = () => (
    <div className="flex justify-center items-center min-h-[calc(100vh-5rem)]" role="status" aria-live="polite">
      <BeatLoader />
      <span className="sr-only">Loading item details...</span>
    </div>
  )

  return (
    <div className="min-h-screen bg-gray-50 py-8">
      {isLoading ? renderLoader() : (isEditing ? renderEditForm() : renderItemDetails())}
      {!isEditing && (
        <div className="flex justify-center mt-4">
         <button
  onClick={() => navigate(-1)}
  className="flex items-center gap-2 text-sm text-gray-500 
  hover:text-red-600 transition"
>
  <IoArrowBack className="text-base" />
  Back to Posts
</button>
        </div>
      )}
    </div>
  )
}

export default ItemDetailsPage