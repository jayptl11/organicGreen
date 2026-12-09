export const articleCategories = {
  "kien-thuc": "Kiến thức chăn nuôi",
  "tin-tuc": "Tin tức",
  "thong-tin-thi-truong": "Thông tin thị trường",
  "tuyen-dung": "Tuyển dụng",
} as const;

export type ArticleCategory = keyof typeof articleCategories;

export function articleCategoryUrl(category: ArticleCategory, page = 1) {
  return `/kien-thuc?muc=${category}${page > 1 ? `&trang=${page}` : ""}`;
}
