import { useState } from "react"
import { useNavigate } from "react-router-dom"
import { useAuth } from "../context/AuthContext"
const PostItemPage = () => {
  const navigate = useNavigate()
  const {token} = useAuth()

  const [image, setImage] = useState(null)
  const [imagePreview, setImagePreview] = useState("")
  const [date, setDate] = useState("")
  const [title, setTitle] = useState("")
  const [description, setDescription] = useState("")
  const [reportedAt, setReportedAt] = useState("")
  const [location, setLocation] = useState("")
  const [collectFrom, setCollectFrom] = useState("")
  const [type, setType] = useState("")
  const [contactName, setContactName] = useState("")
  const [contactPhone, setContactPhone] = useState("")
  const [error, setError] = useState("")
  const [success, setSuccess] = useState("")

  const handleImageChange = (e) => {
    const file = e.target.files[0]
    setImage(file)
    setImagePreview(URL.createObjectURL(file))
  }

  const uploadToCloudinary = async () => {
    const formData = new FormData()
    formData.append("file", image)
    formData.append("upload_preset", "foundera_preset")

    const res = await fetch("https://api.cloudinary.com/v1_1/dn6r1opc5/image/upload", {
      method: "POST",
      body: formData
    })

    const data = await res.json()
     console.log("Cloudinary response:", data)  // ←
    return data.secure_url
  }

  const onSubmitItem = async (e) => {
    e.preventDefault()

    // const token = localStorage.getItem("token")
    if (!token) {
      navigate("/login")
      return
    }

    setError("")
    setSuccess("")

    let imageUrl = ""
    if (image) {
      imageUrl = await uploadToCloudinary()
    }

    const newItem = {
      date,
      title,
      description,
      reportedAt,
      location,
      collectFrom,
      type,
      contactName,
      contactPhone,
      image: imageUrl
    }

    try {
      const response = await fetch("http://localhost:3000/api/items", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${token}`
        },
        body: JSON.stringify(newItem)
      })

      const data = await response.json()

      if (response.ok) {
        setSuccess("Item saved successfully")
        setDate("")
        setTitle("")
        setDescription("")
        setReportedAt("")
        setLocation("")
        setCollectFrom("")
        setType("")
        setContactName("")
        setContactPhone("")
        setImage(null)
        setImagePreview("")
      } else {
        setError(data.message || "Server error")
      }

    } catch (err) {
      setError("Cannot connect to backend server")
    }
  }

  return (
    <div className="min-h-screen bg-gray-50 py-8 px-4">
      <div className="max-w-2xl mx-auto bg-white shadow-lg rounded-lg p-8">
        <h2 className="text-3xl font-bold text-gray-800 mb-6 text-center">Report Item</h2>

        {error && <p className="mb-4 p-3 bg-red-100 text-red-900 rounded-lg font-semibold">{error}</p>}
        {success && <p className="mb-4 p-3 bg-green-100 text-green-700 rounded-lg font-semibold">{success}</p>}

        <form onSubmit={onSubmitItem} className="space-y-5">

          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-2">Date</label>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              required
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-700"
            />
          </div>

          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-2">Item Title</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-700"
            />
          </div>

          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-2">Description</label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-700"
              rows="4"
            />
          </div>

          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-2">Where lost/found</label>
            <input
              type="text"
              value={reportedAt}
              onChange={(e) => setReportedAt(e.target.value)}
              required
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-700"
            />
          </div>

          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-2">Collect From</label>
            <input
              type="text"
              value={collectFrom}
              onChange={(e) => setCollectFrom(e.target.value)}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-700"
            />
          </div>

          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-3">Type</label>
            <div className="flex gap-6">
              <label className="flex items-center cursor-pointer">
                <input
                  type="radio"
                  value="lost"
                  checked={type === "lost"}
                  onChange={(e) => setType(e.target.value)}
                  required
                  className="w-4 h-4 text-red-700"
                />
                <span className="ml-2 text-gray-700">Lost</span>
              </label>
              <label className="flex items-center cursor-pointer">
                <input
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
            <label className="block text-sm font-semibold text-gray-700 mb-2">Contact Name</label>
            <input
              type="text"
              value={contactName}
              onChange={(e) => setContactName(e.target.value)}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-900"
            />
          </div>

          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-2">Phone</label>
            <input
              type="tel"
              value={contactPhone}
              onChange={(e) => setContactPhone(e.target.value)}
              required
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-700"
            />
          </div>

          {/* IMAGE UPLOAD */}
          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-2">
              Item Image (optional)
            </label>
            <input
              type="file"
              accept="image/*"
              onChange={handleImageChange}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg"
            />
            {imagePreview && (
              <img
                src={imagePreview}
                alt="preview"
                className="mt-3 w-40 h-40 object-cover rounded-lg"
              />
            )}
          </div>

          <button
            type="submit"
            className="w-full mt-6 px-6 py-3 bg-red-900 text-white font-semibold rounded-lg hover:bg-red-700 transition duration-300"
          >
            Report Item
          </button>

        </form>
      </div>
    </div>
  )
}

export default PostItemPage