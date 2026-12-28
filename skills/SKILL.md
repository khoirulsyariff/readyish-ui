---
name: readyish
description: Build React and Tailwind screens with Readyish components, page sections and full pages. Use it when the task is to make, change or restyle an interface in a project that uses Readyish, or when the user names Readyish or @readyish.
license: MIT
---

# Readyish

Readyish is a free library of React components, page sections and full pages. It uses React 19, Tailwind CSS v4 and Motion. You install the source with the shadcn command, so the files belong to the project.

Work in this order. Do not skip a step because the request looks small.

## 1. Plan

Write a short plan before any code:

- The parts of the screen, from top to bottom.
- For each part: what the person does there and which data it shows.
- The states it needs: empty, loading, error, and very long content.

If the user gave a screenshot, mockup or sketch, read `topics/picture.md` now.

## 2. Find

Look for each part in the library before you write markup. Use the first of these that is available:

1. The Readyish MCP server: `search`, or `match_parts` for a whole list of parts.
2. The command: `npx shadcn@latest search @readyish -q "date picker"`
3. The list at https://readyish.dev/llms.txt

Search for the thing, not the feeling: "date picker", not "beautiful booking form". If nothing fits, say so and build that part from smaller Readyish components and the tokens in `topics/look.md`. Never force the nearest match.

## 3. Install

If `components.json` is missing, run `npx shadcn@latest init`. If it has no `@readyish` registry, run:

```bash
npx shadcn@latest registry add "@readyish=https://readyish.dev/r/{name}.json"
```

Then install by name. The first time, add `setup` as well. It holds the colors and shadows that every component needs:

```bash
npx shadcn@latest add @readyish/setup @readyish/pricing-table
```

Import the stylesheet right after Tailwind in the global CSS:

```css
@import "tailwindcss";
@import "./readyish.css";
```

If `:root` or `.dark` in that file also set `--border` or `--muted`, remove those two. They would replace the Readyish values.

Never retype a component by hand from its web page. Install it.

## 4. Read

Read the real props before you use a component: `get_item` in the MCP server, or `https://readyish.dev/components/<slug>/markdown`. Prop names are in the table and in the file itself. Do not guess them.

## 5. Wire

- Replace all sample content with the project's own data. Nothing from the examples may stay.
- Connect every callback to a real action. A button that does nothing is a bug.
- Pass content through props. Leave the installed file as it is, unless the user asks for a change in the component itself.
- Show the empty, loading and error states from your plan.

For a whole screen read `topics/screens.md`. For movement read `topics/motion.md`.

## 6. Check

Start the app and run the checker on the page you made. It lies next to this file:

```bash
node <this skill>/scripts/check-page.mjs http://localhost:3000/your-page
```

Look at the pictures it saves, fix what it reports, and go through `topics/check.md`. Then tell the user in a few lines what you built, which components you installed, and what you could not check.
