const sanitize = require("sanitize-html");

const archivedImage = /^\/assets\/nam-thanh\/[a-z0-9._-]+\.(?:png|jpe?g|webp|gif)$/i;
const articleImageFile = /^[a-f0-9-]{36}\.(?:jpg|png|webp)$/;

function validArticleImage(value, id) {
  if (typeof value !== "string") return false;
  const ownFolder = `/kien-thuc/anh/${id}/`;
  return archivedImage.test(value) || (value.startsWith(ownFolder) && articleImageFile.test(value.slice(ownFolder.length)));
}

function sanitizeArticleHtml(html, id) {
  return sanitize(html, {
    allowedTags: ["p", "span", "div", "strong", "em", "b", "i", "s", "ul", "ol", "li", "h2", "h3", "h4", "br", "hr", "figure", "figcaption", "img", "a", "blockquote", "table", "thead", "tbody", "tfoot", "tr", "td", "th"],
    allowedAttributes: {
      a: ["href", "title", "rel"],
      img: ["src", "alt", "title", "width", "height", "loading"],
      td: ["colspan", "rowspan"], th: ["colspan", "rowspan"], ol: ["start"],
    },
    allowedSchemes: ["https", "http", "mailto", "tel"],
    allowProtocolRelative: false,
    transformTags: {
      a: (tagName, attributes) => ({ tagName, attribs: { ...attributes, rel: "noopener noreferrer" } }),
      img: (tagName, attributes) => ({ tagName, attribs: { ...attributes, loading: "lazy" } }),
    },
    exclusiveFilter: frame => frame.tag === "img" && !validArticleImage(frame.attribs.src, id),
  }).trim();
}

function hasArticleContent(html) {
  return /<img\s+[^>]*src=/.test(html) || Boolean(sanitize(html, { allowedTags: [], allowedAttributes: {} })
    .replace(/&(?:nbsp|#160|#xA0);/gi, " ").trim());
}

module.exports = { validArticleImage, sanitizeArticleHtml, hasArticleContent };
