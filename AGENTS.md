# Repository Guidelines

## Project Structure

BasquetPass Stream Manager is a local dashboard for monitoring streams and tracking basketball games. `src/app/` contains the Next.js App Router entry points and global styles. In `src/components/`, put grid and card code in `dashboard/`, dialogs and forms in `modals/`, shared app components in `common/`, and reusable primitives in `ui/`. Zustand stores live in `src/store/`, domain types in `src/types/`, and helpers in `src/utils/` or `src/lib/`. Static assets and README screenshots live in `public/`. Tauri's Rust entry points, configuration, capabilities, and icons live in `src-tauri/`.

## Build and Development

Use the pnpm version pinned in `package.json`. Run these commands from the repository root.

- `pnpm install` installs dependencies from the lockfile.
- `pnpm dev` runs Next.js at `http://localhost:3000`.
- `pnpm lint` runs ESLint with the Next.js and TypeScript rules.
- `pnpm build` exports the frontend to `out/`, which Tauri bundles.
- `pnpm exec tauri dev` launches the desktop app against the development server.
- `pnpm exec tauri build` builds the desktop app and installers. See the README for Windows prerequisites.

## Coding Style

Match existing TypeScript and React code with two-space indentation, double quotes, and semicolons. Use PascalCase for components and types (`StreamCard.tsx`, `Stream`) and camelCase for hooks and helpers (`useCurrentTime`, `calculateStreamStatus`). Use `@/` for imports rooted in `src/`. Format with Prettier and its configured Tailwind CSS plugin. Keep user-facing copy in Spanish and preserve compatibility with Next.js static export.

## Testing

The repository has no automated test suite, test naming convention, or coverage requirement. Use lint and build checks, then manually verify the affected workflow with sample data. For changes to playback, clipboard actions, or window behavior, verify in Tauri. For changes to persisted data, reopen the app and confirm existing records still load.

## Commits and Pull Requests

Follow the history's `feat:` and `fix:` prefixes with an English action verb, for example `feat: add manual stream ordering`. In pull requests, describe the change, record the checks you ran, link related issues where applicable, and include screenshots for visible changes. Use sample URLs and data in screenshots and examples.
