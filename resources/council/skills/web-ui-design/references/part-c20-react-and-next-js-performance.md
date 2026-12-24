## C20. React and Next.js performance

Measure the slow interaction or page first, then work in this order and stop when the target is met.

1. **Request waterfalls.** Start independent work together with `Promise.all`. Move `await` into the branch that needs it. Use `Suspense` so ready content appears early.
2. **Bundle.** Import from the module instead of a large barrel file. Load heavy, rarely used parts with `dynamic` or `lazy`. Load analytics after the page is usable.
3. **Server.** Check authentication and ownership inside every server action, as in an API route. Send client components only the fields they show. Never keep per-user data in module variables. Deduplicate reads per request.
4. **Renders.** Derive values during render instead of in an effect. Put interaction logic in the event handler. Never define a component inside another. Use functional `setState` when the next value depends on the last. Use a transition or deferred value for heavy, non-urgent updates.
5. **Long lists.** Use `content-visibility` or virtualization, with stable keys.
6. **Small loops** last: `Map` or `Set` for repeated lookups.

Do not add `memo`, `useMemo` or `useCallback` everywhere. Read the versions in `package.json`: React Compiler and Next.js caching rules differ by version, so confirm in current documentation. Check that no user's data can enter a shared cache. Report the same measurement before and after.

Adapted from Vercel's `react-best-practices` (vercel-labs/agent-skills, MIT).
