import Link from "next/link";

export default function HomeGamePromo() {
  return (
    <section aria-labelledby="home-game-title" className="mt-8 overflow-hidden rounded-2xl border border-neon/40 bg-card/95 shadow-xl">
      <div className="grid sm:grid-cols-[1fr_0.8fr]">
        <div className="p-5 sm:p-6">
          <p className="font-sport text-xs font-bold uppercase tracking-[0.2em] text-neon">Virtual disc golf</p>
          <h2 id="home-game-title" className="mt-2 font-display text-3xl leading-none text-ink sm:text-4xl">
            Think you can hit an ace?
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-muted">
            Step up to the tee, read the wind, and shape your shot. Play with your own avatar and custom dyes, or build a hole of your own.
          </p>
          <div className="mt-4 flex flex-wrap gap-2 text-xs font-semibold text-ink">
            {["Play courses", "Create holes", "Save your aces"].map((feature) => (
              <span key={feature} className="rounded-full border border-line bg-inset px-3 py-1">{feature}</span>
            ))}
          </div>
          <Link
            href="/game"
            className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-full bg-neon px-5 py-3 text-center font-sport text-sm font-bold uppercase tracking-[0.12em] text-desk transition hover:brightness-110 sm:w-auto"
          >
            Play Virtual Disc Golf <span aria-hidden="true">→</span>
          </Link>
        </div>
        <Link href="/game" aria-label="Play Virtual Disc Golf" className="relative order-first block min-h-44 overflow-hidden sm:order-last sm:min-h-36">
          <svg viewBox="0 -10 240 320" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 h-full w-full" aria-hidden="true">
            <defs>
              <linearGradient id="promo-sky" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="320">
                <stop offset="0" stopColor="#527fa5" />
                <stop offset="1" stopColor="#c5dce0" />
              </linearGradient>
              <linearGradient id="promo-disc" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0" stopColor="#ffdf70" />
                <stop offset="0.5" stopColor="#ff9d45" />
                <stop offset="1" stopColor="#f45c91" />
              </linearGradient>
            </defs>
            <rect x="-1000" y="-1000" width="2240" height="2320" fill="url(#promo-sky)" />
            <circle cx="55" cy="65" r="25" fill="#fff4c7" opacity="0.8" />
            <path d="M-1000 155 H0 Q65 105 125 145 T240 130 H1240 V1320 H-1000Z" fill="#376c45" />
            <path d="M-1000 190 H0 Q120 150 240 185 H1240 V1320 H-1000Z" fill="#4d8c43" />
            <g fill="#2c5d3b">
              {[-480, -360, -240, -120, 360, 480, 600, 720].map((x) => (
                <path key={x} transform={`translate(${x} 0)`} d="M25 95 L0 145 H12 L-5 190 H55 L38 145 H50Z" />
              ))}
            </g>
            <path d="M145 180 L190 180 L240 320 H0Z" fill="#70ad51" />
            <path d="M151 180 L163 180 L95 320 H45Z M176 180 L185 180 L240 300 V320 H180Z" fill="#7db85b" />
            <g fill="#214f35">
              <path d="M25 95 L0 145 H12 L-5 180 H55 L38 145 H50Z" />
              <path d="M65 125 L40 168 H50 L36 195 H94 L80 168 H90Z" />
              <path d="M220 80 L190 140 H203 L183 185 H255 L238 140 H250Z" />
              <path d="M12 150 L-15 210 H-2 L-20 250 H45 L27 210 H38Z" />
            </g>
            <g transform="translate(120 150) scale(0.78) translate(-120 -155)">
            <ellipse cx="165" cy="215" rx="48" ry="12" fill="#e9f5d8" opacity="0.25" />
            <ellipse cx="165" cy="215" rx="25" ry="6" fill="#173e28" opacity="0.5" />
            <path d="M165 115 V215 M165 207 L145 218 M165 207 L185 218" stroke="#e5e7df" strokeWidth="4" />
            <path d="M139 119 H191 V132 H139Z" fill="#f5c542" />
            <g stroke="#f1f3e8" strokeWidth="2">
              <path d="M143 132 L153 174 M150 132 L158 174 M157 132 L162 174 M165 132 V174 M173 132 L168 174 M180 132 L172 174 M187 132 L177 174" />
            </g>
            <path d="M139 171 Q165 181 191 171 L183 194 Q165 201 147 194Z" fill="#e0e4d8" stroke="#f5c542" strokeWidth="3" />
            <path d="M35 245 Q65 75 160 145" fill="none" stroke="#fff" strokeWidth="3" strokeDasharray="6 7" strokeLinecap="round" />
            <g transform="translate(75 135) rotate(-25)">
              <ellipse cx="0" cy="5" rx="34" ry="13" fill="#a94d38" />
              <ellipse rx="34" ry="13" fill="url(#promo-disc)" stroke="#fff2c4" strokeWidth="2" />
              <ellipse rx="24" ry="8" fill="none" stroke="#fff" strokeOpacity="0.5" strokeWidth="1.5" />
            </g>
            </g>
          </svg>
        </Link>
      </div>
    </section>
  );
}
