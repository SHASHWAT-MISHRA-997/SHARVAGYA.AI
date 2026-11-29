/**
 * Decorative wireframe globe with orbiting signal arcs. Pure SVG + CSS
 * transforms (GPU-composited), so it stays smooth without any canvas/WebGL
 * cost, and it freezes automatically for reduced-motion users.
 */

const MERIDIANS = [0, 30, 60, 90, 120, 150];
const PARALLELS = [-60, -30, 0, 30, 60];
const NODES = [
  { x: 118, y: 120, d: 0 },
  { x: 250, y: 92, d: 0.8 },
  { x: 300, y: 210, d: 1.6 },
  { x: 160, y: 270, d: 2.4 },
  { x: 214, y: 168, d: 3.2 },
];

export default function OrbitalGlobe() {
  return (
    <div className="auth-globe" aria-hidden="true">
      <svg viewBox="0 0 400 400">
        <defs>
          <radialGradient id="globe-core" cx="40%" cy="35%" r="70%">
            <stop offset="0%" stopColor="rgba(103,232,249,0.35)" />
            <stop offset="55%" stopColor="rgba(109,124,255,0.12)" />
            <stop offset="100%" stopColor="rgba(5,7,15,0)" />
          </radialGradient>
          <linearGradient id="arc-grad" x1="0" x2="1">
            <stop offset="0%" stopColor="#22d3ee" stopOpacity="0" />
            <stop offset="50%" stopColor="#22d3ee" />
            <stop offset="100%" stopColor="#a78bfa" stopOpacity="0" />
          </linearGradient>
        </defs>

        <circle cx="200" cy="200" r="170" fill="url(#globe-core)" />
        <circle cx="200" cy="200" r="150" fill="none" stroke="rgba(148,163,255,0.35)" strokeWidth="1" />

        <g className="globe-spin" style={{ transformOrigin: '200px 200px' }}>
          {MERIDIANS.map((angle) => (
            <ellipse
              key={angle}
              cx="200"
              cy="200"
              rx={Math.abs(150 * Math.cos((angle * Math.PI) / 180)) || 1}
              ry="150"
              fill="none"
              stroke="rgba(148,163,255,0.18)"
              strokeWidth="1"
            />
          ))}
        </g>
        {PARALLELS.map((lat) => {
          const y = 200 - 150 * Math.sin((lat * Math.PI) / 180);
          const rx = 150 * Math.cos((lat * Math.PI) / 180);
          return <ellipse key={lat} cx="200" cy={y} rx={rx} ry={rx * 0.18} fill="none" stroke="rgba(148,163,255,0.14)" />;
        })}

        <path d="M118 120 Q 190 30 250 92" fill="none" stroke="url(#arc-grad)" strokeWidth="2" className="globe-arc" />
        <path d="M250 92 Q 340 150 300 210" fill="none" stroke="url(#arc-grad)" strokeWidth="2" className="globe-arc" style={{ animationDelay: '1.2s' }} />
        <path d="M160 270 Q 120 190 214 168" fill="none" stroke="url(#arc-grad)" strokeWidth="2" className="globe-arc" style={{ animationDelay: '2.4s' }} />

        {NODES.map((node) => (
          <g key={`${node.x}-${node.y}`}>
            <circle cx={node.x} cy={node.y} r="10" fill="rgba(34,211,238,0.15)" className="globe-ping" style={{ animationDelay: `${node.d}s`, transformOrigin: `${node.x}px ${node.y}px` }} />
            <circle cx={node.x} cy={node.y} r="3.2" fill="#67e8f9" />
          </g>
        ))}

        <g className="globe-orbit" style={{ transformOrigin: '200px 200px' }}>
          <ellipse cx="200" cy="200" rx="188" ry="64" fill="none" stroke="rgba(167,139,250,0.35)" strokeDasharray="2 8" transform="rotate(-18 200 200)" />
          <circle cx="388" cy="200" r="4" fill="#a78bfa" transform="rotate(-18 200 200)" />
        </g>
      </svg>
      <style>{`
        .globe-spin { animation: globe-spin 40s linear infinite; }
        .globe-orbit { animation: globe-spin 18s linear infinite; }
        .globe-arc { stroke-dasharray: 260; stroke-dashoffset: 260; animation: globe-draw 3.6s ease-in-out infinite; }
        .globe-ping { animation: globe-ping 3.2s ease-out infinite; }
        @keyframes globe-spin { to { transform: rotate(360deg); } }
        @keyframes globe-draw { 0% { stroke-dashoffset: 260; opacity: 0; } 30% { opacity: 1; } 70% { stroke-dashoffset: 0; opacity: 1; } 100% { stroke-dashoffset: -260; opacity: 0; } }
        @keyframes globe-ping { 0% { transform: scale(0.4); opacity: 1; } 100% { transform: scale(2.6); opacity: 0; } }
      `}</style>
    </div>
  );
}
