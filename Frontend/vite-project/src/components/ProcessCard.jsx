const ProcessCard = ({ step, title, description }) => {
  return (
    <div className="group bg-white p-6 rounded-xl border border-gray-100 shadow-sm hover:shadow-[0_8px_30px_rgba(185,28,28,0.08)] 
    hover:-translate-y-1 transition-all duration-300 border-l-2 border-l-red-200 hover:border-l-red-500">

      <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-red-400 group-hover:text-red-600 transition-colors duration-200 mb-3">
        Step {step}
      </p>

      <h3 className="font-semibold text-gray-900 mb-2 text-[15px] tracking-tight">
        {title}
      </h3>

      <p className="text-[13px] text-gray-600 leading-relaxed">
        {description}
      </p>

    </div>
  )
}

export default ProcessCard