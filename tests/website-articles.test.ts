import { describe, expect, it } from "vitest";
import archive from "@/content/nam-thanh-articles.json";
import { articleImagePath, websiteArticleTitleSlug } from "@/lib/website-article";
import { hasArticleContent, sanitizeArticleHtml, validArticleImage } from "@/lib/website-article-html.cjs";

const id = "4dcde796-9a73-4eee-ad65-47a8f706e839";
const file = "5794266c-7c7e-4f24-a2bb-2eeefd65c357.webp";

describe("website articles", () => {
  it("preserves the 112 categorized articles and removes standalone news from the archive", () => {
    expect(archive).toHaveLength(112);
    expect(new Set(archive.map(item => item.slug)).size).toBe(112);
    expect(archive.filter(item => item.categories.includes("thong-tin-thi-truong"))).toHaveLength(95);
    expect(archive.filter(item => item.categories.includes("kien-thuc"))).toHaveLength(16);
    expect(archive.filter(item => item.categories.includes("tuyen-dung"))).toHaveLength(1);
    expect(archive.some(item => item.categories.length === 1 && item.categories[0] === "tin-tuc")).toBe(false);
  });

  it("keeps supported tables and local photos within their own article", () => {
    const image = articleImagePath(id, file);
    const html = sanitizeArticleHtml(`<h2>Bảng giá</h2><table><tbody><tr><td colspan="2">Giá</td></tr></tbody></table><figure><img src="${image}" alt="Ảnh giá"><figcaption>Chú thích</figcaption></figure>`, id);
    expect(html).toContain("<td colspan=\"2\">Giá</td>");
    expect(html).toContain("<figcaption>Chú thích</figcaption>");
    expect(html).toContain(`src="${image}"`);
    expect(validArticleImage(image, id)).toBe(true);
    expect(validArticleImage(image, "another-article")).toBe(false);
  });

  it("removes unsupported markup and treats formatting alone as empty", () => {
    const html = sanitizeArticleHtml(`<p class="example" onclick="ignored">Bài sạch</p><iframe src="https://example.com"></iframe><img src="https://example.com/private.png"><a href="javascript:ignored">Nhãn</a>`, id);
    expect(html).toContain("Bài sạch");
    expect(html).not.toMatch(/onclick|iframe|private\.png|javascript:/);
    expect(hasArticleContent("<p>&nbsp;</p><p><br /></p>")).toBe(false);
    expect(hasArticleContent(`<img src="${articleImagePath(id, file)}" />`)).toBe(true);
  });

  it("makes stable Vietnamese-friendly slugs and reserves the media path", () => {
    expect(websiteArticleTitleSlug("  Đàn gà, ngày đầu  ")).toBe("dan-ga-ngay-dau");
    expect(websiteArticleTitleSlug("Ảnh")).toBe("bai-viet-anh");
  });
});
