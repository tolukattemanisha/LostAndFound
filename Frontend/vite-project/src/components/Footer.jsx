import { Link } from "react-router-dom"

const Footer = () => {
  return (
    <footer className="mt-16 bg-linear-to-b from-red-900 to-red-950 text-white">
      <div className="max-w-6xl mx-auto px-8 py-12 grid md:grid-cols-3 gap-10">
        <div>
          <p className="text-xl font-bold tracking-tight text-white">
            Foundera
          </p>
          <p className="mt-3 text-[13px] text-red-100 leading-relaxed max-w-xs">
            Helping students reconnect with the things they thought were gone —
            quickly, safely, and efficiently.
          </p>
        </div>

        <div>
          <h2 className="text-[11px] font-semibold uppercase tracking-[0.18em] text-red-200 mb-4">
            Quick Links
          </h2>
          <ul className="space-y-2.5 text-[13px]">
            <li>
              <Link to="/" className="text-red-100 hover:text-white underline-offset-2 hover:underline">
                Home
              </Link>
            </li>
            <li>
              <Link to="/post" className="text-red-100 hover:text-white underline-offset-2 hover:underline">
                Post Item
              </Link>
            </li>
            <li>
              <Link to="/matches" className="text-red-100 hover:text-white underline-offset-2 hover:underline">
                Matches
              </Link>
            </li>
            <li>
              <Link to="/login" className="text-red-100 hover:text-white underline-offset-2 hover:underline">
                Login
              </Link>
            </li>
          </ul>
        </div>

        <div>
          <h2 className="text-[11px] font-semibold uppercase tracking-[0.18em] text-red-200 mb-4">
            Project
          </h2>
          <ul className="space-y-2.5 text-[13px] text-red-100">
            <li>Campus Lost &amp; Found AI</li>
            <li>Powered by Google Gemini</li>
          </ul>
        </div>
      </div>

      <div className="h-px mx-8 bg-red-300/25" />

      <div className="text-center py-5 text-[12px] text-red-100 tracking-wide">
        © {new Date().getFullYear()} Foundera. Built for campus communities.
      </div>
    </footer>
  )
}

export default Footer
