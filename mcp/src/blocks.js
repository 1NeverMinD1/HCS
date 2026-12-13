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
        case "code":
          if (block.language === "plaintext") {
            return `[[embed:${inlineToMarkdown(block.children).trim()}]]`;
          }
          return `\`\`\`\n${inlineToMarkdown(block.children)}\n\`\`\``;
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
