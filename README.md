# pi-link-format

A Pi extension that displays links as `Label destination` in assistant replies, with one space between them. In TUI mode the rewrite happens when Pi renders the reply, so the stored message and the model keep the original Markdown. In print, JSON, and RPC modes it rewrites the completed message. This applies to web links and local file references. In TUI mode, destinations use the active theme's Markdown code color; link labels use its Markdown heading color. Markdown link and image destinations beginning with `./`, `../`, or a single `/` become absolute `file:` URLs using Pi's current working directory. Existing line breaks are preserved; no new line break is added to links. Optional Markdown titles are removed.

If an inline code span contains only an existing path beginning with a single `/`, the extension replaces the span with a `file:` URL and encodes spaces in the path. In TUI mode, the URL uses the Markdown code color. For example:

```text
Input:  `/Users/example/My Notes/report.md`
Output: file:///Users/example/My%20Notes/report.md
```

Inline code that is not an existing path, such as the slash command `/help`, stays unchanged. Bare paths in prose, relative paths in inline code, and fenced code blocks remain unchanged. Images keep their Markdown and show their destination below it. Other destinations remain unchanged.

## Install

```bash
pi install git:github.com/vvatikiotis/pi-link-format
```

To try it for one Pi invocation:

```bash
pi -e git:github.com/vvatikiotis/pi-link-format
```
