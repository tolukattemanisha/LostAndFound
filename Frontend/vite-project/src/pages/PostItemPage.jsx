import { useState } from "react"
import { useNavigate } from "react-router-dom"
import { useAuth } from "../context/AuthContext"
import { API_BASE_URL, parseJsonSafe } from "../config/api"

const ALLOWED_IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp"])
const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024

const emptyAiAttributes = {
  category: "",
  subcategory: "",
  colors: [],
  brand: "",
  material: "",
  condition: "",
  distinguishingFeatures: [],
  visibleText: "",
  suggestedTitle: "",
  description: "",
  confidence: 0,
}

const PostItemPage = () => {
  const navigate = useNavigate()
  const { token, logout } = useAuth()

  const [image, setImage] = useState(null)
  const [imagePreview, setImagePreview] = useState("")
  const [uploadedImageUrl, setUploadedImageUrl] = useState("")
  const [isAnalyzing, setIsAnalyzing] = useState(false)
  const [hasAiSuggestions, setHasAiSuggestions] = useState(false)

  const [date, setDate] = useState("")
  const [eventTime, setEventTime] = useState("")
  const [title, setTitle] = useState("")
  const [description, setDescription] = useState("")
  const [locationText, setLocationText] = useState("")
  const [collectFrom, setCollectFrom] = useState("")
  const [type, setType] = useState("")
  const [privateDetails, setPrivateDetails] = useState("")
  const [contactName, setContactName] = useState("")
  const [contactPhone, setContactPhone] = useState("")

  const [aiAttributes, setAiAttributes] = useState(emptyAiAttributes)
  const [colorsInput, setColorsInput] = useState("")
  const [featuresInput, setFeaturesInput] = useState("")

  const [error, setError] = useState("")
  const [success, setSuccess] = useState("")

  const handleImageChange = async (e) => {
    const file = e.target.files?.[0]
    if (!file) return

    setError("")
    setSuccess("")

    if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
      setError("Only jpg, png, and webp images are allowed")
      e.target.value = ""
      return
    }

    if (file.size > MAX_IMAGE_SIZE_BYTES) {
      setError("Image size must not exceed 5MB")
      e.target.value = ""
      return
    }

    if (!token) {
      navigate("/login")
      return
    }

    setImage(file)
    setImagePreview(URL.createObjectURL(file))
    setUploadedImageUrl("")
    setIsAnalyzing(true)

    try {
      const formData = new FormData()
      formData.append("image", file)

      const res = await fetch(`${API_BASE_URL}/api/items/analyze`, {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${token}`
        },
        body: formData
      })

      if (res.status === 401 || res.status === 403) {
        logout()
        navigate("/login")
        return
      }

      const data = await parseJsonSafe(res)
      if (!res.ok) {
        setError(data.message || "Could not analyze image")
        return
      }

      if (data.image) {
        setUploadedImageUrl(data.image)
      }

      if (data.aiAttributes) {
        const attrs = data.aiAttributes
        setAiAttributes(attrs)
        setColorsInput(Array.isArray(attrs.colors) ? attrs.colors.join(", ") : "")
        setFeaturesInput(Array.isArray(attrs.distinguishingFeatures) ? attrs.distinguishingFeatures.join(", ") : "")
        setHasAiSuggestions(true)

        if (!title.trim() && attrs.suggestedTitle) {
          setTitle(attrs.suggestedTitle)
        }
        if (!description.trim() && attrs.description) {
          setDescription(attrs.description)
        }
      }
    } catch (err) {
      console.error(err)
    } finally {
      setIsAnalyzing(false)
    }
  }

  const updateAiField = (field, value) => {
    setAiAttributes((prev) => ({ ...prev, [field]: value }))
  }

  const onSubmitItem = async (e) => {
    e.preventDefault()

    if (!token) {
      navigate("/login")
      return
    }

    setError("")
    setSuccess("")

    const mergedAiAttributes = {
      ...aiAttributes,
      colors: colorsInput.split(",").map((s) => s.trim()).filter(Boolean),
      distinguishingFeatures: featuresInput.split(",").map((s) => s.trim()).filter(Boolean),
      suggestedTitle: title.trim() || aiAttributes.suggestedTitle,
      description: description.trim() || aiAttributes.description,
    }

    try {
      let response
      if (image && !uploadedImageUrl) {
        const formData = new FormData()
        formData.append("date", date)
        formData.append("eventTime", eventTime)
        formData.append("title", title)
        formData.append("description", description)
        formData.append("locationText", locationText)
        formData.append("reportedAt", locationText)
        formData.append("collectFrom", collectFrom)
        formData.append("type", type)
        formData.append("privateDetails", privateDetails)
        formData.append("contactName", contactName)
        formData.append("contactPhone", contactPhone)
        formData.append("image", image)
        if (hasAiSuggestions) {
          formData.append("aiAttributes", JSON.stringify(mergedAiAttributes))
        }

        response = await fetch(`${API_BASE_URL}/api/items`, {
          method: "POST",
          headers: {
            "Authorization": `Bearer ${token}`
          },
          body: formData
        })
      } else {
        const payload = {
          date,
          eventTime,
          title,
          description,
          locationText,
          reportedAt: locationText,
          collectFrom,
          type,
          privateDetails,
          contactName,
          contactPhone,
          image: uploadedImageUrl,
          ...(hasAiSuggestions ? { aiAttributes: mergedAiAttributes } : {})
        }

        response = await fetch(`${API_BASE_URL}/api/items`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${token}`
          },
          body: JSON.stringify(payload)
        })
      }

      if (response.status === 401 || response.status === 403) {
        logout()
        navigate("/login")
        return
      }

      const data = await parseJsonSafe(response)

      if (response.ok) {
        setSuccess("Item saved successfully")
        setDate("")
        setEventTime("")
        setTitle("")
        setDescription("")
        setLocationText("")
        setCollectFrom("")
        setType("")
        setPrivateDetails("")
        setContactName("")
        setContactPhone("")
        setImage(null)
        setImagePreview("")
        setUploadedImageUrl("")
        setAiAttributes(emptyAiAttributes)
        setColorsInput("")
        setFeaturesInput("")
        setHasAiSuggestions(false)
      } else {
        setError(data.message || "Server error")
      }
    } catch {
      setError("Cannot connect to backend server")
    }
  }

  return (
    <div className="min-h-screen bg-gray-50 py-8 px-4">
      <div className="max-w-2xl mx-auto bg-white shadow-lg rounded-lg p-8">
        <h1 className="text-3xl font-bold text-gray-900 mb-6 text-center">Report Item</h1>

        {error && <p role="alert" aria-live="assertive" className="mb-4 p-3 bg-red-100 text-red-900 rounded-lg font-semibold">{error}</p>}
        {success && <p role="status" aria-live="polite" className="mb-4 p-3 bg-green-100 text-green-900 rounded-lg font-semibold">{success}</p>}

        <form onSubmit={onSubmitItem} className="space-y-5">

          {/* IMAGE UPLOAD FIRST SO AI CAN PRE-FILL */}
          <div>
            <label htmlFor="item-image" className="block text-sm font-semibold text-gray-700 mb-2">
              Item Image (jpg, png, webp, max 5MB)
            </label>
            <input
              id="item-image"
              type="file"
              accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
              onChange={handleImageChange}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg"
            />
            {isAnalyzing && (
              <p className="mt-2 text-sm font-medium text-red-700" role="status">
                AI is analysing your photo...
              </p>
            )}
            {imagePreview && (
              <img
                src={imagePreview}
                alt={title ? `Preview of ${title}` : "Uploaded item photo preview"}
                className="mt-3 w-40 h-40 object-cover rounded-lg border border-gray-200"
              />
            )}
          </div>

          <div>
            <label htmlFor="item-date" className="block text-sm font-semibold text-gray-700 mb-2">Date</label>
            <input
              id="item-date"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              required
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-700"
            />
          </div>

          <div>
            <label htmlFor="item-event-time" className="block text-sm font-semibold text-gray-700 mb-2">
              Approximate Time Lost/Found
            </label>
            <input
              id="item-event-time"
              type="text"
              placeholder="e.g. 2:30 PM"
              value={eventTime}
              onChange={(e) => setEventTime(e.target.value)}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-700"
            />
          </div>

          <div>
            <label htmlFor="item-title" className="block text-sm font-semibold text-gray-700 mb-2">Item Title</label>
            <input
              id="item-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={hasAiSuggestions ? "Edit AI-suggested title" : "e.g. Black Sony Headphones"}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-700"
            />
          </div>

          <div>
            <label htmlFor="item-description" className="block text-sm font-semibold text-gray-700 mb-2">Description</label>
            <textarea
              id="item-description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={hasAiSuggestions ? "Edit AI-suggested description" : "Describe the item"}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-700"
              rows="4"
            />
          </div>

          {hasAiSuggestions && (
            <div className="p-4 bg-gray-50 border border-gray-200 rounded-lg space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-gray-800">AI-Suggested Details (editable)</h3>
                <span className="text-xs text-gray-500">
                  Confidence: {Math.round((aiAttributes.confidence || 0) * 100)}%
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="ai-category" className="block text-xs font-medium text-gray-600 mb-1">Category</label>
                  <input
                    id="ai-category"
                    type="text"
                    value={aiAttributes.category}
                    onChange={(e) => updateAiField("category", e.target.value)}
                    className="w-full px-3 py-1.5 text-sm border border-gray-300 rounded-lg"
                  />
                </div>
                <div>
                  <label htmlFor="ai-subcategory" className="block text-xs font-medium text-gray-600 mb-1">Subcategory</label>
                  <input
                    id="ai-subcategory"
                    type="text"
                    value={aiAttributes.subcategory}
                    onChange={(e) => updateAiField("subcategory", e.target.value)}
                    className="w-full px-3 py-1.5 text-sm border border-gray-300 rounded-lg"
                  />
                </div>
                <div>
                  <label htmlFor="ai-brand" className="block text-xs font-medium text-gray-600 mb-1">Brand</label>
                  <input
                    id="ai-brand"
                    type="text"
                    value={aiAttributes.brand}
                    onChange={(e) => updateAiField("brand", e.target.value)}
                    className="w-full px-3 py-1.5 text-sm border border-gray-300 rounded-lg"
                  />
                </div>
                <div>
                  <label htmlFor="ai-material" className="block text-xs font-medium text-gray-600 mb-1">Material</label>
                  <input
                    id="ai-material"
                    type="text"
                    value={aiAttributes.material}
                    onChange={(e) => updateAiField("material", e.target.value)}
                    className="w-full px-3 py-1.5 text-sm border border-gray-300 rounded-lg"
                  />
                </div>
                <div>
                  <label htmlFor="ai-condition" className="block text-xs font-medium text-gray-600 mb-1">Condition</label>
                  <input
                    id="ai-condition"
                    type="text"
                    value={aiAttributes.condition}
                    onChange={(e) => updateAiField("condition", e.target.value)}
                    className="w-full px-3 py-1.5 text-sm border border-gray-300 rounded-lg"
                  />
                </div>
                <div>
                  <label htmlFor="ai-visible-text" className="block text-xs font-medium text-gray-600 mb-1">Visible Text</label>
                  <input
                    id="ai-visible-text"
                    type="text"
                    value={aiAttributes.visibleText}
                    onChange={(e) => updateAiField("visibleText", e.target.value)}
                    className="w-full px-3 py-1.5 text-sm border border-gray-300 rounded-lg"
                  />
                </div>
                <div>
                  <label htmlFor="ai-colors" className="block text-xs font-medium text-gray-600 mb-1">Colors (comma-separated)</label>
                  <input
                    id="ai-colors"
                    type="text"
                    value={colorsInput}
                    onChange={(e) => setColorsInput(e.target.value)}
                    className="w-full px-3 py-1.5 text-sm border border-gray-300 rounded-lg"
                  />
                </div>
                <div>
                  <label htmlFor="ai-features" className="block text-xs font-medium text-gray-600 mb-1">Distinguishing Features</label>
                  <input
                    id="ai-features"
                    type="text"
                    value={featuresInput}
                    onChange={(e) => setFeaturesInput(e.target.value)}
                    className="w-full px-3 py-1.5 text-sm border border-gray-300 rounded-lg"
                  />
                </div>
              </div>
            </div>
          )}

          <div>
            <label htmlFor="item-location" className="block text-sm font-semibold text-gray-700 mb-2">Location</label>
            <input
              id="item-location"
              type="text"
              placeholder="e.g. Reception, Central Library 2nd Floor"
              value={locationText}
              onChange={(e) => setLocationText(e.target.value)}
              required
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-700"
            />
          </div>

          <div>
            <label htmlFor="item-collect-from" className="block text-sm font-semibold text-gray-700 mb-2">Collect From</label>
            <input
              id="item-collect-from"
              type="text"
              value={collectFrom}
              onChange={(e) => setCollectFrom(e.target.value)}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-700"
            />
          </div>

          <div>
            <label htmlFor="item-private-details" className="block text-sm font-semibold text-gray-700 mb-1">
              Private Verification Details
            </label>
            <p id="private-details-hint" className="text-xs text-gray-600 mb-2">
              Add a private detail only the owner would know (not shown publicly).
            </p>
            <textarea
              id="item-private-details"
              aria-describedby="private-details-hint"
              value={privateDetails}
              onChange={(e) => setPrivateDetails(e.target.value)}
              placeholder="e.g. wallpaper, serial suffix, sticker inside lid, or contents"
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-700"
              rows="2"
            />
          </div>

          <div>
            <span className="block text-sm font-semibold text-gray-700 mb-3">Type</span>
            <div className="flex gap-6">
              <label htmlFor="type-lost" className="flex items-center cursor-pointer">
                <input
                  id="type-lost"
                  name="item-type"
                  type="radio"
                  value="lost"
                  checked={type === "lost"}
                  onChange={(e) => setType(e.target.value)}
                  required
                  className="w-4 h-4 text-red-700"
                />
                <span className="ml-2 text-gray-700">Lost</span>
              </label>
              <label htmlFor="type-found" className="flex items-center cursor-pointer">
                <input
                  id="type-found"
                  name="item-type"
                  type="radio"
                  value="found"
                  checked={type === "found"}
                  onChange={(e) => setType(e.target.value)}
                  className="w-4 h-4 text-red-700"
                />
                <span className="ml-2 text-gray-700">Found</span>
              </label>
            </div>
          </div>

          <div>
            <label htmlFor="item-contact-name" className="block text-sm font-semibold text-gray-700 mb-2">Contact Name</label>
            <input
              id="item-contact-name"
              type="text"
              value={contactName}
              onChange={(e) => setContactName(e.target.value)}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-900"
            />
          </div>

          <div>
            <label htmlFor="item-contact-phone" className="block text-sm font-semibold text-gray-700 mb-2">Phone</label>
            <input
              id="item-contact-phone"
              type="tel"
              value={contactPhone}
              onChange={(e) => setContactPhone(e.target.value)}
              required
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-700"
            />
          </div>

          <button
            type="submit"
            disabled={isAnalyzing}
            className="w-full mt-6 px-6 py-3 bg-red-900 text-white font-semibold rounded-lg hover:bg-red-700 transition duration-300 disabled:opacity-50"
          >
            {isAnalyzing ? "AI is analysing your photo..." : "Report Item"}
          </button>

        </form>
      </div>
    </div>
  )
}

export default PostItemPage
