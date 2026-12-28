# Scrollbar

One global style for every scrolling area: panels, the side columns, sheets, popovers, long lists.

- **Thin:** 8 px wide, with a 2 px transparent border inside, so the visible thumb is 4 px with round ends. No track, no arrow buttons.
- **Quiet:** the thumb is white at 16 % opacity. When the pointer is over the area it turns soft gold (`#c9a24a` at 45 %, 55 % with the pointer on the thumb), so it is easy to find when you need it and invisible when you don't.
- Chrome, Safari and Edge get the `::-webkit-scrollbar` rules. Firefox gets `scrollbar-width: thin` with the same colours, but only inside `@supports not selector(::-webkit-scrollbar)`: Chrome ignores the `::-webkit-scrollbar` rules once `scrollbar-color` is set and would fall back to its own thin bar with arrows.
- Set globally in the bundle; components need nothing of their own. Don't hide scrollbars entirely: on desktop it is the only sign that a panel has more below.
- On phones and tablets the system's overlay scrollbars stay as they are.
