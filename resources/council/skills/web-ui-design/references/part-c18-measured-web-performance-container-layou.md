## C18. Measured web performance, container layout and accessibility checks

last_verified: 2026-12-24

**Core Web Vitals.** Judge field data at the 75th percentile, mobile and desktop separately. Good means LCP at most 2.5 s, INP at most 200 ms and CLS at most 0.1. Lab tools help find causes; they cannot measure real INP without interaction.

| Metric | Look first at |
|:---|:---|
| LCP | Server time, late discovery of the main image, render-blocking CSS and fonts, image size. Never lazy-load the LCP image |
| INP | Long tasks, heavy handlers, large renders. Give feedback first, split the work, move computation off the main thread |
| CLS | Missing image dimensions, late banners, font swap, content inserted above |

Record device, network, page, build and sample count. Run several times, change one cause, and compare medians. Collect real visits with the `web-vitals` library and keep attribution.

**Container queries.** Use them when a component appears in slots of different width; keep viewport queries for the page shell. Put `container-type: inline-size` on a wrapper, since an element cannot query itself. Derive the breakpoint from where the content breaks. Test the component at that width, one pixel either side, inside its real slots, with long text and 200% zoom. Selection, draft and focus must survive.

**Keyboard and screen reader, per component.**
- Every action works with Tab, Shift+Tab, Enter, Space, arrows and Escape as its pattern expects. Focus order follows reading order and is never trapped by accident.
- Focus is visible and not covered by sticky bars.
- Dialog: focus enters, stays, and returns to the opener. Menu, tabs and combobox follow the ARIA Authoring Practices.
- Name, role, value and state are exposed. Prefer native elements. Icon buttons have names.
- Errors are linked to fields and announced once. Status changes use a polite live region.
- Test one full task with a real screen reader. An automated scan finds only part of the problems.

**Reduced motion.** With `prefers-reduced-motion: reduce`, replace travel, zoom, parallax and autoplay with an immediate change or short fade. The state must be complete without `transitionend`. Listen for a change of preference during use. Give looping motion a pause control.

Reference: [Web Vitals](https://web.dev/articles/vitals) · [WAI-ARIA APG](https://www.w3.org/WAI/ARIA/apg/)
