import type { Hole } from "@/lib/game/holes";
import { mandoGates } from "@/lib/game/mandos";

export default function MandoMap({ hole, unit }: { hole: Hole; unit: number }) {
  return (
    <g data-mando-map="">
      {mandoGates(hole).map((g, i) => {
        const rx = Math.cos(g.heading), rz = -Math.sin(g.heading);
        return (
          <g key={i}>
            {g.markers.map((m, j) => {
              const ax = m.x + rx * m.side * 4 * unit, az = m.z + rz * m.side * 4 * unit;
              return (
                <g key={j}>
                  <line x1={m.x} y1={-m.z} x2={m.x - rx * m.side * 12} y2={-(m.z - rz * m.side * 12)} stroke="#ff3b30" strokeWidth={0.6 * unit} strokeDasharray={`${unit} ${unit}`} />
                  <line x1={m.x} y1={-m.z} x2={ax} y2={-az} stroke="#3dff6e" strokeWidth={0.8 * unit} />
                  <circle cx={ax} cy={-az} r={0.8 * unit} fill="#3dff6e" />
                  <circle cx={m.x} cy={-m.z} r={1.6 * unit} fill="#ff7a1a" stroke="#111" strokeWidth={0.5 * unit} />
                </g>
              );
            })}
          </g>
        );
      })}
    </g>
  );
}
