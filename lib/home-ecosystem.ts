export type EcosystemUnitId = "feed" | "farm" | "food" | "mart" | "bio";
export type EcosystemNodeId = "hub" | EcosystemUnitId;

export const ECOSYSTEM_SLOTS = [
  { id: "feed", shortLabel: "Nam Thành Feed" },
  { id: "farm", shortLabel: "Farm" },
  { id: "food", shortLabel: "Chế biến thực phẩm" },
  { id: "mart", shortLabel: "Organic Green Mart" },
  { id: "bio", shortLabel: "Green Life BIO" },
] as const;

const ECOSYSTEM_HUB = {
  id: "hub",
  shortLabel: "Organic Green",
  title: "Chuỗi Thực phẩm sạch Organic Green",
} as const;

function normalizeVietnamese(input: string): string {
  return input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[đĐ]/g, "d")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/**
 * Computes a specificity score for how confidently a member-company line
 * corresponds to one of the 5 fixed buildings on the diorama.
 * Returns 0 when no clear semantic match exists so buildings are never mislabeled.
 */
export function scoreMemberForSlot(rawName: string, slotId: EcosystemUnitId): number {
  const norm = normalizeVietnamese(rawName);
  if (!norm) return 0;

  const hasFeed = /\b(nam thanh|nt vina|feed|thuc an)\b/.test(norm);
  const hasChanNuoi = /\bchan nuoi\b/.test(norm);
  const hasFarm = /\b(farm|trang trai)\b/.test(norm);
  const hasCheBien = /\b(che bien|winfood|organic green food)\b/.test(norm);
  const hasFoodWord = /\bfood\b/.test(norm);
  const hasKinhDoanh = /\b(kinh doanh thuc pham|phan phoi|ban le|cua hang|sieu thi|mart)\b/.test(norm);
  const hasBio = /\b(vi sinh|sinh hoc|green life|bio)\b/.test(norm) || /\bmen\b/.test(norm);

  switch (slotId) {
    case "feed": {
      let score = 0;
      if (/\bthuc an\b/.test(norm)) score += 60;
      if (/\bnam thanh\b/.test(norm)) score += 50;
      if (/\b(feed|nt vina)\b/.test(norm)) score += 50;
      return score;
    }
    case "farm": {
      if (hasFeed) return 0;
      let score = 0;
      if (hasFarm) score += 60;
      if (hasChanNuoi) score += 55;
      return score;
    }
    case "food": {
      if (hasFeed) return 0;
      let score = 0;
      if (/\bche bien\b/.test(norm)) score += 65;
      if (/\bwinfood\b/.test(norm)) score += 60;
      if (/\borganic green food\b/.test(norm)) score += 60;
      else if (hasFoodWord && !hasKinhDoanh) score += 45;
      return score;
    }
    case "mart": {
      if (hasCheBien) return 0;
      let score = 0;
      if (/\bmart\b/.test(norm)) score += 65;
      if (/\bkinh doanh thuc pham\b/.test(norm)) score += 60;
      if (/\b(phan phoi|ban le|cua hang|sieu thi)\b/.test(norm)) score += 50;
      return score;
    }
    case "bio": {
      let score = 0;
      if (/\bgreen life\b/.test(norm)) score += 60;
      if (/\bvi sinh\b/.test(norm)) score += 60;
      if (/\b(bio|sinh hoc)\b/.test(norm)) score += 50;
      if (/\bmen\b/.test(norm)) score += 35;
      return score;
    }
  }
}

export type ResolveEcosystemInput = {
  members: readonly string[];
  opening?: string;
  formation?: string;
  chain?: string;
};

/**
 * Matches admin-editable member names to their exact semantic buildings on the diorama.
 * Order-independent and missing-safe: never falls back to positional indexing.
 */
export function resolveEcosystemModel({
  members,
  opening = "",
  formation = "",
  chain = "",
}: ResolveEcosystemInput) {
  const cleanedMembers: string[] = [];
  const seen = new Set<string>();
  for (const raw of members) {
    const trimmed = raw.trim();
    if (!trimmed) continue;
    const key = normalizeVietnamese(trimmed);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    cleanedMembers.push(trimmed);
  }

  type Candidate = { memberIndex: number; slotId: EcosystemUnitId; score: number };
  const candidates: Candidate[] = [];
  cleanedMembers.forEach((name, memberIndex) => {
    for (const slot of ECOSYSTEM_SLOTS) {
      const score = scoreMemberForSlot(name, slot.id);
      if (score > 0) {
        candidates.push({ memberIndex, slotId: slot.id, score });
      }
    }
  });

  // Highest-confidence matches claim slots first, preserving stable order on ties.
  candidates.sort((a, b) => b.score - a.score || a.memberIndex - b.memberIndex);

  const matchedSlot = new Map<EcosystemUnitId, string>();
  const usedMembers = new Set<number>();

  for (const candidate of candidates) {
    if (matchedSlot.has(candidate.slotId) || usedMembers.has(candidate.memberIndex)) {
      continue;
    }
    matchedSlot.set(candidate.slotId, cleanedMembers[candidate.memberIndex]);
    usedMembers.add(candidate.memberIndex);
  }

  const extraMembers = cleanedMembers.filter((_, idx) => !usedMembers.has(idx));

  const cleanOpening = opening.trim();
  const cleanFormation = formation.trim();
  const cleanChain = chain.trim();

  const units = ECOSYSTEM_SLOTS.map((slot) => {
    const fullName = matchedSlot.get(slot.id) ?? null;
    const description =
      slot.id === "feed" && fullName && cleanOpening ? cleanOpening : cleanChain || cleanFormation;
    return {
      ...slot,
      fullName,
      description,
    };
  });

  return {
    hub: {
      ...ECOSYSTEM_HUB,
      fullName: ECOSYSTEM_HUB.title,
      lead: cleanFormation,
      description: cleanChain || cleanFormation,
    },
    units,
    extraMembers,
  };
}
