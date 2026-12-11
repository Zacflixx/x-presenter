import { app, dialog, Menu } from 'electron';
import type { BrowserWindow, MenuItemConstructorOptions } from 'electron';
import type { AppAction, MenuCommand, OutputName } from '../core/ipc';
import type { DisplayInfo } from '../core/types';

export interface MenuContext {
  readonly displays: readonly DisplayInfo[];
  readonly projectorOpen: boolean;
  readonly stageOpen: boolean;
  readonly canUndo: boolean;
  readonly canRedo: boolean;
  readonly showChords: boolean;
  /** False for a church that does not use CCLI: the Licence report item is left out. */
  readonly licenceTools: boolean;
  readonly operator: () => BrowserWindow | null;
  /** Ask the operator window to do something only it can do, such as open a dialog. */
  readonly send: (command: MenuCommand) => void;
  readonly act: (action: AppAction) => void;
  readonly openOutput: (name: OutputName, displayId: number) => void;
  readonly closeOutput: (name: OutputName) => void;
}

/**
 * The native menu bar. Keys that the operator window already handles itself (Space, arrows,
 * letters, Ctrl+Z) are shown here for reference but not registered, so typing in a field still works.
 */
export function buildMenu(ctx: MenuContext): Menu {
  const shown = (label: string, accelerator: string, click: () => void, enabled = true): MenuItemConstructorOptions => ({
    label,
    accelerator,
    registerAccelerator: false,
    click,
    enabled
  });

  const screenItems = (name: OutputName, title: string, open: boolean): MenuItemConstructorOptions[] => [
    ...ctx.displays.map(
      (d): MenuItemConstructorOptions => ({ label: `${title} on ${d.label}`, click: () => ctx.openOutput(name, d.id) })
    ),
    { label: `Close ${title.toLowerCase()}`, enabled: open, click: () => ctx.closeOutput(name) }
  ];

  const template: MenuItemConstructorOptions[] = [
    {
      label: 'File',
      submenu: [
        { label: 'New song...', accelerator: 'CmdOrCtrl+N', click: () => ctx.send('new-song') },
        { label: 'Import songs...', accelerator: 'CmdOrCtrl+O', click: () => ctx.send('import-songs') },
        { label: 'Import slides (PowerPoint, PDF, pictures)...', click: () => ctx.send('import-slides') },
        { label: 'Xalt setlist...', click: () => ctx.send('import-xalt') },
        { label: 'Song library...', click: () => ctx.send('open-library') },
        ...(ctx.licenceTools ? [{ label: 'Licence report...', click: () => ctx.send('open-licence') }] : []),
        { type: 'separator' },
        { label: 'Services...', click: () => ctx.send('open-services') },
        { label: 'Appearance...', click: () => ctx.send('open-appearance') },
        { type: 'separator' },
        { label: 'Exit', role: 'quit' }
      ]
    },
    {
      label: 'Edit',
      submenu: [
        shown('Undo', 'CmdOrCtrl+Z', () => ctx.act({ type: 'history/undo' }), ctx.canUndo),
        shown('Redo', 'CmdOrCtrl+Y', () => ctx.act({ type: 'history/redo' }), ctx.canRedo),
        { type: 'separator' },
        { label: 'Edit current item...', accelerator: 'CmdOrCtrl+E', click: () => ctx.send('edit-current') },
        {
          label: 'Add item',
          submenu: [
            { label: 'Notice or announcement', click: () => ctx.send('add-notice') },
            { label: 'Reading', click: () => ctx.send('add-reading') },
            { label: 'Scripture passage...', click: () => ctx.send('add-scripture') },
            { label: 'Welcome slide', click: () => ctx.send('add-welcome') },
            { label: 'Closing blessing', click: () => ctx.send('add-closing') },
            { label: 'Countdown', click: () => ctx.send('add-countdown') }
          ]
        },
        { label: 'Reflow song...', click: () => ctx.send('reflow') },
        { label: 'Quick messages...', click: () => ctx.send('open-messages') }
      ]
    },
    {
      label: 'View',
      submenu: [
        { label: 'Search songs', accelerator: 'CmdOrCtrl+K', click: () => ctx.send('focus-search') },
        {
          label: 'Show chords on the stage display',
          type: 'checkbox',
          checked: ctx.showChords,
          click: () => ctx.act({ type: 'settings/chords', show: !ctx.showChords })
        },
        { type: 'separator' },
        { role: 'resetZoom' },
        { role: 'zoomIn' },
        { role: 'zoomOut' },
        { type: 'separator' },
        { role: 'togglefullscreen' }
      ]
    },
    {
      label: 'Presentation',
      submenu: [
        shown('Next slide', 'Space', () => ctx.act({ type: 'next' })),
        shown('Previous slide', 'Left', () => ctx.act({ type: 'prev' })),
        { type: 'separator' },
        shown('Blank screen', 'B', () => ctx.act({ type: 'blank' })),
        shown('Logo / welcome slide', 'L', () => ctx.act({ type: 'logo' })),
        shown('Show or hide the shared screen', 'S', () => ctx.act({ type: 'share/toggle' })),
        shown('Clear slide (hide the text)', 'C', () => ctx.act({ type: 'clear' })),
        shown('Clear all (text, prop, message and music)', 'F1', () => ctx.act({ type: 'clearAll' })),
        { label: 'Show the selected slide', click: () => ctx.act({ type: 'live' }) },
        { type: 'separator' },
        { label: 'Hide quick message', click: () => ctx.act({ type: 'message/show', id: null }) }
      ]
    },
    {
      label: 'Screens',
      submenu: [...screenItems('projector', 'Projector', ctx.projectorOpen), { type: 'separator' }, ...screenItems('stage', 'Stage display', ctx.stageOpen)]
    },
    {
      label: 'Help',
      submenu: [
        { label: 'Keyboard shortcuts', accelerator: 'F12', click: () => ctx.send('shortcuts') },
        { type: 'separator' },
        {
          label: 'About X-Presenter',
          click: () => {
            const parent = ctx.operator();
            const options = {
              type: 'info' as const,
              title: 'About X-Presenter',
              message: `X-Presenter ${app.getVersion()}`,
              detail: 'Lyric and slide projector for church services.\nNo lyrics are included. Bring your own songs and your own licence.'
            };
            if (parent) void dialog.showMessageBox(parent, options);
            else void dialog.showMessageBox(options);
          }
        }
      ]
    }
  ];
  return Menu.buildFromTemplate(template);
}
