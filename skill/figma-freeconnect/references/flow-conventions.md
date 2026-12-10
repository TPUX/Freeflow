# Flow conventions

House rules for Tapo flow diagrams. Apply them when you decide colors, labels, start points and layout; the user's explicit request wins over any rule here.

- **Solid orange by default: the Primary preset** (the API default, or `preset: 'Primary'`). Use another color only when the diagram calls for it.
- **Chips are labels.** Keep them to short verbs or outcomes (`Tap Save`, `Yes`, `Upload fails`). Use `Auto` for steps that happen without a tap.
- **Start on the tap target.** Connect from the button, row or toggle itself instead of writing "Tap X" on the line.
- **Read left to right.** Lay screens out in one row in flow order, branch screens included, instead of stacking them under the screen they branch from.
- **Dotted lines mark optional paths**, alternatives and edge cases.
- **Decisions are diamonds.** Phrase the question as a short yes/no, like `Region restricted?` or `Success?`.
- **Keep a 402px grid.** Screens, cards and annotations are each 402 wide, with generous spacing so labels have room.
