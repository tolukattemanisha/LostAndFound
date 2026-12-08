import { useEffect, useState } from "react"
import ItemCard from "../components/ItemCard"
import Footer from "../components/Footer"
import ProcessCard from "../components/ProcessCard"
import { API_BASE_URL } from "../config/api"

const HomePage = () => {
  const [items, setItems] = useState([])
  const [filterType, setFilterType] = useState('All')
  const [searchInput, setSearchInput] = useState('')
  const [sortType, setSortType] = useState('newest')
  const [currentPage, setCurrentPage] = useState(1)
  const [totalPages, setTotalPages] = useState(1)

  const onClickLost = () => { 
    setFilterType("lost");
     setCurrentPage(1) 
    }
  const onClickFound = () => { setFilterType("found"); setCurrentPage(1) }
  const onSearchInput = (e) => { setSearchInput(e.target.value); setCurrentPage(1) }

  useEffect(() => {
    const getItems = async () => {
      const type = filterType === "All" ? "" : filterType
      const response = await fetch(
        `${API_BASE_URL}/api/items?type=${type}&sort=${sortType}&search=${searchInput}&page=${currentPage}&limit=6`
      )
      const data = await response.json()

      const formattedData = data.items.map(each => ({
        id: each._id,
        title: each.title,
        description: each.description,
        category: each.category || "other",
        locationText: each.locationText || "",
        status: each.status || "open",
        isSensitive: Boolean(each.isSensitive),
        type: each.type,
        image: each.image,
        date: new Date(each.date).toLocaleDateString("en-IN", {
          day: "numeric",
          month: "short",
          year: "numeric"
        }),
      }))

      setItems(formattedData)
      setTotalPages(data.totalPages)
    }

    getItems()
  }, [filterType, sortType, searchInput, currentPage])

  return (
    <div className="min-h-screen bg-[#f6f6f7] pt-24 px-4 sm:px-6 lg:px-8">

      {/* HERO */}
      <div className="mx-auto max-w-5xl text-center">
        <div className="inline-flex items-center rounded-full border border-red-100 bg-white px-4 py-1.5 shadow-sm mb-6">
          <span className="text-[11px] font-semibold uppercase tracking-[0.22em] text-red-700">
            Campus Lost & Found
          </span>
        </div>

        <h2 className="mx-auto max-w-4xl text-5xl sm:text-6xl md:text-7xl font-black tracking-[-0.05em] leading-[0.95] text-slate-900">
          Lost It. <span className="text-red-800">Found It.</span> Return It.
        </h2>

        <p className="mt-6 max-w-2xl mx-auto text-lg leading-8 text-slate-600 font-medium">
          Helping students reconnect with lost items on campus — quickly and easily.
        </p>
      </div>

      {/* SEARCH + FILTER */}
      <div className="mt-10 flex flex-col items-center gap-6">

        {/* SEARCH */}
        <div className="w-full max-w-lg">
          <div className="flex items-center rounded-full bg-white px-6 py-4 
          shadow-[0_10px_30px_rgba(0,0,0,0.06)] border border-gray-200">

            <input
              type="search"
              value={searchInput}
              placeholder="Search by item name or location..."
              onChange={onSearchInput}
              className="flex-1 bg-transparent text-gray-800 outline-none placeholder:text-gray-400"
            />

            <div className="ml-3 w-9 h-9 rounded-full bg-linear-to-r from-red-600 to-rose-500 flex items-center justify-center text-white shadow-sm">
              🔍
            </div>
          </div>
        </div>

        {/* FILTER */}
        <div className="flex items-center gap-4 flex-wrap justify-center">

          <div className="flex bg-white border border-gray-200 rounded-full p-1 shadow-sm">
            <button
              onClick={onClickLost}
              className={`px-5 py-1.5 rounded-full text-sm font-medium transition ${
                filterType === "lost"
                  ? "bg-red-700 text-white shadow-sm"
                  : "text-gray-600 hover:bg-gray-100"
              }`}
            >
              Lost
            </button>

            <button
              onClick={onClickFound}
              className={`px-5 py-1.5 rounded-full text-sm font-medium transition ${
                filterType === "found"
                  ? "bg-red-700 text-white shadow-sm"
                  : "text-gray-600 hover:bg-gray-100"
              }`}
            >
              Found
            </button>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-sm text-gray-400">Sort:</span>
            <select
              value={sortType}
              onChange={(e) => { setSortType(e.target.value); setCurrentPage(1) }}
              className="px-4 py-2 rounded-full border border-gray-200 bg-white text-sm text-gray-700 outline-none shadow-sm"
            >
              <option value="newest">Latest</option>
              <option value="oldest">Oldest</option>
            </select>
          </div>

        </div>
      </div>

      {/* ITEMS */}
      {items.length === 0 ? (
        <p className="text-center text-gray-400 mt-16">No items found</p>
      ) : (
        <div className="mt-16 max-w-6xl mx-auto bg-white rounded-3xl 
        shadow-[0_20px_60px_rgba(0,0,0,0.06)] p-6 sm:p-8">

          <ul className="grid gap-6 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3">
            {items.map(each => (
              <ItemCard key={each.id} itemDetails={each} />
            ))}
          </ul>
        </div>
      )}

      {/* PAGINATION */}
      <div className="flex justify-center items-center gap-2 mt-12 flex-wrap">
        <button
          onClick={() => setCurrentPage(prev => prev - 1)}
          disabled={currentPage === 1}
          className="px-4 py-2 bg-white border border-gray-200 rounded-full text-sm disabled:opacity-40 hover:bg-gray-100"
        >
          Previous
        </button>

        {[...Array(totalPages)].map((_, i) => (
          <button
            key={i}
            onClick={() => setCurrentPage(i + 1)}
            className={`px-4 py-2 rounded-full text-sm ${
              currentPage === i + 1
                ? "bg-linear-to-r from-red-700 to-rose-900 text-white shadow"
                : "bg-white border border-gray-200 text-gray-600 hover:bg-gray-100"
            }`}
          >
            {i + 1}
          </button>
        ))}

        <button
          onClick={() => setCurrentPage(prev => prev + 1)}
          disabled={currentPage === totalPages}
          className="px-4 py-2 bg-white border border-gray-200 rounded-full text-sm disabled:opacity-40 hover:bg-gray-100"
        >
          Next
        </button>
      </div>

      {/* NEW SECTION */}
  
<section className="mt-20 px-6">
  <h2 className="text-center text-2xl md:text-3xl font-semibold text-gray-900 mb-10">
    How Foundara Works
  </h2>
  <div className="max-w-5xl mx-auto grid md:grid-cols-3 gap-6">
    <ProcessCard
      step="01"
      title="Report Lost Item"
      description="Post details about your lost item with location and description."
    />

    <ProcessCard
      step="02"
      title="Someone Finds It"
      description="Other students help identify the rightful owner."
    />

    <ProcessCard
      step="03"
      title="Get It Back"
      description="Connect and safely retrieve your item."
    />
  </div>

</section>
      <Footer />
    </div>
  )
}

export default HomePage