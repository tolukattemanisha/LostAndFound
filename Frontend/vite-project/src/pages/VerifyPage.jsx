import { useEffect, useState } from "react"
import { Link, useNavigate, useParams } from "react-router-dom"
import { BeatLoader } from "react-spinners"
import { useAuth } from "../context/AuthContext"
import { API_BASE_URL, parseJsonSafe } from "../config/api"

const VerifyPage = () => {
  const { matchId } = useParams()
  const navigate = useNavigate()
  const { token, logout } = useAuth()

  const [questions, setQuestions] = useState([])
  const [answers, setAnswers] = useState({})
  const [status, setStatus] = useState("pending")
  const [attemptsRemaining, setAttemptsRemaining] = useState(2)
  const [lockedUntil, setLockedUntil] = useState(null)
  const [perQuestion, setPerQuestion] = useState([])
  const [contact, setContact] = useState(null)
  const [claimed, setClaimed] = useState(false)

  const [isLoading, setIsLoading] = useState(true)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isMarkingReturned, setIsMarkingReturned] = useState(false)
  const [error, setError] = useState("")
  const [statusMessage, setStatusMessage] = useState("")

  useEffect(() => {
    if (!token) {
      navigate("/login")
      return
    }

    const initVerification = async () => {
      try {
        const res = await fetch(`${API_BASE_URL}/api/matches/${matchId}/verify/start`, {
          method: "POST",
          headers: { Authorization: `Bearer ${token}` },
        })
        if (res.status === 401) {
          logout()
          navigate("/login")
          return
        }

        const data = await parseJsonSafe(res)
        if (res.status === 423) {
          setStatus("locked")
          setAttemptsRemaining(0)
          setLockedUntil(data.lockedUntil || null)
          setError(data.message || "Verification is locked for 24 hours.")
          return
        }

        if (!res.ok) {
          setError(data.message || "Could not start ownership verification.")
          return
        }

        setQuestions(Array.isArray(data.questions) ? data.questions : [])
        setStatus(data.status || "pending")
        setAttemptsRemaining(Number(data.attemptsRemaining ?? 2))
        setLockedUntil(data.lockedUntil || null)

        if (data.status === "passed") {
          const contactRes = await fetch(`${API_BASE_URL}/api/matches/${matchId}/contact`, {
            headers: { Authorization: `Bearer ${token}` },
          })
          if (contactRes.ok) {
            const contactData = await parseJsonSafe(contactRes)
            setContact(contactData)
            if (contactData.lostItemStatus === "claimed" && contactData.foundItemStatus === "claimed") {
              setClaimed(true)
            }
          }
        }
      } catch {
        setError("Cannot connect to backend server.")
      } finally {
        setIsLoading(false)
      }
    }

    initVerification()
  }, [matchId, token, logout, navigate])

  const handleSubmitAnswers = async (e) => {
    e.preventDefault()
    if (!token || isSubmitting) return

    setError("")
    setStatusMessage("")
    setIsSubmitting(true)

    try {
      const payload = questions.map((q) => ({
        id: q.id,
        answer: (answers[q.id] || "").trim(),
      }))

      const res = await fetch(`${API_BASE_URL}/api/matches/${matchId}/verify/answer`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ answers: payload }),
      })

      if (res.status === 401) {
        logout()
        navigate("/login")
        return
      }

      const data = await parseJsonSafe(res)
      if (res.status === 423) {
        setStatus("locked")
        setAttemptsRemaining(0)
        setLockedUntil(data.lockedUntil || null)
        setError(data.message || "Verification is locked for 24 hours.")
        return
      }

      if (!res.ok) {
        setError(data.message || "Could not verify answers.")
        return
      }

      setStatus(data.status || "pending")
      setAttemptsRemaining(Number(data.attemptsRemaining ?? 0))
      setLockedUntil(data.lockedUntil || null)
      setPerQuestion(Array.isArray(data.perQuestion) ? data.perQuestion : [])

      if (data.passed) {
        setStatusMessage("Ownership verified! Finder contact details are now unlocked.")
        setContact(data.contact || null)
        window.dispatchEvent(new Event("notifications-updated"))
      } else {
        setError(
          data.message ||
            "Your answers did not match closely enough. Check the feedback and try again."
        )
      }
    } catch {
      setError("Cannot connect to backend server.")
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleMarkReturned = async () => {
    if (!token || isMarkingReturned) return
    setIsMarkingReturned(true)
    setError("")

    try {
      const res = await fetch(`${API_BASE_URL}/api/matches/${matchId}/mark-returned`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      })
      const data = await parseJsonSafe(res)
      if (!res.ok) {
        setError(data.message || "Could not mark items as returned.")
        return
      }
      setClaimed(true)
      setStatusMessage("Both items have been marked as claimed. Glad you got your item back!")
    } catch {
      setError("Cannot connect to backend server.")
    } finally {
      setIsMarkingReturned(false)
    }
  }

  if (isLoading) {
    return (
      <div className="flex justify-center items-center min-h-screen" role="status" aria-live="polite">
        <BeatLoader color="#991B1B" />
        <span className="sr-only">Loading ownership verification questions...</span>
      </div>
    )
  }

  return (
    <div className="min-h-[calc(100vh-5rem)] bg-[#FAFAFA] pt-10 pb-16 px-4 sm:px-6">
      <div className="max-w-2xl mx-auto bg-white rounded-2xl border border-gray-200 shadow-sm p-6 sm:p-8 space-y-6">
        <div className="flex items-center justify-between gap-4 border-b border-gray-100 pb-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-red-700">
              Ownership Verification
            </p>
            <h1 className="text-2xl font-bold text-gray-900 mt-1">Verify Item Ownership</h1>
          </div>
          <Link to="/matches" className="text-xs font-semibold text-red-800 hover:underline">
            Back to Matches
          </Link>
        </div>

        <p className="text-sm text-gray-700" role="status" aria-live="polite">
          Attempts remaining: <span className="font-bold text-gray-900">{attemptsRemaining}</span>
        </p>

        {statusMessage && (
          <div
            role="status"
            aria-live="polite"
            className="bg-emerald-50 border border-emerald-200 text-emerald-900 text-sm rounded-xl px-4 py-3"
          >
            {statusMessage}
          </div>
        )}

        {error && (
          <div
            role="alert"
            aria-live="assertive"
            className="bg-red-50 border border-red-200 text-red-900 text-sm rounded-xl px-4 py-3 space-y-1"
          >
            <p className="font-medium">{error}</p>
            {status === "locked" && lockedUntil && (
              <p className="text-xs text-red-800">
                Locked until: {new Date(lockedUntil).toLocaleString()}
              </p>
            )}
          </div>
        )}

        {status === "passed" && contact ? (
          <section aria-labelledby="finder-contact-heading" className="space-y-4">
            <div className="bg-emerald-50/70 border border-emerald-200 rounded-xl p-5 space-y-2">
              <h2 id="finder-contact-heading" className="text-base font-bold text-emerald-950">
                Finder Contact Details
              </h2>
              <p className="text-sm text-gray-800">
                <span className="font-semibold">Contact Name:</span>{" "}
                {contact.contactName || "Not provided"}
              </p>
              <p className="text-sm text-gray-800">
                <span className="font-semibold">Phone:</span>{" "}
                {contact.contactPhone || "Not provided"}
              </p>
              {contact.collectFrom && (
                <p className="text-sm text-gray-800">
                  <span className="font-semibold">Collect From:</span> {contact.collectFrom}
                </p>
              )}
            </div>

            {!claimed ? (
              <button
                type="button"
                onClick={handleMarkReturned}
                disabled={isMarkingReturned}
                className="px-5 py-2.5 rounded-full text-sm font-semibold bg-red-800 text-white hover:bg-red-900 transition disabled:opacity-50"
              >
                {isMarkingReturned ? "Updating..." : "Mark as returned"}
              </button>
            ) : (
              <p className="text-sm font-semibold text-emerald-800">
                Status: Claimed &amp; Returned
              </p>
            )}
          </section>
        ) : status !== "locked" && questions.length > 0 ? (
          <form onSubmit={handleSubmitAnswers} className="space-y-5">
            {questions.map((q, idx) => (
              <div key={q.id} className="space-y-1.5">
                <label htmlFor={`verify-${q.id}`} className="block text-sm font-semibold text-gray-800">
                  {idx + 1}. {q.text}
                </label>
                <textarea
                  id={`verify-${q.id}`}
                  rows="2"
                  required
                  value={answers[q.id] || ""}
                  onChange={(e) => setAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))}
                  placeholder="Enter your answer based on your item..."
                  className="w-full px-3.5 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-700"
                />
                {perQuestion[idx] && (
                  <p
                    className={`text-xs ${
                      perQuestion[idx].pass ? "text-emerald-800" : "text-red-800"
                    }`}
                  >
                    {perQuestion[idx].pass ? "Pass:" : "Needs more detail:"} {perQuestion[idx].reason}
                  </p>
                )}
              </div>
            ))}

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full py-3 rounded-lg text-sm font-semibold bg-red-900 text-white hover:bg-red-800 transition disabled:opacity-50"
            >
              {isSubmitting ? "Grading your answers..." : "Submit verification answers"}
            </button>
          </form>
        ) : null}
      </div>
    </div>
  )
}

export default VerifyPage
