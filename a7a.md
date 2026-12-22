# TSBE Studio — start/menu screen: where the code lives

Map of the files behind the launch screen ("Start a scene, or pick up the one you left."),
plus the full source for items 1, 2, 5, 6 and 7.

## Where everything lives

| # | What | File · lines · name |
|---|---|---|
| 1 | Title + six buttons | `engine-shell/ui-kit/studio/StudioApp.tsx` · **75–576** `function StudioApp`, menu JSX **346–420** (`view === 'menu'`), `<h1>` at **350** |
| 2 | Recent Projects card | same file, inline JSX **393–414** (`<section className="studio-recent">`) — no separate component |
| 2 | Device Specs Check card | same file, **611–680** `function DevicePanel`, rendered at **416** (menu) and **503** (inspector) |
| 3 | Button labels | Rust: `_engine/TSBE/core-rust/crates/tsbe-studio/src/editor.rs` **151–178** `MenuAction::title()` / `shortcut()`; wasm marshal at `crates/tsbe-wasm/src/lib.rs` **413–425** `studio_menus_json`; React fallback `PLACEHOLDER_ROWS` at `StudioApp.tsx` **603–609**; "Open the editor" inline at **361–369** |
| 4 | Click handlers | see table below |
| 5 | Menu ⇄ editor switch | `engine-shell/studio-main.tsx` **15–22** `function Shell` (`useState<'menu' \| 'editor'>`); inner pages use `View` union at `StudioApp.tsx` **55** |
| 6 | Styles | `engine-shell/studio.css` (tokens 21–58, buttons 159–217, menu 286–408, device 410–460, reflow 763–800) |
| 7 | Entry point | `studio.html` **12** → `engine-shell/studio-main.tsx` → `#studio-root` |
| 8 | Device values | `engine-shell/ui-kit/studio/model.ts` **209–219** `inferredProfile()`; `engine-shell/core-bridge.ts` **316–326** `studioDevice`, **328–352** `studioDeviceMeasured`; graded in Rust `editor.rs` `check_device` / `check_measured` |

### 4 — what each control calls

| Control | Handler | Calls |
|---|---|---|
| Open the editor | `enterEditor` `StudioApp.tsx:150` | `onOpenEditor()` (from Shell) → `setScreen('editor')`; falls back to `setView('editor')` |
| New Project | `newProject` `:172` | `defaultProject()`, `writeStored`, `recordRecent` `:160`, then `enterEditor()` |
| Open Project | inline `:377` → `openFile` `:181` | `fileInput.current?.click()`; `openFile` runs `studioProject()` (Rust), `writeProjectDoc`, `recordRecent`, `enterEditor()` |
| Recent Projects | inline `:378` (disabled row) | `document.getElementById('recent-heading')?.focus()`; actual open is `openRecent` `:200` → `readProjectDoc` → `enterEditor()` |
| Settings | inline `:379` | `setView('editor-settings')` (renders `ProjectSettingsPanel`/`EditorSettingsPanel` from `./Panels`) |
| Quit | `quit` `:243` | `window.close()`, then a toast explaining the browser refused |

Note the two different "editors": `StudioApp`'s internal `view` union also contains `'editor'` (lines **422–507**),
a legacy placeholder bench with fake outliner rows. When `onOpenEditor` is passed — which is always, from
`studio-main.tsx` — that view is unreachable and the real dock is `EditorShell`. Don't page-route to it.

---

## Item 1 + 2 — `engine-shell/ui-kit/studio/StudioApp.tsx` (full, 680 lines)
```tsx
/**
 * The Studio start screen and editor shell.
 *
 * The menu rows, the project.json/editor_settings.json validation and the
 * device numbers all come from Rust through `core-bridge`. What stays in React
 * is what a browser owns: the working copy in localStorage, the file picker,
 * downloads, and the view the user is looking at.
 *
 * Where a control cannot be honest in a browser tab, it says so instead of
 * pretending: the 3D viewport is labelled a placeholder, "Quit" attempts to
 * close the tab and explains itself when the browser refuses, and the device
 * panel names the profile it assumed.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  initCore,
  studioAudio,
  studioDevice,
  studioDeviceMeasured,
  studioEditor,
  studioMenus,
  studioProject,
  type CoreMode,
  type StudioAudio,
  type StudioDevice,
  type StudioDocument,
} from '../../core-bridge';
import { AudioPanel } from './AudioPanel';
import { viewportHint } from './copy';
import { probeGpu } from './gpu';
import { Viewport, type ViewportStats } from './viewport';
import { EditorSettingsPanel, ProjectSettingsPanel } from './Panels';
import {
  EDITOR_STORAGE,
  PROJECT_STORAGE,
  RECENT_STORAGE,
  defaultEditor,
  defaultProject,
  download,
  editorDocument,
  inferredProfile,
  projectDocument,
  pushRecent,
  readProjectDoc,
  readRecent,
  readStored,
  recentDocument,
  writeProjectDoc,
  writeStored,
  type EditorDocument,
  type ProjectDocument,
  type RecentEntry,
} from './model';

type View = 'menu' | 'editor' | 'project' | 'editor-settings' | 'audio';

const clock = (): string => new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

const Glyph = () => <span className="studio-mark-glyph" aria-hidden="true">TS</span>;

function useLandscape(): boolean {
  const [landscape, setLandscape] = useState(
    () => typeof window !== 'undefined' && window.innerWidth >= window.innerHeight,
  );
  useEffect(() => {
    const query = window.matchMedia('(orientation: landscape)');
    const update = () => setLandscape(query.matches);
    update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  return landscape;
}

export function StudioApp({ onOpenEditor }: { onOpenEditor?: () => void } = {}) {
  const [ready, setReady] = useState(false);
  const [mode, setMode] = useState<CoreMode>('demo');
  const [view, setView] = useState<View>('menu');
  const [project, setProject] = useState<ProjectDocument>(() => readStored(PROJECT_STORAGE, defaultProject()));
  const [editor, setEditor] = useState<EditorDocument>(() => readStored(EDITOR_STORAGE, defaultEditor()));
  const [recent, setRecent] = useState<RecentEntry[]>(() => readRecent());
  const [menuRows, setMenuRows] = useState<{ id: string; title: string; shortcut: string; enabled: boolean; note: string }[]>([]);
  const [device, setDevice] = useState<StudioDevice | null>(null);
  const [audio, setAudio] = useState<StudioAudio | null>(null);
  const [gpuStats, setGpuStats] = useState<ViewportStats | null>(null);
  const [profileWhy, setProfileWhy] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [projectError, setProjectError] = useState<string | null>(null);
  const [editorError, setEditorError] = useState<string | null>(null);
  const [direction, setDirection] = useState<'ltr' | 'rtl'>('ltr');
  const [savedProject, setSavedProject] = useState<string | null>(null);
  const [savedEditor, setSavedEditor] = useState<string | null>(null);
  const [tab, setTab] = useState<'scene' | 'project' | 'editor'>('scene');
  const fileInput = useRef<HTMLInputElement>(null);
  const landscape = useLandscape();

  const refreshMenus = useCallback(async (items: RecentEntry[]) => {
    const menus = await studioMenus(recentDocument(items));
    setMenuRows(menus.main);
  }, []);

  useEffect(() => {
    let alive = true;
    void (async () => {
      const loaded = await initCore();
      if (!alive) return;
      setMode(loaded);
      const { profile, why } = inferredProfile();
      setProfileWhy(why);
      const [report] = await Promise.all([studioDevice(profile), refreshMenus(readRecent())]);
      if (!alive) return;
      setDevice(report);
      // The probe takes ~250 ms of GPU time. Run it after the menu has painted,
      // so the first screen is not blocked by a benchmark.
      window.setTimeout(() => {
        void (async () => {
          const probe = await probeGpu();
          if (probe) {
            const measured = await studioDeviceMeasured(probe);
            if (alive && measured) {
              setDevice(measured);
              setProfileWhy(
                `${probe.renderer || 'an unidentified GPU'}${probe.masked ? ' (renderer masked)' : ''}, measured in this browser`,
              );
            } else if (alive) {
              // The probe ran but Rust rejected the timing as impossible. Say so:
              // silently showing a profile would look like a measurement.
              setProfileWhy((current) =>
                current
                  ? `${current}; a WebGL2 timing probe ran but its result was not credible`
                  : 'a WebGL2 timing probe ran but its result was not credible',
              );
            }
          }
          const registry = await studioAudio();
          if (alive && registry) setAudio(registry);
        })();
      }, 60);
      // Re-validate the stored copy so a hand-edited file shows its error.
      const checked = await studioEditor(editorDocument(readStored(EDITOR_STORAGE, defaultEditor())));
      if (alive && checked.ok && checked.direction) setDirection(checked.direction);
      setReady(true);
    })();
    return () => {
      alive = false;
    };
  }, [refreshMenus]);

  /** One way into the dock: the menu asks the shell to mount it. */
  const enterEditor = useCallback(() => {
    if (onOpenEditor) onOpenEditor();
    else setView('editor');
  }, [onOpenEditor]);

  const say = useCallback((message: string) => {
    setNotice(message);
    window.setTimeout(() => setNotice((current) => (current === message ? null : current)), 4200);
  }, []);

  const recordRecent = useCallback(
    (name: string, path: string) => {
      const next = pushRecent(readRecent(), { name, path });
      setRecent(next);
      writeStored(RECENT_STORAGE, { capacity: 8, items: next });
      void refreshMenus(next);
    },
    [refreshMenus],
  );

  /* ------------------------------------------------------------- actions */

  const newProject = () => {
    const fresh = defaultProject();
    setProject(fresh);
    setProjectError(null);
    writeStored(PROJECT_STORAGE, fresh);
    recordRecent(fresh.name, `browser://${fresh.package}`);
    enterEditor();
  };

  const openFile = async (file: File) => {
    const text = await file.text();
    const checked = await studioProject(text);
    if (!checked.ok || !checked.document) {
      setProjectError(checked.error ?? 'the file is not a project');
      setView('project');
      return;
    }
    const loaded = JSON.parse(checked.document) as ProjectDocument;
    setProject(loaded);
    setProjectError(null);
    writeStored(PROJECT_STORAGE, loaded);
    writeProjectDoc(file.name, loaded);
    recordRecent(loaded.name, file.name);
    setSavedProject(clock());
    enterEditor();
    say(`Opened ${file.name}`);
  };

  const openRecent = (entry: RecentEntry) => {
    const stored = readProjectDoc(entry.path);
    if (!stored) {
      say('That project is not in this browser. Use Open Project to load its file.');
      return;
    }
    setProject(stored);
    setProjectError(null);
    writeStored(PROJECT_STORAGE, stored);
    enterEditor();
  };

  const saveProject = async () => {
    const checked = await studioProject(projectDocument(project));
    if (!checked.ok || !checked.document) {
      setProjectError(checked.error ?? 'the project could not be saved');
      return;
    }
    const canonical = JSON.parse(checked.document) as ProjectDocument;
    setProject(canonical);
    setProjectError(null);
    writeStored(PROJECT_STORAGE, canonical);
    writeProjectDoc(`browser://${canonical.package}`, canonical);
    setSavedProject(clock());
    recordRecent(canonical.name, `browser://${canonical.package}`);
    say('project.json saved');
  };

  const saveEditor = async () => {
    const checked: StudioDocument = await studioEditor(editorDocument(editor));
    if (!checked.ok || !checked.document) {
      setEditorError(checked.error ?? 'the preferences could not be saved');
      return;
    }
    const canonical = JSON.parse(checked.document) as EditorDocument;
    setEditor(canonical);
    setEditorError(null);
    setDirection(checked.direction ?? 'ltr');
    writeStored(EDITOR_STORAGE, canonical);
    setSavedEditor(clock());
    say('editor_settings.json saved');
  };

  const quit = () => {
    window.close();
    say('A browser tab cannot close itself unless it was opened by script. Close the tab to quit.');
  };

  /* ----------------------------------------------------------- shortcuts */

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
      if (event.key === 'Escape' && view !== 'menu') {
        if (onOpenEditor) onOpenEditor();
        else setView('editor');
        setTab('scene');
      }
      if (!(event.ctrlKey || event.metaKey)) return;
      if (event.key === ',') {
        event.preventDefault();
        setView('editor-settings');
      }
      if (event.key.toLowerCase() === 'n' && view === 'menu') {
        event.preventDefault();
        newProject();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const rootStyle = useMemo(
    () =>
      ({
        direction,
        opacity: ready ? 1 : 0.85,
        '--s-zoom': String(editor.ui_scale / 100),
      }) as React.CSSProperties,
    [direction, ready, editor.ui_scale],
  );

  const projectName = project.name.trim() || 'Untitled';

  return (
    <div
      className="studio"
      data-theme={editor.theme}
      data-font-size={editor.font_size}
      data-contrast={editor.high_contrast ? 'high' : undefined}
      dir={direction}
      style={rootStyle}
    >
      <header className="studio-bar">
        <span className="studio-mark">
          <Glyph />
          TSBE Studio
        </span>
        {view !== 'menu' && <span className="studio-crumb">{projectName}</span>}
        <span className="studio-bar-spacer" />
        {view !== 'menu' && (
          <nav aria-label="Screens" style={{ display: 'flex', gap: 4 }}>
            <button
              type="button"
              className="studio-button"
              data-variant={view === 'editor' ? 'primary' : 'quiet'}
              onClick={() => {
                enterEditor();
                setTab('scene');
              }}
            >
              Editor
            </button>
            <button
              type="button"
              className="studio-button"
              data-variant={view === 'project' ? 'primary' : 'quiet'}
              onClick={() => setView('project')}
            >
              Project
            </button>
            <button
              type="button"
              className="studio-button"
              data-variant={view === 'editor-settings' ? 'primary' : 'quiet'}
              onClick={() => setView('editor-settings')}
            >
              Editor settings
            </button>
            <button
              type="button"
              className="studio-button"
              data-variant={view === 'audio' ? 'primary' : 'quiet'}
              onClick={() => setView('audio')}
            >
              Audio
            </button>
          </nav>
        )}
        <span className="studio-badge" data-tone={mode === 'demo' ? 'warn' : 'good'}>
          core {mode}
        </span>
        <span className="studio-badge">{landscape ? 'landscape' : 'portrait'}</span>
      </header>

      {view === 'menu' && (
        <div className="studio-menu-wrap">
          <div className="studio-menu">
            <div className="studio-menu-intro">
              <h1>Start a scene, or pick up the one you left.</h1>
              <p>
                Projects live as a single <code>project.json</code> beside their assets. The editor
                keeps its own preferences in <code>editor_settings.json</code>; neither file is
                hidden in a database.
              </p>
              <button
                type="button"
                className="studio-button studio-button-wide"
                data-variant="primary"
                style={{ marginBottom: 10 }}
                onClick={enterEditor}
              >
                Open the editor
              </button>
              <div className="studio-menu-actions" role="menu" aria-label="Main menu">
                {(menuRows.length ? menuRows : PLACEHOLDER_ROWS).map((row) => (
                  <button
                    key={row.id}
                    type="button"
                    role="menuitem"
                    className="studio-button studio-button-wide"
                    data-variant={row.id === 'project.new' ? 'primary' : undefined}
                    disabled={!row.enabled}
                    title={row.note || undefined}
                    onClick={() => {
                      if (row.id === 'project.new') newProject();
                      else if (row.id === 'project.open') fileInput.current?.click();
                      else if (row.id === 'project.recent') document.getElementById('recent-heading')?.focus();
                      else if (row.id === 'app.settings') setView('editor-settings');
                      else if (row.id === 'app.quit') quit();
                    }}
                  >
                    {row.title}
                    {row.shortcut && <kbd>{row.shortcut}</kbd>}
                  </button>
                ))}
              </div>
              <p className="studio-hint" style={{ marginTop: 12 }}>
                Open Project reads a <code>.json</code> file you choose. Nothing leaves this device.
              </p>
            </div>

            <div className="studio-menu-side">
              <section className="studio-recent" aria-labelledby="recent-heading">
                <h2 id="recent-heading" tabIndex={-1}>
                  Recent projects
                </h2>
                {recent.length === 0 ? (
                  <p className="studio-empty">
                    Nothing yet. New Project starts one; Open Project loads a file.
                  </p>
                ) : (
                  <ul>
                    {recent.map((entry) => (
                      <li key={entry.path}>
                        <button type="button" onClick={() => openRecent(entry)}>
                          <span className="name">{entry.name}</span>
                          <span className="path">{entry.path}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <DevicePanel device={device} why={profileWhy} />
            </div>
          </div>
        </div>
      )}

      {view === 'editor' && (
        <main className="studio-main">
          <div className="studio-tabs" role="tablist" aria-label="Editor panels">
            {(['scene', 'project', 'editor'] as const).map((id) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={tab === id}
                onClick={() => {
                  setTab(id);
                  if (id !== 'scene') setView(id === 'project' ? 'project' : 'editor-settings');
                }}
              >
                {id === 'scene' ? 'Scene' : id === 'project' ? 'Project settings' : 'Editor settings'}
              </button>
            ))}
          </div>
          <div className="studio-dock">
            <aside className="studio-pane" data-pane="outliner" aria-label="Outliner">
              <h2>Outliner</h2>
              <ul className="studio-outliner">
                <li data-selected="true">
                  <span>Main scene</span>
                  <span>{project.default_scene || 'unsaved'}</span>
                </li>
                <li>
                  <span>Courtyard</span>
                  <span>mesh</span>
                </li>
                <li>
                  <span>Lamp rig</span>
                  <span>light</span>
                </li>
                <li>
                  <span>Camera</span>
                  <span>camera</span>
                </li>
              </ul>
              <p className="studio-hint" style={{ marginTop: 14 }}>
                Four sample rows. The scene graph is Rust; this bench shows the dock, not a loaded
                scene.
              </p>
            </aside>

            <section className="studio-viewport" aria-label="3D viewport">
              <ViewportCanvas onStats={setGpuStats} />
              <span className="studio-orientation">{landscape ? 'LANDSCAPE · WIDE' : 'PORTRAIT · NARROW'}</span>
              <span className="studio-viewport-stats">
                {gpuStats
                  ? `${gpuStats.fps} fps · ${gpuStats.frameMs} ms · ${gpuStats.triangles.toLocaleString()} tris`
                  : 'starting WebGL2…'}
              </span>
              <span className="studio-viewport-hint">{viewportHint()}</span>
            </section>

            <aside className="studio-pane" data-pane="inspector" aria-label="Inspector">
              <h2>Inspector</h2>
              <div className="studio-rows">
                <div className="studio-row">
                  <span>Name</span>
                  <strong>{projectName}</strong>
                </div>
                <div className="studio-row">
                  <span>Renderer</span>
                  <span className="studio-badge">{project.renderer === 'vulkan' ? 'Vulkan 1.3' : 'GL 3.2'}</span>
                </div>
                <div className="studio-row">
                  <span>Targets</span>
                  <span className="studio-badge">{project.targets.join(' · ') || 'none'}</span>
                </div>
                <div className="studio-row">
                  <span>Orientation</span>
                  <span className="studio-badge">{project.orientation}</span>
                </div>
                <div className="studio-row">
                  <span>Mesh quality</span>
                  <span className="studio-badge" data-tone="warn">{project.quality}</span>
                </div>
              </div>
              <hr style={{ border: 0, borderTop: '1px solid var(--s-line)', margin: '14px 0' }} />
              <DevicePanel device={device} why={profileWhy} compact />
            </aside>
          </div>
        </main>
      )}

      {view === 'project' && (
        <>
          {projectError && <p className="studio-error" style={{ margin: '12px 20px 0' }}>{projectError}</p>}
          <ProjectSettingsPanel
            value={project}
            onChange={setProject}
            onSave={() => void saveProject()}
            onClose={() => setView('editor')}
            savedAt={savedProject}
          />
          <div className="studio-sheet" style={{ paddingTop: 0 }}>
            <button
              type="button"
              className="studio-button"
              onClick={() => download('project.json', projectDocument(project))}
            >
              Download project.json
            </button>
          </div>
        </>
      )}

      {view === 'editor-settings' && (
        <>
          {editorError && <p className="studio-error" style={{ margin: '12px 20px 0' }}>{editorError}</p>}
          <EditorSettingsPanel
            value={editor}
            onChange={setEditor}
            onSave={() => void saveEditor()}
            onClose={() => setView('editor')}
            direction={direction}
            savedAt={savedEditor}
          />
          <div className="studio-sheet" style={{ paddingTop: 0 }}>
            <button
              type="button"
              className="studio-button"
              onClick={() => download('editor_settings.json', editorDocument(editor))}
            >
              Download editor_settings.json
            </button>
          </div>
        </>
      )}

      {view === 'audio' && <AudioPanel audio={audio} onBack={() => setView('editor')} />}

      <input
        ref={fileInput}
        type="file"
        accept="application/json,.json"
        hidden
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (file) void openFile(file);
          else say('No file chosen.');
        }}
      />

      {notice && (
        <div className="studio-toast" role="status">
          {notice}
        </div>
      )}
    </div>
  );
}

function ViewportCanvas({ onStats }: { onStats: (stats: ViewportStats) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [failure, setFailure] = useState<string | null>(null);

  useEffect(() => {
    const element = canvas.current;
    if (!element) return;
    const viewport = new Viewport(element, onStats);
    if (!viewport.supported) setFailure(viewport.failure || 'this browser did not create a WebGL2 context');
    return () => viewport.dispose();
  }, [onStats]);

  return (
    <>
      <canvas ref={canvas} className="studio-canvas" aria-label="Interactive 3D scene" />
      {failure && (
        <div className="studio-viewport-note">
          <strong>The live viewport is not running</strong>
          <span>{failure}. The dock and settings around it are unaffected.</span>
        </div>
      )}
    </>
  );
}

const PLACEHOLDER_ROWS = [
  { id: 'project.new', title: 'New Project', shortcut: 'Ctrl+N', enabled: true, note: '' },
  { id: 'project.open', title: 'Open Project', shortcut: 'Ctrl+O', enabled: true, note: '' },
  { id: 'project.recent', title: 'Recent Projects', shortcut: '', enabled: false, note: 'No projects opened yet' },
  { id: 'app.settings', title: 'Settings', shortcut: 'Ctrl+,', enabled: true, note: '' },
  { id: 'app.quit', title: 'Quit', shortcut: 'Ctrl+Q', enabled: true, note: '' },
];

function DevicePanel({
  device,
  why,
  compact = false,
}: {
  device: StudioDevice | null;
  why: string;
  compact?: boolean;
}) {
  if (!device) {
    return (
      <section className="studio-device" aria-label="Device specs">
        <h2>Device specs</h2>
        <p className="studio-hint">The core is not loaded, so there is no budget to quote.</p>
      </section>
    );
  }
  const level = device.quality === 'high' ? 3 : device.quality === 'medium' ? 2 : 1;
  return (
    <section className="studio-device" aria-label="Device specs">
      <h2>Device specs{compact ? '' : ' check'}</h2>
      <p className="studio-device-sentence">{device.summary}</p>
      <div className="studio-quality" aria-label={`Mesh quality ${device.quality_title}`}>
        {[1, 2, 3].map((step) => (
          <i key={step} data-on={step <= level} />
        ))}
        <span className="studio-hint">{device.quality_title}</span>
      </div>
      <dl>
        <dt>{device.measured ? 'GPU' : 'Profile'}</dt>
        <dd>
          {device.measured ? device.device : `${device.profile} · ${device.device}`}
        </dd>
        {device.measured && typeof device.frame_ms === 'number' && (
          <>
            <dt>Frame</dt>
            <dd>
              {device.frame_ms.toFixed(1)} ms
              {typeof device.fill_mpps === 'number' ? ` · ${device.fill_mpps.toLocaleString()} MP/s` : ''}
            </dd>
          </>
        )}
        <dt>Triangles</dt>
        <dd>{device.triangles.toLocaleString()} / frame</dd>
        <dt>Models</dt>
        <dd>{device.models} × 100k</dd>
        <dt>RAM</dt>
        <dd>{device.ram_mb.toLocaleString()} MB</dd>
      </dl>
      {why && (
        <p className="studio-hint">
          {device.measured ? 'Measured from ' : 'Assumed from '}
          {why}.
        </p>
      )}
      {device.reasons.length > 0 && (
        <details>
          <summary className="studio-hint" style={{ cursor: 'pointer' }}>
            What stays off
          </summary>
          <ul className="studio-hint" style={{ paddingInlineStart: 18, margin: '6px 0 0' }}>
            {device.reasons.map((reason) => (
              <li key={reason}>{reason}</li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
```

---

## Item 5 + 7 — `engine-shell/studio-main.tsx` (full) and `studio.html` (full)
```tsx
/**
 * Entry point for the Studio shell.
 *
 * The menu and the dock are two screens of one app. The dock mounts on demand
 * and owns a Rust session; leaving it unmounts the viewport, so a stale WebGL
 * context cannot outlive the project.
 */
import { StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { StudioApp } from './ui-kit/studio/StudioApp';
import { EditorShell } from './ui-kit/studio/EditorShell';
import './studio.css';
import './editor.css';

function Shell() {
  const [screen, setScreen] = useState<'menu' | 'editor'>('menu');
  return screen === 'menu' ? (
    <StudioApp onOpenEditor={() => setScreen('editor')} />
  ) : (
    <EditorShell onBack={() => setScreen('menu')} />
  );
}

const container = document.getElementById('studio-root');
if (!container) throw new Error('the studio root element is missing');

createRoot(container).render(
  <StrictMode>
    <Shell />
  </StrictMode>,
);
```

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover, user-scalable=no" />
    <meta name="theme-color" content="#0a0907" />
    <meta name="color-scheme" content="dark" />
    <title>TSBE Studio</title>
      <style>html,body{background:#0a0907;margin:0;overscroll-behavior:none}</style>
  </head>
  <body>
    <div id="studio-root"></div>
    <script type="module" src="./engine-shell/studio-main.tsx"></script>
  </body>
</html>
```

---

## Item 6 — `engine-shell/studio.css` (full, 933 lines)
```css
/*
 * Studio shell styles.
 *
 * Flat ink and cream, one accent, two radii, hairline borders instead of
 * shadows. Layout is a single grid that reflows: the menu is a centred card,
 * the editor is a three-pane dock that becomes two panes at 1100px and one at
 * 760px, so the same document works on a phone in portrait, a phone in
 * landscape, and a desktop.
 */

html,
body {
  margin: 0;
  padding: 0;
}

/* Black and gold, dark only. The blacks are warm (a trace of red in the ink)
   so the gold reads as metal rather than as a highlight on neutral grey. */
:root {
  --s-ink: #0a0907;
  --s-paper: #0b0a08;
  --s-card: #14110d;
  --s-panel: #100e0b;
  --s-raised: #1b1712;
  --s-line: rgba(214, 178, 110, 0.14);
  --s-line-strong: rgba(214, 178, 110, 0.34);
  --s-text: #ece5d8;
  --s-dim: #9d907a;
  --s-accent: #d6b26e;
  --s-accent-strong: #f2d59a;
  --s-accent-soft: rgba(214, 178, 110, 0.12);
  --s-good: #8fbf87;
  --s-bad: #e08c72;
  --s-warn: #e0b56a;
  --s-radius: 10px;
  --s-radius-sm: 6px;
  --s-font: 'Inter', ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, 'Noto Sans', sans-serif;
  --s-display: 'Iowan Old Style', 'Palatino Linotype', Palatino, Georgia, 'Times New Roman', serif;
  --s-mono: ui-monospace, 'SF Mono', 'Cascadia Mono', Menlo, monospace;
  --s-step: 4px;
  --s-shadow: 0 18px 40px rgba(0, 0, 0, 0.55), 0 2px 6px rgba(0, 0, 0, 0.5);
  color-scheme: dark;
}

[data-contrast='high'] {
  --s-line: var(--s-accent);
  --s-line-strong: var(--s-accent-strong);
  --s-dim: var(--s-text);
}

.studio {
  min-height: 100vh;
  background: var(--s-paper);
  color: var(--s-text);
  font-family: var(--s-font);
  font-size: calc(var(--s-font-size, 15) * 1px);
  line-height: 1.5;
  display: flex;
  flex-direction: column;
}

[data-font-size='11'] { --s-font-size: 11; }
[data-font-size='13'] { --s-font-size: 13; }
[data-font-size='15'] { --s-font-size: 15; }
[data-font-size='17'] { --s-font-size: 17; }
[data-font-size='19'] { --s-font-size: 19; }
[data-font-size='22'] { --s-font-size: 22; }

/* Interface scale zooms the whole shell, separate from the type size above. */
.studio {
  zoom: var(--s-zoom, 1);
}

.studio *,
.studio *::before,
.studio *::after {
  box-sizing: border-box;
}

.studio a {
  color: inherit;
}

.studio :focus-visible {
  outline: 2px solid var(--s-accent);
  outline-offset: 2px;
}

/* --------------------------------------------------------------- top bar */

.studio-bar {
  display: flex;
  align-items: center;
  gap: calc(var(--s-step) * 3);
  padding: calc(var(--s-step) * 2.5) calc(var(--s-step) * 5);
  border-bottom: 1px solid var(--s-line);
  background: var(--s-card);
  position: sticky;
  top: 0;
  z-index: 20;
  flex-wrap: wrap;
}

.studio-mark {
  display: inline-flex;
  align-items: center;
  gap: calc(var(--s-step) * 2);
  font-weight: 600;
  letter-spacing: 0.02em;
}

.studio-mark-glyph {
  width: 24px;
  height: 24px;
  display: grid;
  place-items: center;
  background: var(--s-ink);
  color: var(--s-paper);
  border-radius: var(--s-radius-sm);
  font-size: 0.62em;
  letter-spacing: 0.02em;
  font-family: var(--s-mono);
}

.studio-bar-spacer {
  flex: 1;
}

.studio-crumb {
  color: var(--s-dim);
  font-size: 0.85em;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  max-width: 40ch;
}

.studio-badge {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-family: var(--s-mono);
  font-size: 0.7em;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  padding: 2px 6px;
  border: 1px solid var(--s-line-strong);
  border-radius: var(--s-radius-sm);
  color: var(--s-dim);
  white-space: nowrap;
}

.studio-badge[data-tone='good'] { color: var(--s-good); border-color: currentColor; }
.studio-badge[data-tone='bad'] { color: var(--s-bad); border-color: currentColor; }
.studio-badge[data-tone='warn'] { color: var(--s-warn); border-color: currentColor; }

/* -------------------------------------------------------------- controls */

.studio-button {
  font: inherit;
  font-size: 0.9em;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: calc(var(--s-step) * 2) calc(var(--s-step) * 3.5);
  border-radius: var(--s-radius-sm);
  border: 1px solid var(--s-line-strong);
  background: var(--s-card);
  color: var(--s-text);
  cursor: pointer;
  text-align: left;
  transition: border-color 120ms ease, background-color 120ms ease;
}

.studio-button:hover:not(:disabled) {
  border-color: var(--s-ink);
}

.studio-button:disabled {
  color: var(--s-dim);
  border-style: dashed;
  cursor: not-allowed;
}

.studio-button[data-variant='primary'] {
  background: var(--s-ink);
  border-color: var(--s-ink);
  color: var(--s-paper);
}

[data-theme='dark'] .studio-button[data-variant='primary'] {
  background: var(--s-accent);
  border-color: var(--s-accent);
  color: #1b1209;
}

.studio-button[data-variant='primary']:hover:not(:disabled) {
  filter: brightness(1.08);
}

.studio-button[data-variant='quiet'] {
  border-color: transparent;
  background: transparent;
  color: var(--s-dim);
}

.studio-button[data-variant='quiet']:hover:not(:disabled) {
  color: var(--s-text);
  background: var(--s-accent-soft);
}

.studio-button-wide {
  justify-content: flex-start;
  width: 100%;
}

.studio-field {
  display: grid;
  gap: 4px;
  min-width: 0;
}

.studio-field > span {
  font-size: 0.78em;
  color: var(--s-dim);
  letter-spacing: 0.02em;
}

.studio-field input[type='text'],
.studio-field input[type='number'],
.studio-field select,
.studio-field textarea {
  font: inherit;
  font-size: 0.9em;
  width: 100%;
  padding: calc(var(--s-step) * 1.75) calc(var(--s-step) * 2);
  border: 1px solid var(--s-line-strong);
  border-radius: var(--s-radius-sm);
  background: var(--s-paper);
  color: var(--s-text);
}

.studio-field input[type='range'] {
  width: 100%;
  accent-color: var(--s-accent);
}

.studio-field output {
  font-family: var(--s-mono);
  font-size: 0.8em;
  color: var(--s-dim);
}

.studio-check {
  display: flex;
  align-items: center;
  gap: calc(var(--s-step) * 2);
  font-size: 0.9em;
  padding: 3px 0;
}

.studio-check input {
  accent-color: var(--s-accent);
  width: 16px;
  height: 16px;
}

.studio-hint {
  margin: 0;
  color: var(--s-dim);
  font-size: 0.8em;
}

.studio-error {
  margin: 0;
  border-left: 2px solid var(--s-bad);
  padding: 6px 10px;
  color: var(--s-bad);
  font-size: 0.85em;
  background: color-mix(in srgb, var(--s-bad) 8%, transparent);
}

/* ---------------------------------------------------------------- menu */

.studio-menu-wrap {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: clamp(16px, 4vw, 48px);
}

.studio-menu {
  width: min(880px, 100%);
  display: grid;
  grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr);
  gap: clamp(20px, 4vw, 56px);
  align-items: start;
}

.studio-menu-intro h1 {
  margin: 0 0 10px;
  font-size: clamp(1.6rem, 3.4vw, 2.4rem);
  letter-spacing: -0.02em;
  line-height: 1.12;
  font-weight: 600;
}

.studio-menu-intro p {
  margin: 0 0 18px;
  color: var(--s-dim);
  max-width: 46ch;
}

.studio-menu-actions {
  display: grid;
  gap: 8px;
}

.studio-menu-actions .studio-button {
  padding: calc(var(--s-step) * 3) calc(var(--s-step) * 4);
}

.studio-menu-actions kbd {
  margin-left: auto;
  font-family: var(--s-mono);
  font-size: 0.72em;
  color: var(--s-dim);
  border: 1px solid var(--s-line);
  border-bottom-width: 2px;
  border-radius: 3px;
  padding: 1px 5px;
  background: transparent;
}

.studio-button[data-variant='primary'] kbd {
  color: inherit;
  border-color: currentColor;
  opacity: 0.75;
}

.studio-menu-side {
  display: grid;
  gap: 16px;
  align-content: start;
}

.studio-recent {
  border: 1px solid var(--s-line);
  border-radius: var(--s-radius);
  background: var(--s-card);
  overflow: hidden;
}

.studio-recent h2 {
  margin: 0;
  font-size: 0.72em;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: var(--s-dim);
  padding: 10px 14px;
  border-bottom: 1px solid var(--s-line);
}

.studio-recent ul {
  list-style: none;
  margin: 0;
  padding: 4px;
}

.studio-recent li button {
  font: inherit;
  width: 100%;
  text-align: left;
  background: none;
  border: 0;
  border-radius: var(--s-radius-sm);
  padding: 8px 10px;
  cursor: pointer;
  display: grid;
  gap: 2px;
}

.studio-recent li button:hover {
  background: var(--s-accent-soft);
}

.studio-recent .name {
  font-size: 0.92em;
}

.studio-recent .path {
  font-family: var(--s-mono);
  font-size: 0.72em;
  color: var(--s-dim);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.studio-empty {
  padding: 14px;
  color: var(--s-dim);
  font-size: 0.85em;
}

/* --------------------------------------------------------------- device */

.studio-device {
  border: 1px solid var(--s-line-strong);
  border-radius: var(--s-radius);
  background: var(--s-card);
  padding: 14px 16px;
  display: grid;
  gap: 10px;
}

.studio-device h2 {
  margin: 0;
  font-size: 0.72em;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: var(--s-dim);
}

.studio-device-sentence {
  margin: 0;
  font-size: 1.02em;
}

.studio-device dl {
  margin: 0;
  display: grid;
  grid-template-columns: auto 1fr;
  gap: 2px 14px;
  font-size: 0.82em;
}

.studio-device dt { color: var(--s-dim); }
.studio-device dd {
  margin: 0;
  font-family: var(--s-mono);
  font-size: 0.95em;
}

.studio-quality {
  display: inline-flex;
  gap: 4px;
  align-items: center;
}

.studio-quality i {
  width: 8px;
  height: 8px;
  border-radius: 2px;
  background: var(--s-line-strong);
}

.studio-quality i[data-on='true'] { background: var(--s-accent); }

/* --------------------------------------------------------------- editor */

.studio-main {
  flex: 1;
  display: flex;
  flex-direction: column;
  min-height: 0;
}

.studio-tabs {
  display: flex;
  gap: 2px;
  padding: 0 calc(var(--s-step) * 5);
  border-bottom: 1px solid var(--s-line);
  background: var(--s-card);
  overflow-x: auto;
}

.studio-tabs button {
  font: inherit;
  font-size: 0.85em;
  background: none;
  border: 0;
  border-bottom: 2px solid transparent;
  padding: 9px 10px;
  cursor: pointer;
  color: var(--s-dim);
  white-space: nowrap;
}

.studio-tabs button[aria-selected='true'] {
  color: var(--s-text);
  border-bottom-color: var(--s-accent);
}

.studio-dock {
  display: grid;
  grid-template-columns: minmax(180px, 220px) minmax(0, 1fr) minmax(240px, 320px);
  gap: 1px;
  background: var(--s-line);
  border-bottom: 1px solid var(--s-line);
  flex: 1;
  min-height: 0;
}

.studio-pane {
  background: var(--s-paper);
  padding: 14px;
  overflow: auto;
  min-width: 0;
}

.studio-pane h2,
.studio-sheet h2 {
  margin: 0 0 10px;
  font-size: 0.72em;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: var(--s-dim);
  font-weight: 600;
}

.studio-outliner {
  list-style: none;
  margin: 0;
  padding: 0;
  font-size: 0.88em;
}

.studio-outliner li {
  padding: 4px 6px;
  border-radius: var(--s-radius-sm);
  display: flex;
  justify-content: space-between;
  gap: 8px;
}

.studio-outliner li[data-selected='true'] {
  background: var(--s-accent-soft);
  color: var(--s-accent);
}

.studio-outliner li span:last-child {
  font-family: var(--s-mono);
  font-size: 0.78em;
  color: var(--s-dim);
}

.studio-viewport {
  background: var(--s-paper);
  display: grid;
  place-items: center;
  position: relative;
  min-height: 240px;
  overflow: hidden;
}

.studio-grid-ground {
  position: absolute;
  inset: 0;
  background-image:
    linear-gradient(to right, var(--s-line) 1px, transparent 1px),
    linear-gradient(to bottom, var(--s-line) 1px, transparent 1px);
  background-size: 32px 32px;
  opacity: 0.5;
  mask-image: linear-gradient(to bottom, transparent, #000 30%, #000 70%, transparent);
}

.studio-canvas {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  display: block;
  touch-action: none;
  cursor: grab;
  background: transparent;
  z-index: 1;
}

.studio-canvas:active {
  cursor: grabbing;
}

.studio-viewport-stats,
.studio-viewport-hint {
  position: absolute;
  z-index: 2;
  font-family: var(--s-mono);
  font-size: 0.68em;
  color: var(--s-dim);
  background: var(--s-card);
  border: 1px solid var(--s-line);
  border-radius: var(--s-radius-sm);
  padding: 2px 6px;
  pointer-events: none;
}

.studio-viewport-stats {
  top: 10px;
  right: 10px;
}

.studio-viewport-hint {
  bottom: 10px;
  left: 10px;
}

.studio-viewport-note {
  position: relative;
  z-index: 2;
  text-align: center;
  max-width: 34ch;
  padding: 16px;
}

.studio-viewport-note strong {
  display: block;
  font-size: 0.95em;
  margin-bottom: 4px;
}

.studio-viewport-note span {
  font-size: 0.8em;
  color: var(--s-dim);
}

.studio-orientation {
  position: absolute;
  top: 10px;
  left: 10px;
  font-family: var(--s-mono);
  font-size: 0.7em;
  color: var(--s-dim);
  border: 1px solid var(--s-line);
  border-radius: var(--s-radius-sm);
  padding: 2px 6px;
  background: var(--s-card);
}

.studio-rows {
  display: grid;
  gap: 10px;
}

.studio-row {
  display: grid;
  grid-template-columns: minmax(120px, 1fr) minmax(0, 1.2fr);
  gap: 12px;
  align-items: center;
  font-size: 0.88em;
}

.studio-row > span {
  color: var(--s-dim);
}

.studio-sheet {
  padding: 18px calc(var(--s-step) * 5) 40px;
  display: grid;
  gap: 18px;
  max-width: 1100px;
  width: 100%;
  margin: 0 auto;
}

.studio-sheet-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
  gap: 18px;
}

.studio-group {
  border: 1px solid var(--s-line);
  border-radius: var(--s-radius);
  background: var(--s-card);
  padding: 14px 16px;
  display: grid;
  gap: 12px;
  align-content: start;
}

.studio-group h3 {
  margin: 0;
  font-size: 0.78em;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--s-dim);
}

.studio-save {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
  border-top: 1px solid var(--s-line);
  padding-top: 14px;
}

.studio-save code {
  font-family: var(--s-mono);
  font-size: 0.78em;
  color: var(--s-dim);
}

.studio-toast {
  position: fixed;
  left: 50%;
  bottom: 18px;
  transform: translateX(-50%);
  background: var(--s-ink);
  color: var(--s-paper);
  border-radius: var(--s-radius);
  padding: 9px 14px;
  font-size: 0.85em;
  max-width: min(560px, calc(100vw - 24px));
  z-index: 40;
}

[data-theme='dark'] .studio-toast {
  background: var(--s-card);
  color: var(--s-text);
  border: 1px solid var(--s-line-strong);
}

.studio-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 0.85em;
}

.studio-table th,
.studio-table td {
  text-align: left;
  padding: 6px 8px;
  border-bottom: 1px solid var(--s-line);
}

.studio-table th {
  color: var(--s-dim);
  font-weight: 500;
  font-size: 0.9em;
}

.studio-table td:last-child {
  font-family: var(--s-mono);
}

/* ------------------------------------------------------------- reflowing */

/* Landscape phone and small tablet: drop the inspector, keep the outliner. */
@media (max-width: 1100px) {
  .studio-dock {
    grid-template-columns: minmax(160px, 200px) minmax(0, 1fr);
  }
  .studio-dock .studio-pane[data-pane='inspector'] {
    display: none;
  }
}

/* Portrait phone: one column, outliner becomes a strip. */
@media (max-width: 760px) {
  .studio-menu {
    grid-template-columns: minmax(0, 1fr);
  }
  .studio-menu-actions {
    order: 1;
  }
  .studio-menu-side {
    order: 2;
  }
  .studio-dock {
    grid-template-columns: minmax(0, 1fr);
  }
  .studio-dock .studio-pane[data-pane='outliner'] {
    display: none;
  }
  .studio-viewport {
    min-height: 200px;
  }
  .studio-bar {
    padding: 10px 14px;
  }
  .studio-tabs,
  .studio-sheet {
    padding-left: 14px;
    padding-right: 14px;
  }
  .studio-row {
    grid-template-columns: minmax(0, 1fr);
    gap: 2px;
  }
  .studio-crumb {
    display: none;
  }
}

/* Short landscape (phone turned sideways): shrink vertical chrome. */
@media (orientation: landscape) and (max-height: 560px) {
  .studio-bar {
    padding-top: 6px;
    padding-bottom: 6px;
  }
  .studio-tabs button {
    padding-top: 6px;
    padding-bottom: 6px;
  }
  .studio-dock {
    min-height: 0;
  }
  .studio-viewport {
    min-height: 160px;
  }
  .studio-menu-wrap {
    align-items: flex-start;
    padding-top: 20px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .studio *,
  .studio *::before,
  .studio *::after {
    transition: none !important;
    animation: none !important;
  }
}

/* RTL: mirror the padding side on labels that carry an inline start edge. */
[dir='rtl'] .studio-error {
  border-left: 0;
  border-right: 2px solid var(--s-bad);
}

[dir='rtl'] .studio-recent li button,
[dir='rtl'] .studio-button-wide {
  text-align: right;
}

[dir='rtl'] .studio-menu-actions kbd {
  margin-left: 0;
  margin-right: auto;
}

/* ------------------------------------------------------------ audio panel */

.studio-audio-switch {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.studio-audio-switch .studio-button {
  gap: 10px;
}

.studio-audio-count {
  font-family: var(--s-mono);
  font-size: 0.78em;
  color: var(--s-dim);
}

.studio-button[data-variant='primary'] .studio-audio-count {
  color: inherit;
  opacity: 0.75;
}

.studio-audio-chain {
  font-family: var(--s-mono);
  font-size: 0.78em;
}

.studio-audio-tools {
  display: flex;
  align-items: end;
  flex-wrap: wrap;
  gap: 14px;
}

.studio-audio-tools .studio-field {
  min-width: 200px;
  flex: 1;
}

.studio-table-wrap {
  overflow-x: auto;
  border: 1px solid var(--s-line);
  border-radius: var(--s-radius);
  background: var(--s-card);
}

.studio-audio-table {
  min-width: 560px;
}

.studio-audio-table th {
  position: sticky;
  top: 0;
  background: var(--s-card);
  border-bottom: 1px solid var(--s-line-strong);
}

.studio-audio-table td:first-child {
  font-weight: 500;
}

.studio-audio-table td:nth-child(5),
.studio-audio-table td:nth-child(6) {
  font-family: var(--s-mono);
  font-size: 0.92em;
  color: var(--s-dim);
}

.studio-audio-table code {
  font-family: var(--s-mono);
  color: var(--s-text);
}

.studio-audio-id {
  font-family: var(--s-mono);
  font-size: 0.76em;
  color: var(--s-dim);
}

@media (max-width: 760px) {
  .studio-viewport-hint {
    display: none;
  }
  .studio-audio-tools .studio-field {
    min-width: 0;
  }
}
```

---

## Item 3 — label source (Rust excerpt)

`_engine/TSBE/core-rust/crates/tsbe-studio/src/editor.rs:124–202`:

```rust

/// The start screen's five rows. `RecentProjects` is a row with a submenu, not
/// an action, which is why it can be present and disabled at the same time.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum MenuAction {
    NewProject,
    OpenProject,
    RecentProjects,
    Settings,
    Quit,
}

impl MenuAction {
    pub fn all() -> [MenuAction; 5] {
        [
            MenuAction::NewProject,
            MenuAction::OpenProject,
            MenuAction::RecentProjects,
            MenuAction::Settings,
            MenuAction::Quit,
        ]
    }

    pub fn id(self) -> &'static str {
        match self {
            MenuAction::NewProject => "project.new",
            MenuAction::OpenProject => "project.open",
            MenuAction::RecentProjects => "project.recent",
            MenuAction::Settings => "app.settings",
            MenuAction::Quit => "app.quit",
        }
    }

    pub fn title(self) -> &'static str {
        match self {
            MenuAction::NewProject => "New Project",
            MenuAction::OpenProject => "Open Project",
            MenuAction::RecentProjects => "Recent Projects",
            MenuAction::Settings => "Settings",
            MenuAction::Quit => "Quit",
        }
    }

    pub fn shortcut(self) -> &'static str {
        match self {
            MenuAction::NewProject => "Ctrl+N",
            MenuAction::OpenProject => "Ctrl+O",
            MenuAction::RecentProjects => "",
            MenuAction::Settings => "Ctrl+,",
            MenuAction::Quit => "Ctrl+Q",
        }
    }

    /// The one row that has nothing to show until a project has been opened.
    pub fn needs_recent(self) -> bool {
        matches!(self, MenuAction::RecentProjects)
    }
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct MainMenuEntry {
    pub action: MenuAction,
    pub enabled: bool,
    /// Shown when the row is dimmed; empty when enabled.
    pub note: &'static str,
}

/// Build the start screen for a session that has (or has not) seen a project.
pub fn main_menu(has_recent: bool) -> [MainMenuEntry; 5] {
    MenuAction::all().map(|action| {
        let enabled = !action.needs_recent() || has_recent;
        MainMenuEntry {
            action,
            enabled,
            note: if enabled { "" } else { "No projects opened yet" },
        }
    })
}

```

Those strings reach React through `studio_menus_json` → `core-bridge.ts:289` `studioMenus()` → `menuRows` state.
There's no i18n layer; a second copy exists in `PLACEHOLDER_ROWS` only as the pre-wasm fallback.
"Open the editor", "Recent projects", "Device specs check" and the hero paragraph are inline JSX.

## Item 8 — where the device numbers come from

`engine-shell/ui-kit/studio/model.ts:203–219`:

```ts

/**
 * Which device profile to check. The browser reports cores and (on Chromium)
 * `deviceMemory` in GB; neither is a GPU measurement, so the caller labels the
 * result as a profile rather than a reading.
 */
export function inferredProfile(): { profile: 'mobile' | 'low' | 'desktop'; why: string } {
  const nav = navigator as Navigator & { deviceMemory?: number };
  const memory = nav.deviceMemory ?? 0;
  const cores = nav.hardwareConcurrency ?? 0;
  const touch = matchMedia('(pointer: coarse)').matches;
  if (memory && memory <= 3) return { profile: 'low', why: `${memory} GB reported by the browser` };
  if (touch && cores && cores <= 8) {
    return { profile: 'mobile', why: `${cores} cores, coarse pointer` };
  }
  return { profile: 'desktop', why: `${cores || 'unknown'} cores, fine pointer` };
}
```

`profile` + `why` go to `studioDevice(profile)` (wasm `studio_device_json`), which Rust grades in
`tsbe-studio/src/editor.rs::check_device`; that returns the `StudioDevice` object (`core-bridge.ts:105–123`)
holding `triangles`, `models`, `ram_mb`, `quality`, `summary`. A second pass replaces it with a real probe
via `probeGpu()` (`engine-shell/ui-kit/studio/gpu.ts`) → `studioDeviceMeasured()` → `check_measured`.
The "Assumed from …" wording is `DevicePanel`, not the hook.

---

## One thing to know before you refactor

The paged menu should replace the `view === 'menu'` block and extend the `View` union at line 55
(e.g. `'home' | 'projects' | 'settings'`) — but **not** route the Editor tab to `view: 'editor'`,
since that hits the dead placeholder bench at 422–507. The Editor tab should call `enterEditor()`,
which hands off to `EditorShell` via the Shell state in `studio-main.tsx`. If you want Settings to be
one of the pages, move `EditorSettingsPanel` (from `./Panels`) into a page instead of keeping it as
`view: 'editor-settings'`.
