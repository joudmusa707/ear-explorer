import { World } from '@iwsdk/core';
import projectOptions from 'virtual:iwsdk-project';
import { EarPart, ClickAction } from './ear-components.js';
import { buildEar, EarFollowSystem } from './ear.js';
import { InfoPanel } from './info-panel.js';
import { Narration } from './narration.js';
import { SelectionSystem } from './selection.js';
import { HearingSystem } from './hearing.js';
import { BalanceSystem } from './balance.js';
import { DetachSystem } from './detach.js';
import { setupControls } from './controls.js';
import { EarInputSystem } from './ear-input.js';
import { addPanelHandle, PanelFollowSystem } from './panel-handle.js';

World.create(document.getElementById('scene-container'), projectOptions).then((world) => {
  world.registerComponent(EarPart);
  world.registerComponent(ClickAction);
  world.registerSystem(EarFollowSystem); // 1. move the ear with the stand
  world.registerSystem(DetachSystem); //   2. parts flying back home
  world.registerSystem(EarInputSystem); //  3. presses, swipes and thumbstick on the ear
  world.registerSystem(SelectionSystem); //    highlight, panel, voice
  world.registerSystem(HearingSystem); //  4. demos
  world.registerSystem(BalanceSystem);
  world.registerSystem(PanelFollowSystem); // control panel follows its grab bar

  // always show the controller / hand rays, so you can see where you point
  for (const hand of ['left', 'right']) {
    const visual = world.input?.xr?.multiPointers?.[hand]?.ray?.visual;
    if (visual) visual.rayDisplayMode = 1; // 1 = always visible (SDK default: only when touching something)
  }

  const ear = buildEar(world);
  ear.earRoot.updateMatrixWorld(true);
  world.getSystem(EarFollowSystem).ear = ear;

  const selection = world.getSystem(SelectionSystem);
  selection.ear = ear;
  selection.panel = new InfoPanel(world);
  selection.voice = new Narration(world);
  selection.applyLook();

  const hearing = world.getSystem(HearingSystem);
  hearing.setup(ear);
  hearing.voice = selection.voice;
  const balance = world.getSystem(BalanceSystem);
  balance.setup(ear);
  const detach = world.getSystem(DetachSystem);
  detach.ear = ear;
  world.getSystem(EarInputSystem).setup(ear, selection, detach);

  const panelHandle = addPanelHandle(world);
  setupControls(world, ear, { selection, hearing, balance, detach, panelHandle });
});
