import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

/**
 * Rewrite Markdown links, images, and absolute paths in inline code.
 *
 * Links:
 *   [Label](Destination) -> Label Destination
 *
 * Images:
 *   ![Alt](Destination) -> ![Alt](Destination)\n\nDestination
 */
function rewriteLinks(text: string, cwd: string, colorDestination: (destination: string) => string, colorLabel: (label: string) => string): string {
  let fence: string | undefined;
  return text.split(/(?<=\n)/).map((line) => {
    const marker = line.match(/^[ \t]*(`{3,}|~{3,})([^\r\n]*)/);
    if (fence) {
      if (marker && marker[1][0] === fence[0] && marker[1].length >= fence.length && marker[2].trim() === "") {
        fence = undefined;
      }
      return line;
    }
    if (marker && !(marker[1][0] === "`" && marker[2].includes("`"))) {
      fence = marker[1];
      return line;
    }
    return rewriteLine(line, cwd, colorDestination, colorLabel);
  }).join("");
}

const referencePattern = /(!?)\[([^\]\n]+)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g;
// Match whole inline code spans so backticks inside a longer span are not treated as delimiters.
const linePattern = new RegExp(/(?<!`)(`+)(?!`)(.*?)(?<!`)\1(?!`)/.source + "|" + referencePattern.source, "g");

function rewriteLine(text: string, cwd: string, colorDestination: (destination: string) => string, colorLabel: (label: string) => string): string {
  function rewriteReference(_match: string, image: string, label: string, destination: string): string {
    if (
      destination.startsWith("./") ||
      destination.startsWith("../") ||
      (destination.startsWith("/") && !destination.startsWith("//"))
    ) {
      destination = pathToFileURL(resolve(cwd, destination)).href;
    }

    if (image === "!") {
      // Preserve the image and append its destination.
      return `![${label}](${destination})\n\n${colorDestination(destination)}`;
    }

    // Show both the label and destination without Markdown link rendering.
    return `${colorLabel(label)} ${colorDestination(destination)}`;
  }

  return text.replace(linePattern, (match, delimiter: string | undefined, code: string, image: string, label: string, destination: string) => {
    if (!delimiter) return rewriteReference(match, image, label, destination);
    // Slash commands such as `/help` look like paths, so require an existing target.
    if (code.startsWith("/") && !code.startsWith("//") && existsSync(code)) {
      return colorDestination(pathToFileURL(code).href);
    }
    return delimiter + code.replace(referencePattern, rewriteReference) + delimiter;
  });
}

type Context = { cwd: string; mode: string; ui: { theme: { fg(token: string, text: string): string } } };

function rewriteWithContext(text: string, ctx: Context): string {
  const tui = ctx.mode === "tui";
  return rewriteLinks(
    text,
    ctx.cwd,
    (destination) => tui ? ctx.ui.theme.fg("mdCode", destination) : destination,
    (label) => tui ? ctx.ui.theme.fg("mdHeading", label) : label,
  );
}

export default function (pi: ExtensionAPI) {
  let session: Context | undefined;

  // In TUI mode, rewrite and color at render time so the stored message, and the model, keep the original Markdown.
  pi.on("session_start", async (_event, ctx) => {
    session = ctx;
  });
  pi.registerMarkdownTransformer(
    (markdown) => session?.mode === "tui" ? rewriteWithContext(markdown, session) : markdown,
    { messageTypes: ["assistant"] },
  );

  // Other modes have no render hook, so rewrite the finished message itself.
  pi.on("message_end", async (event, ctx) => {
    if (ctx.mode === "tui" || event.message.role !== "assistant") return;

    let changed = false;

    const content = event.message.content.map((block) => {
      if (block.type !== "text") return block;

      const rewritten = rewriteWithContext(block.text, ctx);

      if (rewritten === block.text) return block;

      changed = true;
      return { ...block, text: rewritten };
    });

    if (!changed) return;

    return {
      message: {
        ...event.message,
        content,
      },
    };
  });
}
