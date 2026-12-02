import sanitizeHtml from "sanitize-html";

export function sanitizeArticle(content: string): string {
  return sanitizeHtml(content, {
    allowedTags: [...sanitizeHtml.defaults.allowedTags, "img"],
    allowedAttributes: {
      a: ["href", "title"],
      img: ["src", "alt", "title", "width", "height", "loading"],
      td: ["colspan", "rowspan"],
      th: ["colspan", "rowspan", "scope"],
    },
    allowedSchemes: ["http", "https", "mailto", "tel"],
    allowedSchemesByTag: { img: ["http", "https", "data"] },
    transformTags: {
      img: (tagName, { src, ...attributes }) => ({
        tagName,
        attribs:
          src && (!/^data:/i.test(src) || /^data:image\/(?:png|jpeg|gif|webp|avif);base64,/i.test(src))
            ? { ...attributes, src }
            : attributes,
      }),
    },
  });
}
