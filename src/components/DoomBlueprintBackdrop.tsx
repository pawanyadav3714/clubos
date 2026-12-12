export default function DoomBlueprintBackdrop() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden select-none bg-[radial-gradient(ellipse_at_top,#0a242c_0%,#051319_48%,#030b10_100%)]"
    >
      {/* Ambient Doom Emerald & Burnished Gold Radial Glow */}
      <div
        className="absolute inset-0"
        style={{
          backgroundImage:
            'radial-gradient(circle at 50% 24%, rgba(16, 185, 129, 0.14) 0%, rgba(232, 198, 125, 0.05) 30%, transparent 65%), radial-gradient(circle at 85% 80%, rgba(20, 184, 166, 0.1) 0%, transparent 45%)',
        }}
      />

      {/* Top-left slow rotating blueprint gear */}
      <svg
        viewBox="0 0 220 220"
        className="absolute -top-10 -left-10 w-56 h-56 md:w-72 md:h-72 text-emerald-300/12 animate-spin-slow"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.2"
      >
        <circle cx="110" cy="110" r="56" />
        <circle cx="110" cy="110" r="82" strokeDasharray="8 10" />
        <path d="M110 14v16M110 190v16M14 110h16M190 110h16M42 42l12 12M166 166l12 12M178 42l-12 12M54 166l-12 12" />
        <circle cx="110" cy="110" r="95" strokeDasharray="16 14" strokeWidth="1.5" />
      </svg>

      {/* Bottom-right large rotating blueprint gear */}
      <svg
        viewBox="0 0 280 280"
        className="absolute -bottom-16 -right-14 w-72 h-72 md:w-[26rem] md:h-[26rem] text-emerald-300/12 animate-spin-slow-reverse"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.2"
      >
        <circle cx="140" cy="140" r="70" />
        <circle cx="140" cy="140" r="102" strokeDasharray="10 12" />
        <circle cx="140" cy="140" r="126" strokeDasharray="20 14" strokeWidth="1.8" />
        <path d="M140 8v20M140 252v20M8 140h20M252 140h20M47 47l14 14M219 219l14 14M233 47l-14 14M61 219l-14 14" />
      </svg>

      {/* Constellation Mesh & Technical Silhouettes */}
      <svg
        viewBox="0 0 1440 900"
        preserveAspectRatio="xMidYMid slice"
        className="w-full h-full opacity-55"
        fill="none"
      >
        {/* Left constellation cluster */}
        <g stroke="#34d399" strokeOpacity="0.18" strokeWidth="1">
          <line x1="90" y1="560" x2="205" y2="590" />
          <line x1="205" y1="590" x2="295" y2="535" />
          <line x1="295" y1="535" x2="365" y2="635" />
          <line x1="205" y1="590" x2="255" y2="705" />
          <line x1="90" y1="560" x2="165" y2="685" />
          <line x1="165" y1="685" x2="255" y2="705" />
          <line x1="280" y1="180" x2="385" y2="265" />
          <line x1="385" y1="265" x2="330" y2="385" />
          <line x1="470" y1="95" x2="565" y2="140" />
        </g>

        {/* Right constellation cluster */}
        <g stroke="#2dd4bf" strokeOpacity="0.18" strokeWidth="1">
          <line x1="940" y1="145" x2="1030" y2="105" />
          <line x1="1030" y1="105" x2="995" y2="230" />
          <line x1="940" y1="145" x2="995" y2="230" />
          <line x1="1130" y1="590" x2="1025" y2="675" />
          <line x1="1025" y1="675" x2="945" y2="620" />
          <line x1="1250" y1="210" x2="1335" y2="165" />
          <line x1="1335" y1="165" x2="1380" y2="270" />
        </g>

        {/* Glowing emerald & gold constellation nodes */}
        <g fill="#34d399" fillOpacity="0.52">
          <circle cx="90" cy="560" r="2.5" />
          <circle cx="205" cy="590" r="3" />
          <circle cx="295" cy="535" r="2.5" />
          <circle cx="365" cy="635" r="2" />
          <circle cx="255" cy="705" r="3.5" fill="#e8c67d" fillOpacity="0.6" />
          <circle cx="165" cy="685" r="2" />
          <circle cx="280" cy="180" r="2" />
          <circle cx="385" cy="265" r="2.5" fill="#e8c67d" fillOpacity="0.55" />
          <circle cx="330" cy="385" r="2" />
          <circle cx="940" cy="145" r="2.5" />
          <circle cx="1030" cy="105" r="2" />
          <circle cx="995" cy="230" r="2.5" fill="#e8c67d" fillOpacity="0.5" />
          <circle cx="1130" cy="590" r="2" />
          <circle cx="1025" cy="675" r="3" />
          <circle cx="945" cy="620" r="2" />
          <circle cx="1335" cy="165" r="2.5" />
          <circle cx="1380" cy="270" r="2" />
        </g>

        {/* Bottom-left schematic robotic arm & drone line-art */}
        <g stroke="#34d399" strokeOpacity="0.22" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round">
          <path d="M52 848h58M62 848v-10h38v10M74 838l-14-48 34-40 22 14" />
          <circle cx="60" cy="790" r="6" />
          <circle cx="94" cy="750" r="6" />
          <path d="M116 764l12-8M116 764l8 12" />
          {/* Drone silhouette */}
          <rect x="214" y="772" width="32" height="16" rx="5" />
          <circle cx="230" cy="780" r="4" />
          <path d="M196 764h20M244 764h20M214 776l-10-12M246 776l10-12" />
        </g>

        {/* Bottom-right interlocked blueprint gears */}
        <g stroke="#e8c67d" strokeOpacity="0.2" strokeWidth="1.25">
          <circle cx="1185" cy="805" r="28" strokeDasharray="6 5" />
          <circle cx="1185" cy="805" r="11" />
          <circle cx="1234" cy="770" r="18" strokeDasharray="4 4" />
          <circle cx="1234" cy="770" r="7" />
        </g>
      </svg>
    </div>
  );
}
