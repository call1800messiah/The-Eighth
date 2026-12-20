# RuleRow

One row for every addable rule (advantage, disadvantage, feat, talent, spell, cantrip, liturgy); the same component on the person page and in the character panel.

- **With a check** (talents, spells, liturgies): pin toggle · name · the three check attributes (`MU/KO/KK`) · the value as a `te-value` button (tap rolls, using the current modifier) · (i).
- **Without a check** (advantages, disadvantages, feats): name, then the level as a bare bold number ("Ausweichen **2**") and details muted after a dot ("Kulturkunde · Nequarianer"), inline and wrapping under the name; (i) at the right.
- The (i) button is always the last column, so it lines up whatever the name length.
- Combat techniques have no three-attribute check: show their BE in the check column.
- Values of 0 look like any other value.
- Pinned rows (`aria-pressed="true"`) also appear in the **Angeheftet** group at the top of the talents. Pins are stored per user and character.
- Rows group by the rule's category; categories come from a fixed list in the rules, not free text.
