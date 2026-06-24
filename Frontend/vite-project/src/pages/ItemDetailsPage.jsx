import { useState, useEffect } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { BeatLoader } from "react-spinners"
import {IoArrowBack} from 'react-icons/io5'
import { useAuth } from '../context/AuthContext'

const ItemDetailsPage = () => {
  const navigate = useNavigate()
  const {token} = useAuth()
  const [itemDetails, setItemDetails] = useState({})
  const [isLoading, setIsLoading] = useState(true)
  const [isEditing, setIsEditing] = useState(false)
  const { id } = useParams()

  const raw = localStorage.getItem("loggedInUser")
  const loggedInUser = raw && raw !== "undefined" ? JSON.parse(raw) : null
  console.log(loggedInUser)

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
      const response = await fetch(`http://localhost:3000/api/items/${id}`)
      const data = await response.json()
      console.log(data)
      const formattedData = {
        id: data._id,
        ownerId: data.ownerId,
        date: new Date(data.date).toLocaleDateString("en-IN", {
          day: "numeric",
          month: "short",
          year: "numeric"
        }),
        title: data.title,
        description: data.description,
        type: data.type,
        reportedAt: data.reportedAt,
        collectFrom: data.collectFrom,
        contactName: data.contactName,
        contactPhone: data.contactPhone,
        image: data.image,
      }

      setItemDetails(formattedData)

      // pre-fill edit form
      setTitle(data.title)
      setDescription(data.description)
      setReportedAt(data.reportedAt)
      setCollectFrom(data.collectFrom || "")
      setType(data.type)
      setContactName(data.contactName || "")
      setContactPhone(data.contactPhone)
      setIsLoading(false)
      console.log(data)
    }
    getItems()
  }, [id])


  const isOwner = loggedInUser && itemDetails.ownerId === loggedInUser.id

  const handleDelete = async () => {
    // const token = localStorage.getItem("token")
    const res = await fetch(`http://localhost:3000/api/items/${id}`, {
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
      reportedAt,
      collectFrom,
      type,
      contactName,
      contactPhone
    }

    const res = await fetch(`http://localhost:3000/api/items/${id}`, {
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
    <div className="max-w-2xl mx-auto p-6 bg-white shadow-lg rounded-lg mt-10 border">
      <h2 className="text-2xl font-bold text-gray-800 mb-4">Edit Item</h2>
      <form onSubmit={handleUpdate} className="space-y-4">

        <div>
          <label className="block text-sm font-semibold text-gray-700 mb-1">Title</label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-red-900"
            required
          />
        </div>

        <div>
          <label className="block text-sm font-semibold text-gray-700 mb-1">Description</label>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-red-900"
            rows="3"
          />
        </div>

        <div>
          <label className="block text-sm font-semibold text-gray-700 mb-1">Where lost/found</label>
          <input
            type="text"
            value={reportedAt}
            onChange={(e) => setReportedAt(e.target.value)}
            className="w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-red-900"
            required
          />
        </div>

        <div>
          <label className="block text-sm font-semibold text-gray-700 mb-1">Collect From</label>
          <input
            type="text"
            value={collectFrom}
            onChange={(e) => setCollectFrom(e.target.value)}
            className="w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-red-900"
          />
        </div>

        <div>
          <label className="block text-sm font-semibold text-gray-700 mb-1">Type</label>
          <div className="flex gap-6">
            <label className="flex items-center cursor-pointer">
              <input
                type="radio"
                value="lost"
                checked={type === "lost"}
                onChange={(e) => setType(e.target.value)}
                className="w-4 h-4"
              />
              <span className="ml-2 text-gray-700">Lost</span>
            </label>
            <label className="flex items-center cursor-pointer">
              <input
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
          <label className="block text-sm font-semibold text-gray-700 mb-1">Contact Name</label>
          <input
            type="text"
            value={contactName}
            onChange={(e) => setContactName(e.target.value)}
            className="w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-red-900"
          />
        </div>

        <div>
          <label className="block text-sm font-semibold text-gray-700 mb-1">Phone</label>
          <input
            type="tel"
            value={contactPhone}
            onChange={(e) => setContactPhone(e.target.value)}
            className="w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-red-900"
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
    const { date, title, description, type, reportedAt, collectFrom, contactName, contactPhone } = itemDetails

    return (
     <div className="max-w-2xl mx-auto mt-24 bg-white rounded-2xl 
     shadow-[0_20px_60px_rgba(0,0,0,0.08)] border border-gray-100 overflow-hidden">

  {itemDetails.image && (
    <img
      src={itemDetails.image}
      alt={itemDetails.title}
      className="w-full h-64 object-cover"
    />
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

      <p><span className="text-gray-600">Reported:</span> <span className="text-gray-700 font-medium">{reportedAt}</span></p>

      <p><span className="text-gray-600">Location:</span> <span className="text-gray-700 font-medium">{collectFrom}</span></p>

      <p><span className="text-gray-600">Contact:</span> <span className="text-gray-700 font-medium">{contactName}</span></p>

      <p className="col-span-2">
        <span className="text-gray-600">Phone:</span>{" "}
        <span className="text-gray-600 font-medium">{contactPhone}</span>
      </p>

    </div>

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
    <div className="flex justify-center items-center min-h-screen">
      <BeatLoader />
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