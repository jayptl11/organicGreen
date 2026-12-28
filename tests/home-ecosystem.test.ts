import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import about from "@/content/nam-thanh-about.json";
import { HomeEcosystemSection } from "@/components/home-ecosystem";
import { resolveEcosystemModel } from "@/lib/home-ecosystem";

describe("resolveEcosystemModel", () => {
  it("maps default about-story members to their exact architectural slots", () => {
    const model = resolveEcosystemModel({
      members: about.members,
      opening: about.opening,
      formation: about.formation,
      chain: about.chain,
    });

    const byId = Object.fromEntries(model.units.map((u) => [u.id, u]));
    expect(byId.feed.shortLabel).toBe("Nam Thành Feed");
    expect(byId.feed.fullName).toBe("Công ty sản xuất thức ăn chăn nuôi Nam Thành");
    expect(byId.feed.description).toBe(about.opening);

    expect(byId.farm.shortLabel).toBe("Farm");
    expect(byId.farm.fullName).toBe("Công ty CP chăn nuôi Organic Green");

    expect(byId.food.shortLabel).toBe("Chế biến thực phẩm");
    expect(byId.food.fullName).toBe("Công ty chế biến thực phẩm Winfood");

    expect(byId.mart.shortLabel).toBe("Organic Green Mart");
    expect(byId.mart.fullName).toBe("Công ty kinh doanh thực phẩm Organic Green");

    expect(byId.bio.shortLabel).toBe("Green Life BIO");
    expect(byId.bio.fullName).toBe("Công ty men vi sinh Green Life BIO");

    expect(model.extraMembers).toEqual([]);
    expect(model.hub.shortLabel).toBe("Organic Green");
    expect(model.hub.lead).toBe(about.formation);
    expect(model.hub.description).toBe(about.chain);
  });

  it("keeps every company bound to the right building when admin reorders the list", () => {
    const reordered = [
      "Công ty men vi sinh Green Life BIO",
      "Công ty kinh doanh thực phẩm Organic Green",
      "Công ty chế biến thực phẩm Winfood",
      "Công ty CP chăn nuôi Organic Green",
      "Công ty sản xuất thức ăn chăn nuôi Nam Thành",
    ];
    const model = resolveEcosystemModel({ members: reordered, chain: about.chain });
    const byId = Object.fromEntries(model.units.map((u) => [u.id, u]));

    expect(byId.feed.fullName).toBe("Công ty sản xuất thức ăn chăn nuôi Nam Thành");
    expect(byId.farm.fullName).toBe("Công ty CP chăn nuôi Organic Green");
    expect(byId.food.fullName).toBe("Công ty chế biến thực phẩm Winfood");
    expect(byId.mart.fullName).toBe("Công ty kinh doanh thực phẩm Organic Green");
    expect(byId.bio.fullName).toBe("Công ty men vi sinh Green Life BIO");
    expect(model.extraMembers).toEqual([]);
  });

  it("matches alternate diagram naming without confusing food vs feed or farm vs feed", () => {
    const diagramNames = [
      "Organic Green Mart",
      "Organic Green Food",
      "GREEN LIFE BIO",
      "CÔNG TY CP CHĂN NUÔI FARM",
      "NAM THÀNH FEED",
    ];
    const model = resolveEcosystemModel({ members: diagramNames });
    const byId = Object.fromEntries(model.units.map((u) => [u.id, u]));

    expect(byId.feed.fullName).toBe("NAM THÀNH FEED");
    expect(byId.farm.fullName).toBe("CÔNG TY CP CHĂN NUÔI FARM");
    expect(byId.food.fullName).toBe("Organic Green Food");
    expect(byId.mart.fullName).toBe("Organic Green Mart");
    expect(byId.bio.fullName).toBe("GREEN LIFE BIO");
  });

  it("leaves missing slots empty instead of misassigning another company", () => {
    const partial = [
      "Công ty men vi sinh Green Life BIO",
      "Công ty sản xuất thức ăn chăn nuôi Nam Thành",
    ];
    const model = resolveEcosystemModel({ members: partial, opening: about.opening, chain: about.chain });
    const byId = Object.fromEntries(model.units.map((u) => [u.id, u]));

    expect(byId.feed.fullName).toBe("Công ty sản xuất thức ăn chăn nuôi Nam Thành");
    expect(byId.bio.fullName).toBe("Công ty men vi sinh Green Life BIO");
    expect(byId.farm.fullName).toBeNull();
    expect(byId.food.fullName).toBeNull();
    expect(byId.mart.fullName).toBeNull();
    expect(model.extraMembers).toEqual([]);
  });

  it("handles empty member lists gracefully without crashing or inventing names", () => {
    const model = resolveEcosystemModel({ members: ["", "   "] });
    expect(model.units.every((u) => u.fullName === null)).toBe(true);
    expect(model.extraMembers).toEqual([]);
    expect(model.hub.description).toBe("");
  });

  it("routes unrecognized or extra admin entries to extraMembers instead of wrong buildings", () => {
    const membersWithExtra = [
      ...about.members.slice(0, 3),
      "Công ty vận tải lạnh miền Bắc",
      "Trung tâm nghiên cứu giống mới",
    ];
    const model = resolveEcosystemModel({ members: membersWithExtra });
    const byId = Object.fromEntries(model.units.map((u) => [u.id, u]));

    expect(byId.feed.fullName).toBe("Công ty sản xuất thức ăn chăn nuôi Nam Thành");
    expect(byId.farm.fullName).toBe("Công ty CP chăn nuôi Organic Green");
    expect(byId.food.fullName).toBe("Công ty chế biến thực phẩm Winfood");
    expect(byId.mart.fullName).toBeNull();
    expect(byId.bio.fullName).toBeNull();
    expect(model.extraMembers).toEqual([
      "Công ty vận tải lạnh miền Bắc",
      "Trung tâm nghiên cứu giống mới",
    ]);
  });

  it("deduplicates repeated admin lines safely", () => {
    const duplicated = [
      "Công ty chế biến thực phẩm Winfood",
      "  công ty chế biến thực phẩm winfood ",
    ];
    const model = resolveEcosystemModel({ members: duplicated });
    const byId = Object.fromEntries(model.units.map((u) => [u.id, u]));

    expect(byId.food.fullName).toBe("Công ty chế biến thực phẩm Winfood");
    expect(model.extraMembers).toEqual([]);
  });
});

describe("HomeEcosystemSection markup", () => {
  it("renders lazy responsive WebP diorama with explicit dimensions, neutral processing label, and mobile/desktop controls", () => {
    const html = renderToStaticMarkup(
      createElement(HomeEcosystemSection, {
        members: about.members,
        opening: about.opening,
        formation: about.formation,
        chain: about.chain,
      }),
    );

    expect(html).toContain('id="home-ecosystem-title"');
    expect(html).toContain('src="/assets/home/sa-ban-don-vi-thanh-vien.webp"');
    expect(html).toContain('srcSet="/assets/home/sa-ban-don-vi-thanh-vien-dien-thoai.webp"');
    expect(html).toContain('loading="lazy"');
    expect(html).toContain('width="1344"');
    expect(html).toContain('height="756"');
    expect(html).toContain('width="768"');
    expect(html).toContain('height="432"');
    expect(html).toContain("Chế biến thực phẩm");
    expect(html).not.toContain("Organic Green Food");
    expect(html).toContain("Nam Thành Feed");
    expect(html).toContain("Green Life BIO");
    expect(html).toContain("Organic Green Mart");
    expect(html).toContain("Chuỗi Thực phẩm sạch Organic Green");
    expect(html).toContain('data-running="false"');
    expect(html).toContain('href="/gioi-thieu"');
  });

  it("renders unrecognized admin entries in the supplemental list without crashing on missing slots", () => {
    const html = renderToStaticMarkup(
      createElement(HomeEcosystemSection, {
        members: ["Công ty men vi sinh Green Life BIO", "Đơn vị mới từ quản trị"],
        chain: about.chain,
      }),
    );

    expect(html).toContain("Đơn vị khác trong danh sách:");
    expect(html).toContain("Đơn vị mới từ quản trị");
    expect(html).toContain("Chế biến thực phẩm");
  });
});
