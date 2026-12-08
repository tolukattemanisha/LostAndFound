import { useEffect, useState } from "react"
import ItemCard from "../components/ItemCard"
import ProcessCard from "../components/ProcessCard"
import { API_BASE_URL } from "../config/api"

const HomePage = () => {
  const [items, setItems] = useState([])
  const [filterType, setFilterType] = useState("All")
  const [searchInput, setSearchInput] = useState("")
  const [debouncedSearch, setDebouncedSearch] = useState("")
  const [sortType, setSortType] = useState("newest")
  const [currentPage, setCurrentPage] = useState(1)
  const [totalPages, setTotalPages] = useState(1)
  const [isLoading, setIsLoading] = useState(true)
  const [fetchError, setFetchError] = useState("")

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim())
    }, 300)
    return () => clearTimeout(timer)
  }, [searchInput])

  const onSelectTab = (tab) => {
    setFilterType(tab)
    setCurrentPage(1)
  }

  const onSearchInput = (e) => {
    setSearchInput(e.target.value)
    setCurrentPage(1)
  }

  const onSearchSubmit = (e) => {
    e.preventDefault()
    setDebouncedSearch(searchInput.trim())
    setCurrentPage(1)
  }

  useEffect(() => {
    let cancelled = false
    const getItems = async () => {
      try {
        setFetchError("")
        const type = filterType === "All" ? "" : filterType
        const params = new URLSearchParams({
          type,
          sort: sortType,
          search: debouncedSearch,
          page: String(currentPage),
          limit: "6",
        })
        const response = await fetch(`${API_BASE_URL}/api/items?${params.toString()}`)
        const data = await response.json()
        if (cancelled) return
        if (!response.ok) {
          setFetchError(data.message || "Failed to load campus items.")
          return
        }

        const formattedData = (data.items || []).map((each) => ({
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
            year: "numeric",
          }),
        }))

        setItems(formattedData)
        setTotalPages(Math.max(1, data.totalPages || 1))
      } catch (err) {
        console.error(err)
        if (!cancelled) {
          setFetchError("Cannot connect to backend server.")
        }
      } finally {
        if (!cancelled) setIsLoading(false)
      }
    }

    getItems()
    return () => {
      cancelled = true
    }
  }, [filterType, sortType, debouncedSearch, currentPage])

  return (
    <div className="min-h-screen bg-[#f6f6f7] pt-12 pb-12 px-4 sm:px-6 lg:px-8">
      {/* HERO */}
      <section aria-labelledby="hero-heading" className="mx-auto max-w-5xl text-center">
        <div className="inline-flex items-center rounded-full border border-red-200 bg-white px-4 py-1.5 shadow-sm mb-6">
          <span className="text-[11px] font-semibold uppercase tracking-[0.22em] text-red-800">
            Campus Lost &amp; Found
          </span>
        </div>

        <h1
          id="hero-heading"
          className="mx-auto max-w-4xl text-5xl sm:text-6xl md:text-7xl font-black tracking-[-0.05em] leading-[0.95] text-slate-900"
        >
          Lost It. <span className="text-red-800">Found It.</span> Return It.
        </h1>

        <p className="mt-6 max-w-2xl mx-auto text-lg leading-8 text-slate-700 font-medium">
          Helping students reconnect with lost items on campus — quickly and easily.
        </p>
      </section>

      {/* SEARCH + FILTER */}
      <div className="mt-10 flex flex-col items-center gap-6">
        <form onSubmit={onSearchSubmit} role="search" className="w-full max-w-lg">
          <label htmlFor="home-search" className="sr-only">
            Search items by name or description
          </label>
          <div className="flex items-center rounded-full bg-white px-6 py-3 shadow-[0_10px_30px_rgba(0,0,0,0.06)] border border-gray-300">
            <input
              id="home-search"
              type="search"
              value={searchInput}
              placeholder="Search by item name or description..."
              onChange={onSearchInput}
              className="flex-1 bg-transparent text-gray-900 outline-none placeholder:text-gray-500"
            />

            <button
              type="submit"
              aria-label="Search items"
              className="ml-3 w-9 h-9 rounded-full bg-red-800 hover:bg-red-900 flex items-center justify-center text-white shadow-sm transition"
            >
              <span aria-hidden="true">🔍</span>
            </button>
          </div>
        </form>

        <div className="flex items-center gap-4 flex-wrap justify-center">
          <div
            role="tablist"
            aria-label="Filter items by status"
            className="flex bg-white border border-gray-300 rounded-full p-1 shadow-sm"
          >
            {[
              { id: "All", label: "All" },
              { id: "lost", label: "Lost" },
              { id: "found", label: "Found" },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={filterType === tab.id}
                onClick={() => onSelectTab(tab.id)}
                className={`px-5 py-1.5 rounded-full text-sm font-medium transition ${
                  filterType === tab.id
                    ? "bg-red-800 text-white shadow-sm"
                    : "text-gray-700 hover:bg-gray-100"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <label htmlFor="home-sort" className="text-sm font-medium text-gray-700">
              Sort:
            </label>
            <select
              id="home-sort"
              value={sortType}
              onChange={(e) => {
                setSortType(e.target.value)
                setCurrentPage(1)
              }}
              className="px-4 py-2 rounded-full border border-gray-300 bg-white text-sm text-gray-800 outline-none shadow-sm"
            >
              <option value="newest">Latest</option>
              <option value="oldest">Oldest</option>
            </select>
          </div>
        </div>
      </div>

      {/* ITEMS */}
      {fetchError && (
        <p role="alert" aria-live="assertive" className="max-w-lg mx-auto mt-8 text-center text-sm text-red-900 bg-red-50 border border-red-200 rounded-xl px-4 py-3">
          {fetchError}
        </p>
      )}
      {isLoading ? (
        <p role="status" aria-live="polite" className="text-center text-gray-700 mt-16">
          Loading campus items...
        </p>
      ) : items.length === 0 ? (
        <p role="status" aria-live="polite" className="text-center text-gray-700 mt-16">
          No items found matching your current filter.
        </p>
      ) : (
        <div className="mt-12 max-w-6xl mx-auto bg-white rounded-3xl shadow-[0_20px_60px_rgba(0,0,0,0.06)] p-6 sm:p-8">
          <ul className="grid gap-6 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((each) => (
              <ItemCard key={each.id} itemDetails={each} />
            ))}
          </ul>
        </div>
      )}

      {/* PAGINATION */}
      <nav aria-label="Pagination" className="flex justify-center items-center gap-2 mt-12 flex-wrap">
        <button
          type="button"
          onClick={() => setCurrentPage((prev) => prev - 1)}
          disabled={currentPage === 1}
          className="px-4 py-2 bg-white border border-gray-300 text-gray-800 rounded-full text-sm disabled:opacity-40 hover:bg-gray-100"
        >
          Previous
        </button>

        {[...Array(totalPages)].map((_, i) => (
          <button
            key={i}
            type="button"
            aria-current={currentPage === i + 1 ? "page" : undefined}
            onClick={() => setCurrentPage(i + 1)}
            className={`px-4 py-2 rounded-full text-sm font-medium ${
              currentPage === i + 1
                ? "bg-red-800 text-white shadow"
                : "bg-white border border-gray-300 text-gray-800 hover:bg-gray-100"
            }`}
          >
            {i + 1}
          </button>
        ))}

        <button
          type="button"
          onClick={() => setCurrentPage((prev) => prev + 1)}
          disabled={currentPage === totalPages}
          className="px-4 py-2 bg-white border border-gray-300 text-gray-800 rounded-full text-sm disabled:opacity-40 hover:bg-gray-100"
        >
          Next
        </button>
      </nav>

      {/* HOW IT WORKS */}
      <section aria-labelledby="how-it-works-heading" className="mt-20 px-6">
        <h2 id="how-it-works-heading" className="text-center text-2xl md:text-3xl font-semibold text-gray-900 mb-10">
          How Foundera Works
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
    </div>
  )
}

export default HomePage
