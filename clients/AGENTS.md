# Frontend Engineering Rules (Always Enforced in `clients/`)

All React, TypeScript, and Tailwind CSS code inside `clients/` MUST follow the permanent workspace skill [react-tailwind-clean-code](../.agents/skills/react-tailwind-clean-code/SKILL.md).

## Non-Negotiable Rules
1. **Clean Separation:** Keep UI primitives (`components/ui/`) pure and prop-driven; move API calls and complex stateful logic into typed services (`@yallabroker/api-client` / feature `api/`) and custom hooks (`hooks/`). Keep components focused (aim < 150 lines) by extracting sub-components and hooks.
2. **React Discipline:** Functional components only (except `ErrorBoundary`). Never define components inside components. Derive computed state during render instead of syncing duplicate `useState` in `useEffect`. Always return cleanup functions in `useEffect`, never disable `exhaustive-deps`, and never use array `index` as `key` on mutable/filterable lists.
3. **Tailwind CSS Integrity:** NEVER construct Tailwind classes dynamically (e.g., ``bg-${color}-500``); use static lookup maps. Always use a `cn()` (`clsx` + `tailwind-merge`) helper for conditional/overridden classes. Write mobile-first responsive utilities and RTL-ready logical properties (`ps-`, `pe-`, `ms-`, `me-`, `text-start`, `text-end`).
4. **4-State UI & Error Boundaries:** Every async view MUST handle **Loading**, **Error** (with retry), **Empty** (with CTA), and **Success**. Wrap root and major routes in Error Boundaries. Disable submit buttons while mutations are pending (`isPending`).
5. **Performance, Accessibility & Security:** Lazy-load routes with `React.lazy()` + `<Suspense>`. Use named tree-shakable imports, semantic HTML (`<button>`, `<a>`, `<label htmlFor>`), visible focus rings (`focus-visible:ring-2`), `aria-label` on icon-only buttons, zero unsanitized `dangerouslySetInnerHTML`, and zero secrets in `VITE_*` / `EXPO_PUBLIC_*`.
6. **Pre-Delivery Verification:** Always verify `typecheck`, `lint`, tests, and production `build` pass with zero errors or warnings before delivering any frontend change.
