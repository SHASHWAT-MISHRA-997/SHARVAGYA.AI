type BrandMarkProps = { size?: number };

/** SHARVAGYA.AI logo mark: a stylised "S" orbit inside a glowing tile. */
export default function BrandMark({ size = 38 }: BrandMarkProps) {
  return (
    <span className="brand-mark" style={{ width: size, height: size, borderRadius: size * 0.3 }} aria-hidden="true">
      <svg viewBox="0 0 32 32" width={size * 0.62} height={size * 0.62} fill="none">
        <path
          d="M22.5 9.5c-1.6-1.6-3.9-2.5-6.6-2.5-4.3 0-7.4 2.3-7.4 5.6 0 7.2 15.2 3.8 15.2 10.4 0 3.1-3.1 5.4-7.6 5.4-2.9 0-5.4-1-7.1-2.7"
          stroke="#04101c"
          strokeWidth="3.2"
          strokeLinecap="round"
        />
        <circle cx="24.5" cy="8" r="2.2" fill="#04101c" />
      </svg>
    </span>
  );
}
