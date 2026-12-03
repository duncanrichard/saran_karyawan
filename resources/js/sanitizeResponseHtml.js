import sanitizeHtml from "sanitize-html";

const allowedTags = [
    "p", "br", "strong", "b", "em", "i", "u", "s", "ul", "ol", "li",
    "a", "blockquote", "h2", "h3", "h4", "table", "thead", "tbody", "tr", "th", "td",
];

export function sanitizeResponseHtml(value) {
    return sanitizeHtml(value ?? "", {
        allowedTags,
        allowedAttributes: {
            a: ["href", "target", "rel"],
            td: ["colspan", "rowspan"],
            th: ["colspan", "rowspan"],
        },
        allowedSchemes: ["http", "https", "mailto"],
    });
}

export function responseHasText(value) {
    return sanitizeResponseHtml(value).replace(/<[^>]*>/g, "").trim().length > 0;
}
