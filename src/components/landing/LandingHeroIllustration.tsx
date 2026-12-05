"use client";

export function LandingHeroIllustration() {
  return (
    <div
      aria-hidden="true"
      className="relative mx-auto flex w-full max-w-[440px] items-center justify-center py-4 sm:py-6"
    >
      {/* Offset fine arch frame echoing UI.school */}
      <div className="relative h-[370px] w-[300px] sm:h-[420px] sm:w-[340px]">
        <div
          className="absolute -right-3 -top-3 h-full w-full rounded-t-[170px] border border-[var(--text-primary)]/40"
          style={{ borderBottomLeftRadius: "16px", borderBottomRightRadius: "16px" }}
        />

        {/* Pastel gradient arch canvas */}
        <div
          className="relative flex h-full w-full items-center justify-center overflow-hidden rounded-t-[170px] border border-[var(--border-hairline)] shadow-xl shadow-black/5"
          style={{
            borderBottomLeftRadius: "16px",
            borderBottomRightRadius: "16px",
            background:
              "linear-gradient(175deg, #C4B5FD 0%, #F3D5E8 52%, #FDE7B0 100%)",
          }}
        >
          {/* Subtle inner glow */}
          <div
            className="absolute inset-0 opacity-60"
            style={{
              background:
                "radial-gradient(circle at 30% 25%, rgba(255,255,255,0.55), transparent 55%)",
            }}
          />

          {/* Soft 3D Algorithm Blocks + Magnifying Glass SVG */}
          <svg
            viewBox="0 0 340 420"
            fill="none"
            className="relative z-10 h-full w-full"
          >
            <defs>
              <radialGradient id="spherePurple" cx="35%" cy="30%" r="70%">
                <stop offset="0%" stopColor="#F5EEFF" />
                <stop offset="45%" stopColor="#C084FC" />
                <stop offset="100%" stopColor="#7C3AED" />
              </radialGradient>
              <radialGradient id="spherePink" cx="35%" cy="30%" r="70%">
                <stop offset="0%" stopColor="#FFF5FA" />
                <stop offset="50%" stopColor="#F0ABFC" />
                <stop offset="100%" stopColor="#C026D3" />
              </radialGradient>
              <linearGradient id="tileGlass" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.96" />
                <stop offset="100%" stopColor="#F3F0FF" stopOpacity="0.88" />
              </linearGradient>
              <linearGradient id="targetTile" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#262335" />
                <stop offset="100%" stopColor="#111111" />
              </linearGradient>
              <filter id="softShadow" x="-20%" y="-20%" width="140%" height="140%">
                <feDropShadow
                  dx="0"
                  dy="14"
                  stdDeviation="12"
                  floodColor="#1E1B4B"
                  floodOpacity="0.16"
                />
              </filter>
            </defs>

            {/* Floating soft 3D sphere top-left */}
            <circle
              cx="56"
              cy="92"
              r="28"
              fill="url(#spherePurple)"
              filter="url(#softShadow)"
            />
            <ellipse
              cx="47"
              cy="82"
              rx="8"
              ry="4.5"
              transform="rotate(-25 47 82)"
              fill="#FFFFFF"
              fillOpacity="0.65"
            />

            {/* Floating soft 3D cloud */}
            <g filter="url(#softShadow)">
              <path
                d="M242 128h46c9 0 16-6.5 16-14.5S297 99 288 99c-1.5 0-2.9.2-4.2.5C280.6 91 272.2 85 262.5 85c-12.4 0-22.5 9.8-22.5 22 0 .9.1 1.7.2 2.6-6.9 1.3-12.2 7.1-12.2 14.1 0 2.4.6 4.6 1.6 6.5 2.7-1.4 5.8-2.2 9.4-2.2Z"
                fill="#FFFFFF"
                fillOpacity="0.88"
              />
            </g>

            {/* Floating 3D Number Tile: 23 */}
            <g
              transform="translate(52 178) rotate(-8)"
              filter="url(#softShadow)"
            >
              <rect
                width="74"
                height="84"
                rx="18"
                fill="url(#tileGlass)"
                stroke="#FFFFFF"
                strokeWidth="2"
              />
              <text
                x="37"
                y="24"
                textAnchor="middle"
                fill="#6E6B7A"
                fontSize="11"
                fontFamily="monospace"
                fontWeight="600"
              >
                idx 4
              </text>
              <text
                x="37"
                y="56"
                textAnchor="middle"
                fill="#111111"
                fontSize="26"
                fontWeight="800"
              >
                23
              </text>
            </g>

            {/* Centerpiece Elevated 3D Target Tile: 31 */}
            <g
              transform="translate(132 136) rotate(3)"
              filter="url(#softShadow)"
            >
              <rect
                width="86"
                height="98"
                rx="22"
                fill="url(#targetTile)"
                stroke="#A78BFA"
                strokeWidth="2.5"
              />
              <text
                x="43"
                y="26"
                textAnchor="middle"
                fill="#C4B5FD"
                fontSize="11"
                fontFamily="monospace"
                fontWeight="700"
              >
                TARGET
              </text>
              <text
                x="43"
                y="65"
                textAnchor="middle"
                fill="#F8F7F2"
                fontSize="32"
                fontWeight="800"
              >
                31
              </text>
            </g>

            {/* Floating 3D Number Tile: 38 */}
            <g
              transform="translate(218 192) rotate(9)"
              filter="url(#softShadow)"
            >
              <rect
                width="74"
                height="84"
                rx="18"
                fill="url(#tileGlass)"
                stroke="#FFFFFF"
                strokeWidth="2"
              />
              <text
                x="37"
                y="24"
                textAnchor="middle"
                fill="#6E6B7A"
                fontSize="11"
                fontFamily="monospace"
                fontWeight="600"
              >
                idx 6
              </text>
              <text
                x="37"
                y="56"
                textAnchor="middle"
                fill="#111111"
                fontSize="26"
                fontWeight="800"
              >
                38
              </text>
            </g>

            {/* Soft 3D Magnifying Glass */}
            <g
              transform="translate(154 218) rotate(-18)"
              filter="url(#softShadow)"
            >
              <rect
                x="46"
                y="84"
                width="16"
                height="62"
                rx="8"
                fill="#2E294E"
              />
              <circle
                cx="54"
                cy="48"
                r="40"
                fill="#FFFFFF"
                fillOpacity="0.32"
                stroke="#1F1C36"
                strokeWidth="9"
              />
              <path
                d="M32 32c6-9 17-14 28-12"
                stroke="#FFFFFF"
                strokeWidth="4"
                strokeLinecap="round"
                strokeOpacity="0.75"
              />
            </g>

            {/* Lower right 3D glossy pink/purple orb */}
            <circle
              cx="262"
              cy="332"
              r="22"
              fill="url(#spherePink)"
              filter="url(#softShadow)"
            />
            <circle cx="288" cy="316" r="8" fill="#E9D5FF" />
          </svg>
        </div>

        {/* Circular rotating badge echoing UI.school "Watch video" stamp */}
        <div className="animate-float-slow absolute -bottom-5 left-4 z-20 flex h-24 w-24 items-center justify-center rounded-full bg-[var(--bg-surface)]/90 shadow-lg backdrop-blur-md">
          <svg
            viewBox="0 0 100 100"
            className="animate-spin-slow h-full w-full"
          >
            <defs>
              <path
                id="circleStampPath"
                d="M 50, 50 m -36, 0 a 36,36 0 1,1 72,0 a 36,36 0 1,1 -72,0"
              />
            </defs>
            <text
              fill="var(--accent-lavender-strong)"
              fontSize="10.2"
              fontWeight="700"
              letterSpacing="2.4"
            >
              <textPath href="#circleStampPath">
                THINK • TRACE • SOLVE •
              </textPath>
            </text>
          </svg>
          <span className="absolute flex h-7 w-7 items-center justify-center rounded-full bg-[var(--cta-bg)] text-[10px] text-[var(--cta-text)]">
            ▶
          </span>
        </div>

        {/* Floating small sphere outside arch bottom-left */}
        <div
          className="animate-float-slow absolute -left-8 bottom-24 h-10 w-10 rounded-full shadow-lg"
          style={{
            background:
              "radial-gradient(circle at 35% 30%, #F5EEFF 0%, #A78BFA 60%, #6D28D9 100%)",
          }}
        />
      </div>
    </div>
  );
}
