"use client";

export default function DiscLoader({ message }: { message: string }) {
  return (
    <div className="disc-loader" role="status" aria-live="polite">
      <div className="disc-scene" aria-hidden="true">
        <div className="disc-glow" />
        <div className="disc-flight">
          <div className="disc-body">
            <div className="disc-rim-shell">
              <div className="disc-plate">
                <span className="disc-stamp">
                  <span className="disc-stamp-mark">SD</span>
                  <span className="disc-stamp-label">PDGA</span>
                </span>
              </div>
            </div>
          </div>
        </div>
        <div className="disc-shadow" />
      </div>
      <p className="disc-loader-message">{message || "Looking up that PDGA number…"}</p>
    </div>
  );
}
