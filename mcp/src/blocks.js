function inlineToMarkdown(children = []) {
  return children
    .map((child) => {
      if (child.type === "link") {
        return `[${inlineToMarkdown(child.children)}](${child.url})`;
      }
      let text = child.text || "";
      if (!text) return "";
      if (child.code) text = `\`${text}\``;
      if (child.bold) text = `**${text}**`;
      if (child.italic) text = `*${text}*`;
      if (child.strikethrough) text = `~~${text}~~`;
      return text;
    })
    .join("");
}

function tableToMarkdown(block) {
  const rows = (block.children || []).map((row) =>
    (row.children || []).map((cell) =>
      inlineToMarkdown(cell.children).replace(/\|/g, "\\|"),
    ),
  );
  if (rows.length === 0) return "";
  const width = Math.max(...rows.map((row) => row.length));
  const pad = (row) => [...row, ...Array(width - row.length).fill("")];
  const [head, ...body] = rows.map(pad);
  return [
    `| ${head.join(" | ")} |`,
    `| ${head.map(() => "---").join(" | ")} |`,
    ...body.map((row) => `| ${row.join(" | ")} |`),
  ].join("\n");
}

export function blocksToMarkdown(blocks) {
  if (!Array.isArray(blocks)) return "";

  return blocks
    .map((block) => {
      switch (block.type) {
        case "heading":
          return `${"#".repeat(block.level || 2)} ${inlineToMarkdown(block.children)}`;
        case "paragraph":
          return inlineToMarkdown(block.children);
        case "quote":
          return `> ${inlineToMarkdown(block.children)}`;
        case "list":
          return (block.children || [])
            .map(
              (item, i) =>
                `${block.format === "ordered" ? `${i + 1}.` : "-"} ${inlineToMarkdown(item.children)}`,
            )
            .join("\n");
        case "code": {
          const raw = (block.children || [])
            .map((child) => child.text || "")
            .join("")
            .trim();
          if (raw.startsWith("video:"))
            return `[[video:${raw.slice(6).trim()}]]`;
          if (/[<>]/.test(raw)) return `\`\`\`html\n${raw}\n\`\`\``;
          return `[[embed:${raw}]]`;
        }
        case "horizontal-line":
          return "---";
        case "image":
          return `![${block.image?.alternativeText || ""}](${block.image?.url || ""})`;
        case "table":
          return tableToMarkdown(block);
        default:
          return "";
      }
    })
    .filter(Boolean)
    .join("\n\n");
}

const INLINE =
  /(\*\*[^*]+\*\*|~~[^~]+~~|`[^`]+`|\[[^\]]+\]\([^)\s]+\)|\*[^*\s][^*]*\*)/g;

function isSafeUrl(url) {
  return /^(https?:\/\/|\/|mailto:)/i.test(url);
}

function parseInline(text, marks = {}) {
  const nodes = [];
  let last = 0;

  for (const match of text.matchAll(INLINE)) {
    if (match.index > last) {
      nodes.push({
        type: "text",
        text: text.slice(last, match.index),
        ...marks,
      });
    }
    const token = match[0];

    if (token.startsWith("**")) {
      nodes.push(...parseInline(token.slice(2, -2), { ...marks, bold: true }));
    } else if (token.startsWith("~~")) {
      nodes.push(
        ...parseInline(token.slice(2, -2), { ...marks, strikethrough: true }),
      );
    } else if (token.startsWith("`")) {
      nodes.push({
        type: "text",
        text: token.slice(1, -1),
        ...marks,
        code: true,
      });
    } else if (token.startsWith("[")) {
      const [, label, url] = token.match(/^\[([^\]]+)\]\(([^)\s]+)\)$/);
      if (isSafeUrl(url)) {
        nodes.push({ type: "link", url, children: parseInline(label, marks) });
      } else {
        nodes.push({ type: "text", text: label, ...marks });
      }
    } else {
      nodes.push(
        ...parseInline(token.slice(1, -1), { ...marks, italic: true }),
      );
    }

    last = match.index + token.length;
  }

  if (last < text.length) {
    nodes.push({ type: "text", text: text.slice(last), ...marks });
  }
  return nodes.length ? nodes : [{ type: "text", text: "" }];
}

const HR = /^(-{3,}|\*{3,}|_{3,})$/;
const LIST_ITEM = /^([-*+]|\d+[.)])\s+(.*)$/;
const EMBED = /^\[\[(embed|video):\s*([^\]]+?)\s*\]\]$/;
const TABLE_SEPARATOR = /^\s*\|?\s*:?-{3,}/;

function isBlockStart(line, next = "") {
  const t = line.trim();
  return (
    /^#{1,6}\s/.test(t) ||
    t.startsWith(">") ||
    LIST_ITEM.test(t) ||
    t.startsWith("```") ||
    HR.test(t) ||
    EMBED.test(t) ||
    (t.startsWith("|") && TABLE_SEPARATOR.test(next))
  );
}

function splitRow(row) {
  return row
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split(/(?<!\\)\|/)
    .map((cell) => cell.replace(/\\\|/g, "|").trim());
}

function codeBlock(text) {
  return {
    type: "code",
    children: [{ type: "text", text }],
    language: "plaintext",
  };
}

export function markdownToBlocks(markdown, { extended = true } = {}) {
  const lines = String(markdown || "")
    .replace(/\r\n?/g, "\n")
    .split("\n");
  const blocks = [];
  const inline = (value) => parseInline(value.trim());
  let i = 0;

  while (i < lines.length) {
    const trimmed = lines[i].trim();

    if (!trimmed) {
      i++;
      continue;
    }

    const embed = trimmed.match(EMBED);
    if (embed) {
      if (!extended) {
        throw new Error(
          "В этом поле вставки скриптов и видео не поддерживаются",
        );
      }
      blocks.push(
        codeBlock(embed[1] === "video" ? `video:${embed[2]}` : embed[2]),
      );
      i++;
      continue;
    }

    if (trimmed.startsWith("```")) {
      i++;
      while (i < lines.length && !lines[i].trim().startsWith("```")) {
        if (lines[i].trim()) {
          blocks.push({
            type: "paragraph",
            children: [{ type: "text", text: lines[i], code: true }],
          });
        }
        i++;
      }
      i++;
      continue;
    }

    if (HR.test(trimmed)) {
      if (extended) {
        blocks.push({
          type: "horizontal-line",
          children: [{ type: "text", text: "" }],
        });
      }
      i++;
      continue;
    }

    const heading = trimmed.match(/^(#{1,6})\s+(.+)$/);
    if (heading) {
      blocks.push({
        type: "heading",
        level: Math.max(2, heading[1].length),
        children: inline(heading[2]),
      });
      i++;
      continue;
    }

    if (trimmed.startsWith("|") && TABLE_SEPARATOR.test(lines[i + 1] || "")) {
      if (!extended) throw new Error("В этом поле таблицы не поддерживаются");
      const rows = [splitRow(trimmed)];
      i += 2;
      while (i < lines.length && lines[i].trim().startsWith("|")) {
        rows.push(splitRow(lines[i].trim()));
        i++;
      }
      blocks.push({
        type: "table",
        children: rows.map((cells, r) => ({
          type: "table-row",
          children: cells.map((cell) => ({
            type: r === 0 ? "table-header-cell" : "table-cell",
            children: inline(cell),
          })),
        })),
      });
      continue;
    }

    if (trimmed.startsWith(">")) {
      const parts = [];
      while (i < lines.length && lines[i].trim().startsWith(">")) {
        parts.push(lines[i].trim().replace(/^>\s?/, ""));
        i++;
      }
      blocks.push({ type: "quote", children: inline(parts.join(" ")) });
      continue;
    }

    const listMatch = trimmed.match(LIST_ITEM);
    if (listMatch) {
      const ordered = /\d/.test(listMatch[1]);
      const items = [];
      while (i < lines.length) {
        const item = lines[i].trim().match(LIST_ITEM);
        if (!item || /\d/.test(item[1]) !== ordered) break;
        items.push({ type: "list-item", children: inline(item[2]) });
        i++;
      }
      blocks.push({
        type: "list",
        format: ordered ? "ordered" : "unordered",
        children: items,
      });
      continue;
    }

    const paragraph = [trimmed];
    i++;
    while (
      i < lines.length &&
      lines[i].trim() &&
      !isBlockStart(lines[i], lines[i + 1])
    ) {
      paragraph.push(lines[i].trim());
      i++;
    }
    blocks.push({ type: "paragraph", children: inline(paragraph.join(" ")) });
  }

  return blocks;
}
