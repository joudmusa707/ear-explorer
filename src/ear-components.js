import { createComponent, Types } from '@iwsdk/core';

// One per selectable part of the ear. Every action (select, highlight,
// describe, narrate, and later detach) finds the parts through this component,
// so a new action can be added without changing the others.
export const EarPart = createComponent('EarPart', {
  id: { type: Types.String, default: '' },
});

// A 3D button made by our own code (the buttons on the info panel).
export const ClickAction = createComponent('ClickAction', {
  action: { type: Types.String, default: '' },
});
