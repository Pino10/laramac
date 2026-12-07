/**
 * The looks of Laramac Code. Each one is a different way of arranging and drawing the same
 * editor, in the spirit of well-known editors: where the tool strip sits, whether there is a
 * minimap, what the tabs, the buttons and the status bar look like, and which colours it uses.
 * The features are identical in all of them.
 */

export type CodeLook = 'hound' | 'spectrum' | 'ion'

export const CODE_LOOKS: { id: CodeLook; name: string; about: string }[] = [
  { id: 'hound', name: 'Hound', about: 'Black, white and grey in the Outfit typeface. Hairlines, sharp edges, no colour except red and green. The default.' },
  { id: 'spectrum', name: 'Spectrum', about: 'Deep, dark and bold: flat panels, a wide AI panel on the right and blue to violet accents.' },
  { id: 'ion', name: 'Ion', about: 'Deep space in ion blue and violet: floating glass cards with the AI panel open on the right.' }
]

export const isCodeLook = (v: unknown): v is CodeLook => typeof v === 'string' && CODE_LOOKS.some((l) => l.id === v)

/** The window colour shown while the editor loads, so there is no flash. */
export const LOOK_BACKGROUND: Record<CodeLook, { dark: string; light: string }> = {
  hound: { dark: '#000000', light: '#ffffff' },
  spectrum: { dark: '#0b0d12', light: '#f1f3f8' },
  ion: { dark: '#070913', light: '#e6eaf6' }
}

/**
 * Where things sit. Written to the editor's settings when you change look (and only then, so a
 * tweak of your own stays until the next change of look).
 */
export const LOOK_LAYOUT: Record<CodeLook, Record<string, unknown>> = {
  hound: { 'workbench.activityBar.location': 'top', 'workbench.sideBar.location': 'left', 'workbench.secondarySideBar.defaultVisibility': 'hidden', 'editor.minimap.enabled': false, 'breadcrumbs.enabled': false, 'window.commandCenter': true, 'workbench.tree.indent': 12, 'editor.lineNumbers': 'on', 'editor.cursorStyle': 'underline', 'editor.stickyScroll.enabled': false, 'workbench.editor.tabSizing': 'fit', 'editor.padding.top': 6 },
  spectrum: { 'workbench.activityBar.location': 'default', 'workbench.sideBar.location': 'left', 'workbench.secondarySideBar.defaultVisibility': 'visibleInWorkspace', 'editor.minimap.enabled': false, 'breadcrumbs.enabled': true, 'window.commandCenter': true, 'workbench.tree.indent': 12, 'editor.lineNumbers': 'on', 'editor.cursorStyle': 'line', 'editor.stickyScroll.enabled': true, 'workbench.editor.tabSizing': 'fit', 'editor.padding.top': 8 },
  ion: { 'workbench.activityBar.location': 'top', 'workbench.sideBar.location': 'left', 'workbench.secondarySideBar.defaultVisibility': 'visibleInWorkspace', 'editor.minimap.enabled': false, 'breadcrumbs.enabled': true, 'window.commandCenter': true, 'workbench.tree.indent': 12, 'editor.lineNumbers': 'on', 'editor.cursorStyle': 'line', 'editor.stickyScroll.enabled': true, 'workbench.editor.tabSizing': 'fit', 'editor.padding.top': 8 }
}

const PARTS = '.monaco-workbench .part.sidebar,.monaco-workbench .part.auxiliarybar,.monaco-workbench .part.panel,.monaco-workbench .part.editor'
const TAB = '.monaco-workbench .part.editor>.content .editor-group-container>.title .tabs-container>.tab'
const NO_TAB_LINES = `${TAB} .tab-border-top-container,${TAB} .tab-border-bottom-container{display:none!important}
.monaco-workbench .part.editor>.content .editor-group-container>.title.tabs>.tabs-and-actions-container.tabs-border-bottom::after{display:none!important}`
const NO_SASH = '.monaco-workbench .sash:not(.active):not(:hover){background:transparent!important}'
const NO_INDICATOR = '.monaco-workbench .activitybar .active-item-indicator{display:none!important}'

const SHARED = `
.monaco-workbench .part.panel.bottom .composite.title{border-top:0!important}
.monaco-workbench .pane-header{border-top:0!important}
.monaco-workbench .monaco-scrollable-element>.scrollbar>.slider{border-radius:6px}
.monaco-workbench .part.editor .editor-group-watermark .letterpress{opacity:.3}
`

// Ion: soft glass cards on a glowing deep-space backdrop, with the AI panel open on the right.
const ION = `
.monaco-workbench{--lc-line:color-mix(in srgb,var(--vscode-foreground) 8%,transparent);--lc-glow:var(--vscode-focusBorder);background:radial-gradient(70% 55% at 6% -4%,color-mix(in srgb,var(--lc-glow) 26%,transparent),transparent 70%),radial-gradient(55% 60% at 104% 104%,color-mix(in srgb,var(--lc-glow) 16%,transparent),transparent 72%),var(--vscode-titleBar-activeBackground)!important}
${PARTS}{clip-path:inset(0 7px 8px 7px round 12px);box-shadow:inset 0 1px 0 color-mix(in srgb,var(--vscode-foreground) 9%,transparent)}
.monaco-workbench .part.sidebar,.monaco-workbench .part.auxiliarybar{background:color-mix(in srgb,var(--vscode-sideBar-background) 78%,transparent)!important}
.monaco-workbench .part.activitybar{background:transparent!important}
.monaco-workbench .activitybar .action-item .action-label{border-radius:12px}
.monaco-workbench .activitybar .action-item.checked .action-label,.monaco-workbench .activitybar .action-item:hover .action-label{background:color-mix(in srgb,var(--lc-glow) 18%,transparent)}
${NO_INDICATOR}
${TAB}{border:0!important;margin:6px 0 0 5px;height:30px!important;border-radius:999px!important;padding:0 6px}
${TAB}.active{background:color-mix(in srgb,var(--lc-glow) 16%,transparent)!important;box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--lc-glow) 42%,transparent),0 6px 18px -8px var(--lc-glow)}
${TAB}:not(.active){background:transparent!important}
${NO_TAB_LINES}
${NO_SASH}
.monaco-workbench .split-view-view>.pane>.pane-header{border-radius:10px;margin:0 8px}
.monaco-workbench .part.titlebar .command-center .command-center-center{background:color-mix(in srgb,var(--vscode-editor-background) 60%,transparent)!important;backdrop-filter:blur(14px);border:1px solid var(--lc-line)!important;height:27px!important;border-radius:999px!important;width:42vw!important;max-width:560px}
.monaco-workbench .part.titlebar .command-center .command-center-center:hover{border-color:color-mix(in srgb,var(--lc-glow) 60%,transparent)!important;box-shadow:0 0 0 3px color-mix(in srgb,var(--lc-glow) 16%,transparent)}
.monaco-workbench .part.statusbar{clip-path:inset(3px 12px 5px 12px round 10px);background:color-mix(in srgb,var(--vscode-editor-background) 72%,transparent)!important;color:var(--vscode-descriptionForeground)!important;font-size:11.5px}
.monaco-workbench .part.statusbar .statusbar-item .statusbar-item-label{border-radius:999px}
.monaco-workbench .monaco-button{border-radius:999px!important}
.monaco-workbench .quick-input-widget{border-radius:14px!important;backdrop-filter:blur(24px)}
${SHARED}`

// Hound: black, white and grey. Hairlines, a white underline on the active tab, filled near-white buttons.
const HOUND = `
.monaco-workbench{--lc-line:color-mix(in srgb,var(--vscode-foreground) 15%,transparent);background:var(--vscode-editor-background)!important}
.monaco-workbench .part.titlebar,.monaco-workbench .part.sidebar,.monaco-workbench .part.auxiliarybar,.monaco-workbench .part.panel,.monaco-workbench .part.editor,.monaco-workbench .part.activitybar{background:var(--vscode-editor-background)!important}
.monaco-workbench .part.sidebar{border-right:1px solid var(--lc-line)!important}
.monaco-workbench .part.auxiliarybar{border-left:1px solid var(--lc-line)!important}
.monaco-workbench .part.panel{border-top:1px solid var(--lc-line)!important}
.monaco-workbench .part.titlebar{border-bottom:1px solid var(--lc-line)!important}
.monaco-workbench .activitybar .action-item .action-label{border-radius:4px}
.monaco-workbench .activitybar .action-item.checked .action-label{background:color-mix(in srgb,var(--vscode-foreground) 12%,transparent);color:var(--vscode-foreground)!important}
${NO_INDICATOR}
.monaco-workbench .part>.title .title-label h2,.monaco-workbench .pane-header .title{text-transform:uppercase!important;font-size:10.5px!important;letter-spacing:.12em!important;font-weight:600}
${TAB}{border:0!important;margin:0;height:32px!important;border-radius:0!important;background:transparent!important;border-right:1px solid var(--lc-line)!important}
${TAB}.active{background:var(--vscode-editor-background)!important;box-shadow:inset 0 -2px 0 var(--vscode-foreground)}
${NO_TAB_LINES}
${NO_SASH}
.monaco-workbench .part.statusbar{background:var(--vscode-editor-background)!important;border-top:1px solid var(--lc-line)!important;color:var(--vscode-descriptionForeground)!important;font-size:11px;height:22px}
.monaco-workbench .part.statusbar .statusbar-item,.monaco-workbench .part.statusbar .statusbar-item a{color:var(--vscode-descriptionForeground)!important}
.monaco-workbench .part.titlebar .command-center .command-center-center{background:transparent!important;border:1px solid var(--lc-line)!important;height:24px!important;border-radius:4px!important}
.monaco-workbench .monaco-button{background:var(--vscode-foreground)!important;color:var(--vscode-editor-background)!important;border:0!important;border-radius:4px!important}
.monaco-workbench .monaco-list .monaco-list-row,.monaco-workbench .quick-input-list .monaco-list-row,.monaco-workbench .quick-input-widget,.monaco-workbench .monaco-inputbox{border-radius:4px!important}
.monaco-workbench .quick-input-widget{border:1px solid var(--lc-line)!important}
${SHARED}`

// Spectrum: flat dark panels, a wide agent panel on the right, blue to violet accents.
const SPECTRUM = `
.monaco-workbench{--lc-line:color-mix(in srgb,var(--vscode-foreground) 9%,transparent);--lc-grad:linear-gradient(90deg,#4285f4,#a142f4);background:var(--vscode-titleBar-activeBackground)!important}
.monaco-workbench .part.sidebar{border-right:1px solid var(--lc-line)!important}
.monaco-workbench .part.panel{border-top:1px solid var(--lc-line)!important}
.monaco-workbench .part.auxiliarybar{border-left:1px solid var(--lc-line)!important;background:color-mix(in srgb,var(--vscode-sideBar-background) 88%,#4285f4)!important;box-shadow:inset 0 2px 0 transparent,inset 0 1px 0 var(--lc-line);border-image:none}
.monaco-workbench .part.auxiliarybar::before{content:'';position:absolute;left:0;right:0;top:0;height:2px;background:var(--lc-grad);z-index:5;pointer-events:none}
.monaco-workbench .part.titlebar{border-bottom:1px solid var(--lc-line)!important}
.monaco-workbench .part.activitybar{background:var(--vscode-titleBar-activeBackground)!important;border-right:1px solid var(--lc-line)!important}
.monaco-workbench .activitybar .action-item .action-label{border-radius:10px}
.monaco-workbench .activitybar .action-item.checked .action-label{background:color-mix(in srgb,#4285f4 22%,transparent)}
${NO_INDICATOR}
${TAB}{border:0!important;margin:5px 2px 0 3px;height:30px!important;border-radius:9px 9px 0 0!important;background:transparent!important}
${TAB}.active{background:var(--vscode-editor-background)!important;box-shadow:inset 0 -2px 0 transparent;background-image:var(--lc-grad);background-size:100% 2px;background-repeat:no-repeat;background-position:bottom;background-color:var(--vscode-editor-background)!important}
${NO_TAB_LINES}
${NO_SASH}
.monaco-workbench .part.titlebar .command-center .command-center-center{background:var(--vscode-editor-background)!important;border:1px solid transparent!important;background-image:linear-gradient(var(--vscode-editor-background),var(--vscode-editor-background)),var(--lc-grad);background-origin:border-box;background-clip:padding-box,border-box;height:27px!important;border-radius:999px!important;width:40vw!important;max-width:540px}
.monaco-workbench .part.statusbar{background:var(--vscode-titleBar-activeBackground)!important;color:var(--vscode-descriptionForeground)!important;font-size:11.5px;height:23px;box-shadow:inset 0 1px 0 var(--lc-line)}
.monaco-workbench .monaco-button{background-image:var(--lc-grad)!important;border-radius:8px!important;color:#fff!important}
.monaco-workbench .quick-input-widget{border-radius:14px!important}
${SHARED}`

export const lookCss = (look: CodeLook): string => ({ hound: HOUND, spectrum: SPECTRUM, ion: ION })[look] ?? HOUND
