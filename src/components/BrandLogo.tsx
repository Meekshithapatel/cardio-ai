interface BrandLogoProps {
  inverted?: boolean;
  onClick?: () => void;
}

export function BrandLogo({ inverted = false, onClick }: BrandLogoProps) {
  const content = (
    <span className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0">
      <svg
        width="28"
        height="28"
        viewBox="0 0 32 32"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect
          width="32"
          height="32"
          rx="8"
          fill={inverted ? '#14B8A6' : '#0F2942'}
        />
        <path
          d="M16 24.2C16 24.2 7.5 19.2 7.5 13C7.5 10.3 9.6 8.2 12.1 8.2C13.7 8.2 15.1 9 16 10.3C16.9 9 18.3 8.2 19.9 8.2C22.4 8.2 24.5 10.3 24.5 13C24.5 19.2 16 24.2 16 24.2Z"
          stroke="#FFFFFF"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M9.5 15.5H12.8L14.4 12.5L16.6 18.5L18.4 14.5L19.6 15.5H22.5"
          stroke={inverted ? '#091B2D' : '#2DD4BF'}
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <span
        className={`text-lg font-bold tracking-tight font-[var(--font-display)] ${
          inverted ? 'text-white' : 'text-[#0F2942]'
        }`}
      >
        CardioLens XAI
      </span>
    </span>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488] rounded-lg cursor-pointer whitespace-nowrap shrink-0"
      >
        {content}
      </button>
    );
  }
  return content;
}
