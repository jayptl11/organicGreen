"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useState, type CSSProperties } from "react";
import { Snowflake } from "lucide-react";
import { counts, seasonAt, seasonSettings, type Season, type SeasonSettings } from "@/lib/season";

const sprites = {
  xuan: [1, 2, 0, 3, 1, 1, 2, 0, 3, 1, 0, 3],
  ha: [4, 5, 6, 4, 5, 4, 4, 7, 5, 4, 5, 4],
  thu: [8, 9, 11, 10, 9, 8, 10, 11, 9, 10, 8, 11],
  tet: [0, 2, 2, 0, 1, 3, 0, 2, 0, 2, 1, 3],
};
const starts = [0.14, 0.64, 0.56, 0.32, 0.9, 0.07, 0.34, 0.94, 0.72, 0.51, 0.23, 0.64];
const depths = [2, 1, 3, 0, 1, 2, 0, 3, 2, 1, 3, 0];
const tiles = [0, 100 / 3, 200 / 3, 100];

export function SeasonLayer({
  season,
  settings,
  preview = false,
}: {
  season: Season;
  settings: SeasonSettings;
  preview?: boolean;
}) {
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    const sync = () => setHidden(document.hidden);
    sync();
    document.addEventListener("visibilitychange", sync);
    return () => document.removeEventListener("visibilitychange", sync);
  }, []);
  if (settings.enabled === "off") return null;
  const count = counts[settings.density];
  return (
    <div
      aria-hidden="true"
      className={"season-sky" + (preview ? " season-preview" : "")}
      data-density={settings.density}
      data-season={season}
      data-header={settings.header}
      data-paused={hidden}
      data-wind={settings.wind}
      data-strength={settings.strength}
    >
      <div className="season-wind">
        {starts.slice(0, count).map((phase, i) => {
          const tile = season === "dong" ? -1 : sprites[season][i];
          const butterfly = tile === 6 || tile === 7;
          const depth = depths[i];
          // Stagger the two central paths by half a cycle so they never fade out together.
          const center = i < 2;
          const seconds = (preview ? 8 : 13) + (center ? 2 : ((i * 7) % 5) + depth * 0.9);
          const style = {
            "--delay": -phase * seconds + "s",
            "--duration": seconds + "s",
            "--lane": [44, 39, 5, 6, 22, 24, 12, 14, 32, 3, 2, 28][i] + "%",
            "--size": (season === "dong" ? 13 + depth * 4 : butterfly ? 29 : 15 + depth * 5) + "px",
            "--alpha": center ? 0.58 : 0.53 + depth * 0.105,
            "--sway": (i % 2 ? -1 : 1) * (1.1 + depth * 0.36) + "cqw",
            "--turn": (i % 3 === 0 ? -1 : 1) * (195 + depth * 75) + "deg",
            "--spin": ((i * 47) % 180) + "deg",
            backgroundPosition: tile >= 0 ? tiles[tile % 4] + "% " + tiles[Math.floor(tile / 4)] + "%" : undefined,
          } as CSSProperties;
          return (
            <span key={i} style={style} className={"season-piece" + (butterfly ? " season-butterfly" : "")}>
              {tile < 0 && (i % 4 === 3 ? <i /> : <Snowflake size="100%" strokeWidth={1.65} />)}
            </span>
          );
        })}
      </div>
    </div>
  );
}

export function SeasonalEffects({ settings, demo }: { settings: SeasonSettings; demo: boolean }) {
  const path = usePathname();
  const query = useSearchParams();
  const config =
    demo && query.has("mua")
      ? seasonSettings({
          ...settings,
          enabled: "on",
          mode: query.get("mua"),
          wind: query.get("gio") ?? settings.wind,
          strength: query.get("suc") ?? settings.strength,
          density: query.get("matdo") ?? settings.density,
          header: query.get("vien") ?? settings.header,
        })
      : settings;
  const [now, setNow] = useState<Date>();
  const disabled = path.startsWith("/quan-tri") || config.enabled === "off";
  useEffect(() => {
    if (disabled) return;
    const refresh = () => setNow(new Date());
    refresh();
    if (config.mode !== "auto") return;
    const timer = setInterval(refresh, 3600000);
    return () => clearInterval(timer);
  }, [disabled, config.mode]);
  if (disabled || !now) return null;
  return <SeasonLayer season={seasonAt(config.mode, now)} settings={config} />;
}
