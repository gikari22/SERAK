export default function PortalLoading() {
  return (
    <div
      className="flex min-h-[60vh] flex-col items-center justify-center px-4"
      role="status"
      aria-busy="true"
      aria-label="Memuat halaman"
    >
      <style>{`
        @keyframes doomSpinCW {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        @keyframes doomSpinCCW {
          from { transform: rotate(360deg); }
          to { transform: rotate(0deg); }
        }
        @keyframes doomCorePulse {
          0%, 100% { transform: scale(0.92); opacity: 0.88; }
          50% { transform: scale(1.06); opacity: 1; }
        }
        @keyframes kirbyFlicker {
          0%, 100% { opacity: 0.95; }
          50% { opacity: 0.45; }
        }
        .doom-cw {
          transform-origin: 60px 60px;
          animation: doomSpinCW 3.4s linear infinite;
        }
        .doom-ccw {
          transform-origin: 60px 60px;
          animation: doomSpinCCW 2.2s linear infinite;
        }
        .doom-krackle {
          transform-origin: 60px 60px;
          animation: doomSpinCW 5.5s linear infinite, kirbyFlicker 1.1s ease-in-out infinite;
        }
        .doom-core {
          transform-origin: 60px 60px;
          animation: doomCorePulse 1.6s ease-in-out infinite;
        }
        @media (prefers-reduced-motion: reduce) {
          .doom-cw, .doom-ccw, .doom-krackle, .doom-core {
            animation: none;
          }
        }
      `}</style>

      <div className="relative flex items-center justify-center">
        <svg
          width="104"
          height="104"
          viewBox="0 0 120 120"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
        >
          <defs>
            <radialGradient id="doomPortalCore" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#6EE7B7" />
              <stop offset="38%" stopColor="#10B981" />
              <stop offset="72%" stopColor="#0E3B2C" />
              <stop offset="100%" stopColor="#071F17" />
            </radialGradient>
          </defs>

          {/* Halo tipis luar */}
          <circle
            cx="60"
            cy="60"
            r="52"
            stroke="#0E3B2C"
            strokeOpacity="0.18"
            strokeWidth="1.5"
          />

          {/* Cincin luar arsitektural (searah jarum jam) */}
          <g className="doom-cw">
            <circle
              cx="60"
              cy="60"
              r="45"
              stroke="#0E3B2C"
              strokeWidth="2.5"
              strokeDasharray="18 7 4 7"
              strokeLinecap="square"
            />
            {/* 4 penanda arah warna brass */}
            <rect x="58.5" y="10" width="3" height="7" fill="#B45309" />
            <rect x="58.5" y="103" width="3" height="7" fill="#B45309" />
            <rect x="10" y="58.5" width="7" height="3" fill="#B45309" />
            <rect x="103" y="58.5" width="7" height="3" fill="#B45309" />
          </g>

          {/* Cincin energi dalam (berlawanan jarum jam) */}
          <g className="doom-ccw">
            <circle
              cx="60"
              cy="60"
              r="34"
              stroke="#10B981"
              strokeWidth="2"
              strokeDasharray="12 6 2 6"
            />
            <polygon
              points="60,24 63,30 57,30"
              fill="#34D399"
            />
            <polygon
              points="60,96 63,90 57,90"
              fill="#34D399"
            />
          </g>

          {/* Inti portal hijau berdenyut */}
          <circle
            cx="60"
            cy="60"
            r="26"
            fill="url(#doomPortalCore)"
            className="doom-core"
          />

          {/* Titik energi Kirby Krackle (hitam pekat + emerald menyala) */}
          <g className="doom-krackle">
            {/* Cluster kanan atas */}
            <circle cx="88" cy="28" r="4.2" fill="#071F17" />
            <circle cx="94" cy="34" r="2.4" fill="#071F17" />
            <circle cx="83" cy="23" r="1.8" fill="#10B981" />
            <circle cx="97" cy="27" r="1.5" fill="#34D399" />

            {/* Cluster kiri bawah */}
            <circle cx="31" cy="91" r="4.5" fill="#071F17" />
            <circle cx="24" cy="84" r="2.6" fill="#071F17" />
            <circle cx="37" cy="96" r="2" fill="#10B981" />
            <circle cx="22" cy="92" r="1.4" fill="#34D399" />

            {/* Cluster kiri atas */}
            <circle cx="26" cy="36" r="3.4" fill="#071F17" />
            <circle cx="32" cy="29" r="2" fill="#10B981" />
            <circle cx="20" cy="42" r="1.6" fill="#071F17" />

            {/* Cluster kanan bawah */}
            <circle cx="93" cy="82" r="3.6" fill="#071F17" />
            <circle cx="87" cy="89" r="2.2" fill="#10B981" />
            <circle cx="99" cy="76" r="1.6" fill="#071F17" />
          </g>

          {/* Monogram inti SERAK */}
          <text
            x="60"
            y="65"
            textAnchor="middle"
            fill="#ECFDF5"
            fontSize="16"
            fontWeight="700"
            fontFamily="var(--font-mono), monospace"
          >
            S
          </text>
        </svg>
      </div>

      <p className="mt-4 font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-[#0E3B2C]">
        Membuka Portal SERAK...
      </p>
      <p className="mt-1 text-xs text-[#4B5A55]">
        Menyelaraskan data operasional
      </p>
    </div>
  );
}