interface PadhAILogoIconProps {
  className?: string;
}

export function PadhAILogoIcon({
  className = "h-9 w-9",
}: PadhAILogoIconProps) {
  return (
    <svg
      aria-hidden="true"
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 100 100"
      className={className}
    >
      <rect x="2" y="2" width="96" height="96" rx="25" fill="#A78BFA" />
      <path
        d="M50 36 Q32 24 19 31 L19 66 Q35 61 50 73 Q65 61 81 66 L81 31 Q68 24 50 36Z"
        stroke="#17161D"
        strokeWidth="4"
        strokeLinejoin="round"
        strokeLinecap="round"
        fill="none"
      />
      <path
        d="M50 36 V73"
        stroke="#17161D"
        strokeWidth="4"
        strokeLinecap="round"
      />
      <path
        d="M72 9 L76 20 L87 24 L76 28 L72 39 L68 28 L57 24 L68 20Z"
        fill="#17161D"
        stroke="#A78BFA"
        strokeWidth="2"
      />
    </svg>
  );
}

interface PadhAILogoProps {
  iconClassName?: string;
  textClassName?: string;
}

export function PadhAILogo({
  iconClassName = "h-9 w-9",
  textClassName = "text-lg",
}: PadhAILogoProps) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <PadhAILogoIcon className={`${iconClassName} shrink-0 transition-transform duration-200 group-hover:scale-105`} />
      <span
        className={`font-extrabold tracking-tight text-[var(--text-primary)] ${textClassName}`}
      >
        Padh<span style={{ color: "var(--wordmark-ai)" }}>AI</span>
      </span>
    </span>
  );
}
