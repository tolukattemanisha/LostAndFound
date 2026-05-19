const Footer = () => {
  return (
    <footer className="mt-24 bg-linear-to-b from-red-900 to-red-950 text-white">

      {/* MAIN */}
      <div className="max-w-6xl mx-auto px-8 py-14 grid md:grid-cols-3 gap-10">

        {/* BRAND */}
        <div>
          <h2 className="text-xl font-bold tracking-tight bg-linear-to-r from-white to-red-200 bg-clip-text text-transparent">
            Foundara
          </h2>
          <p className="mt-3 text-[13px] text-red-200/70 leading-relaxed max-w-xs">
            Helping students reconnect with the things they thought were gone —
            quickly, safely, and efficiently.
          </p>
        </div>

        {/* LINKS */}
        <div>
          <h3 className="text-[11px] font-semibold uppercase tracking-[0.18em] text-red-400 mb-5">
            Quick Links
          </h3>
          <ul className="space-y-3 text-[13px]">
            {["Home", "Post Item", "Login"].map((item, i) => (
              <li
                key={i}
                className="text-red-100/60 cursor-pointer hover:text-white transition-all duration-200 hover:translate-x-1 w-fit"
              >
                {item}
              </li>
            ))}
          </ul>
        </div>

        {/* PROJECT */}
        <div>
          <h3 className="text-[11px] font-semibold uppercase tracking-[0.18em] text-red-400 mb-5">
            Project
          </h3>
          <ul className="space-y-3 text-[13px]">
            {["GitHub", "Report Issue"].map((item, i) => (
              <li
                key={i}
                className="text-red-100/60 cursor-pointer hover:text-white transition-all duration-200 hover:translate-x-1 w-fit"
              >
                {item}
              </li>
            ))}
          </ul>
        </div>

      </div>

      {/* DIVIDER */}
      <div className="h-px mx-8 bg-linear-to-r from-transparent via-red-400/20 to-transparent" />

      {/* BOTTOM */}
      <div className="text-center py-5 text-[12px] text-red-200/40 tracking-wide">
        © {new Date().getFullYear()} Foundera. Built for campus communities.
      </div>

    </footer>
  )
}

export default Footer