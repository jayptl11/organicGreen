export const seasons = {
  xuan: "Xuân",
  ha: "Hạ",
  thu: "Thu",
  dong: "Đông",
  tet: "Tết Nguyên đán",
};
export type Season = keyof typeof seasons;
export const choices = {
  enabled: { on: "Bật", off: "Tắt" },
  mode: { auto: "Theo tháng", ...seasons },
  density: { low: "Thưa", normal: "Vừa", high: "Nhiều" },
  wind: { auto: "Đổi chiều", right: "Sang phải", left: "Sang trái", still: "Lặng gió" },
  strength: { soft: "Nhẹ", breeze: "Vừa", gust: "Mạnh" },
  header: { on: "Bật", off: "Tắt" },
};
export type SeasonSettings = { [K in keyof typeof choices]: keyof (typeof choices)[K] };
export const defaults: SeasonSettings = {
  enabled: "on",
  mode: "auto",
  density: "normal",
  wind: "auto",
  strength: "soft",
  header: "on",
};
export function seasonSettings(input: Record<string, unknown>): SeasonSettings {
  return Object.fromEntries(
    Object.entries(choices).map(([key, options]) => {
      const value = input[key];
      return [
        key,
        typeof value === "string" && Object.hasOwn(options, value) ? value : defaults[key as keyof SeasonSettings],
      ];
    }),
  ) as SeasonSettings;
}

export function seasonAt(mode: SeasonSettings["mode"], now = new Date()): Season {
  if (mode !== "auto") return mode;
  const month = new Date(now.getTime() + 7 * 3600000).getUTCMonth();
  return (["xuan", "ha", "thu", "dong"] as const)[Math.floor(month / 3)];
}

export const counts = { low: 8, normal: 10, high: 12 };
