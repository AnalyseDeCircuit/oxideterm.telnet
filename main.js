/**
 * Telnet Client Plugin for OxideTerm
 *
 * Tab-based Telnet client with:
 *   - Quick-connect form (host + port + Enter)
 *   - Recent connections history with online status
 *   - Auto-detection of login prompts (login/username/password)
 *   - Configurable quick-access targets via plugin settings
 *
 * Manifest must declare: contributes.terminalTransports: ["telnet"]
 */

// ═══════════════════════════════════════════════════════════════════════════
// Constants
// ═══════════════════════════════════════════════════════════════════════════

const STORAGE_KEY = 'recent';
const SESSIONS_KEY = 'sessions';
const MAX_RECENT = 12;

/** Regex patterns for login prompt detection */
const LOGIN_PATTERNS = [
  /\blogin[:>]\s*$/im,
  /\busername[:>]\s*$/im,
  /\buser[:>]\s*$/im,
  /\bpassword[:>]\s*$/im,
  /\bpasswd[:>]\s*$/im,
];

/** Sliding window size per session for prompt detection (bytes) */
const PROMPT_WINDOW = 600;

// ═══════════════════════════════════════════════════════════════════════════
// Utilities
// ═══════════════════════════════════════════════════════════════════════════

function parseQuickTargets(raw) {
  if (!raw) return [];
  try {
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
    return Array.isArray(parsed)
      ? parsed.filter((t) => t && typeof t.host === 'string')
      : [];
  } catch {
    return [];
  }
}

function formatRelativeTime(ts) {
  const diff = Date.now() - ts;
  if (diff < 60_000) return 'just now';
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)}m ago`;
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)}h ago`;
  return `${Math.floor(diff / 86_400_000)}d ago`;
}

// ═══════════════════════════════════════════════════════════════════════════
// Plugin Entry
// ═══════════════════════════════════════════════════════════════════════════

let disposeTab = null;
let disposeOutputProcessor = null;

export function activate(ctx) {
  const { React } = window.__OXIDE__;
  const { useState, useCallback, useEffect, useRef, useMemo } = React;
  const h = React.createElement;
  const ui = window.__OXIDE__.ui;
  const icons = window.__OXIDE__.lucideIcons;

  function t(key, params) {
    return ctx.i18n.t(key, params);
  }

  // ═══════════════════════════════════════════════════════════════════════
  // Telnet session tracker (for online status + login detection)
  // ═══════════════════════════════════════════════════════════════════════

  /** Map<sessionId, { host, port, connectedAt }> */
  const activeSessions = new Map();

  /** Per-session sliding buffer for login prompt detection */
  const promptBuffers = new Map();

  function loadSessions() {
    try {
      const raw = ctx.storage.get(SESSIONS_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  }

  function saveSessions() {
    const entries = [];
    for (const [, s] of activeSessions) {
      entries.push(s);
    }
    ctx.storage.set(SESSIONS_KEY, JSON.stringify(entries));
  }

  function trackSession(sessionId, host, port) {
    activeSessions.set(sessionId, { sessionId, host, port, connectedAt: Date.now() });
    promptBuffers.set(sessionId, '');
    saveSessions();
  }

  function untrackSession(sessionId) {
    activeSessions.delete(sessionId);
    promptBuffers.delete(sessionId);
    saveSessions();
  }

  function isSessionActive(host, port) {
    for (const [, s] of activeSessions) {
      if (s.host === host && s.port === port) return true;
    }
    return false;
  }

  // ═══════════════════════════════════════════════════════════════════════
  // Output processor — login prompt detection
  // ═══════════════════════════════════════════════════════════════════════

  disposeOutputProcessor = ctx.terminal.registerOutputProcessor((data, context) => {
    const { sessionId } = context;
    if (!promptBuffers.has(sessionId)) return data;

    // Decode the last PROMPT_WINDOW bytes as text
    const text = new TextDecoder('utf-8', { fatal: false }).decode(data);
    let window = promptBuffers.get(sessionId) + text;
    if (window.length > PROMPT_WINDOW) {
      window = window.slice(-PROMPT_WINDOW);
    }
    promptBuffers.set(sessionId, window);

    // Check against login patterns
    for (const pattern of LOGIN_PATTERNS) {
      if (pattern.test(window)) {
        const session = activeSessions.get(sessionId);
        const host = session ? `${session.host}:${session.port}` : 'telnet';

        ctx.ui.showNotification({
          title: t('panel.loginDetected', { host }),
          body: t('panel.loginBody'),
          severity: 'info',
        });

        // Mark as detected so we don't spam the same prompt
        promptBuffers.set(sessionId, '');
        break;
      }
    }

    return data; // pass-through — never modify terminal output
  });

  // ═══════════════════════════════════════════════════════════════════════
  // Storage helpers for recent connections
  // ═══════════════════════════════════════════════════════════════════════

  function loadRecent() {
    try {
      const raw = ctx.storage.get(STORAGE_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  }

  function saveRecent(entries) {
    const trimmed = entries.slice(0, MAX_RECENT);
    ctx.storage.set(STORAGE_KEY, JSON.stringify(trimmed));
    return trimmed;
  }

  function addRecent(host, port) {
    const entries = loadRecent();
    const existing = entries.findIndex(
      (e) => e.host === host && e.port === port,
    );
    if (existing >= 0) {
      entries.splice(existing, 1);
    }
    entries.unshift({ host, port, timestamp: Date.now() });
    return saveRecent(entries);
  }

  function clearRecent() {
    ctx.storage.remove(STORAGE_KEY);
    return [];
  }

  // ═══════════════════════════════════════════════════════════════════════
  // Components
  // ═══════════════════════════════════════════════════════════════════════

  function RecentList({ entries, onSelect, onClear }) {
    if (!entries || entries.length === 0) {
      return h(ui.EmptyState, {
        icon: icons.Cable,
        title: t('panel.noRecent'),
        description: '',
      });
    }

    return h('div', null,
      h(ui.Separator, null),
      h('div', {
        style: {
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '12px 0 8px 0',
        },
      },
        h(ui.Text, { variant: 'caption' }, t('panel.recent')),
        h(ui.Button, {
          variant: 'ghost',
          size: 'sm',
          onClick: onClear,
        }, t('panel.clearRecent')),
      ),
      h(ui.Stack, { gap: 0 },
        ...entries.map((entry) => {
          const online = isSessionActive(entry.host, entry.port);
          return h(ui.ListItem, {
            key: `${entry.host}:${entry.port}`,
            icon: online ? icons.Wifi : icons.Clock,
            title: `${entry.host}:${entry.port}`,
            subtitle: online ? t('panel.statusActive') : formatRelativeTime(entry.timestamp),
            right: online ? h(ui.Badge, { variant: 'success' }, t('panel.statusActive')) : null,
            onClick: () => onSelect(entry.host, entry.port),
          });
        }),
      ),
    );
  }

  // ═══════════════════════════════════════════════════════════════════════
  // Tab Panel
  // ═══════════════════════════════════════════════════════════════════════

  function TelnetTab() {
    const [host, setHost] = useState('');
    const [port, setPort] = useState('23');
    const [connecting, setConnecting] = useState(false);
    const [error, setError] = useState('');
    const [recent, setRecent] = useState(loadRecent);
    const inputContainerRef = useRef(null);

    // Load quick-access targets from plugin settings
    const quickTargets = useMemo(() => {
      try {
        const raw = ctx.settings.get('quickTargets');
        return parseQuickTargets(raw);
      } catch {
        return [];
      }
    }, []);

    // Focus host input on mount
    useEffect(() => {
      const el = inputContainerRef.current;
      if (el) {
        const input = el.querySelector('input');
        if (input) {
          setTimeout(() => input.focus(), 100);
        }
      }
    }, []);

    // Refresh online status periodically
    const [, setTick] = useState(0);
    useEffect(() => {
      const timer = setInterval(() => setTick((t) => t + 1), 5000);
      return () => clearInterval(timer);
    }, []);

    const handleConnect = useCallback(async () => {
      const trimmedHost = host.trim();
      if (!trimmedHost) {
        setError(t('panel.errorEmptyHost'));
        return;
      }

      const portNum = parseInt(port, 10) || 23;
      setConnecting(true);
      setError('');

      try {
        const result = await ctx.terminal.openTelnet({
          host: trimmedHost,
          port: portNum,
        });
        if (result && result.sessionId) {
          trackSession(result.sessionId, trimmedHost, portNum);
        }
        setRecent(addRecent(trimmedHost, portNum));
        ctx.ui.showToast({
          title: t('toast.connectTitle'),
          description: t('toast.connectDesc', { host: trimmedHost, port: String(portNum) }),
          variant: 'success',
        });
        setHost('');
        setPort('23');
      } catch (err) {
        const msg = err?.message || err?.toString() || t('panel.errorConnect');
        setError(msg);
        ctx.ui.showToast({
          title: t('toast.connectTitle'),
          description: msg,
          variant: 'error',
        });
      } finally {
        setConnecting(false);
      }
    }, [host, port]);

    const handleKeyDown = useCallback((e) => {
      if (e.key === 'Enter') {
        handleConnect();
      }
    }, [handleConnect]);

    const handleSelectRecent = useCallback(async (host, port) => {
      setHost(host);
      setPort(String(port));
      try {
        const result = await ctx.terminal.openTelnet({ host, port });
        if (result && result.sessionId) {
          trackSession(result.sessionId, host, port);
        }
        setRecent(addRecent(host, port));
        ctx.ui.showToast({
          title: t('toast.connectTitle'),
          description: t('toast.connectDesc', { host, port: String(port) }),
          variant: 'success',
        });
      } catch (err) {
        ctx.ui.showToast({
          title: t('toast.connectTitle'),
          description: err?.message || t('panel.errorConnect'),
          variant: 'error',
        });
      }
    }, []);

    const handleClear = useCallback(() => {
      setRecent(clearRecent());
    }, []);

    return h(ui.ScrollView, null,
      // ── Connect Card ──────────────────────────────────────────────
      h(ui.Card, {
        title: t('tab.title'),
        icon: icons.Cable,
        className: 'plugin-telnet-card',
      },
        error && h(ui.Alert, {
          variant: 'error',
          title: error,
        }),

        h(ui.Stack, { gap: 3 },
          // Host
          h('div', { ref: inputContainerRef },
            h(ui.Text, { variant: 'caption' }, t('panel.host')),
            h(ui.Input, {
              value: host,
              onChange: (e) => { setHost(e.target.value); setError(''); },
              onKeyDown: handleKeyDown,
              placeholder: t('panel.hostPlaceholder'),
              disabled: connecting,
            }),
          ),

          // Port
          h('div', null,
            h(ui.Text, { variant: 'caption' }, t('panel.port')),
            h(ui.Input, {
              value: port,
              onChange: (e) => setPort(e.target.value),
              onKeyDown: handleKeyDown,
              placeholder: '23',
              disabled: connecting,
            }),
          ),

          // Quick-access targets (from settings)
          quickTargets.length > 0 && h('div', null,
            h(ui.Text, { variant: 'caption' }, t('panel.quickTargets')),
            h(ui.Stack, { direction: 'horizontal', gap: 2, wrap: true },
              ...quickTargets.map((target) =>
                h(ui.Button, {
                  key: `${target.host}:${target.port || 23}`,
                  variant: 'outline',
                  size: 'sm',
                  disabled: connecting,
                  onClick: () => {
                    setHost(target.host);
                    setPort(String(target.port || 23));
                    setError('');
                  },
                }, target.label || target.host),
              ),
            ),
          ),

          // Connect
          h(ui.Button, {
            variant: 'primary',
            disabled: connecting || !host.trim(),
            onClick: handleConnect,
            style: { width: '100%' },
          },
            connecting
              ? h(ui.Spinner, { size: 'sm', label: t('panel.connecting') })
              : t('panel.connect'),
          ),
        ),
      ),

      // ── Recent Connections Card ───────────────────────────────────
      h(ui.Card, { title: t('panel.recent') },
        h(RecentList, {
          entries: recent,
          onSelect: handleSelectRecent,
          onClear: handleClear,
        }),
      ),
    );
  }

  // ═══════════════════════════════════════════════════════════════════════
  // Registration
  // ═══════════════════════════════════════════════════════════════════════

  disposeTab = ctx.ui.registerTabView('telnet-connect', TelnetTab);

  // Sidebar panel — clicking the Cable icon opens the tab
  ctx.ui.registerSidebarPanel('telnet-sidebar', function TelnetSidebarEntry() {
    const { useEffect: eff } = React;
    eff(() => {
      ctx.ui.openTab('telnet-connect');
    }, []);
    return null;
  });

  // ─── Command palette entry ──────────────────────────────────────────

  ctx.ui.registerCommand('telnet-connect', {
    label: 'Telnet: Quick Connect',
    icon: 'Cable',
    section: 'connections',
  }, () => {
    ctx.ui.openTab('telnet-connect');
  });

  // Restore active session tracking from storage
  for (const s of loadSessions()) {
    if (s.sessionId && s.host) {
      activeSessions.set(s.sessionId, s);
      promptBuffers.set(s.sessionId, '');
    }
  }
}

export function deactivate() {
  if (disposeTab) {
    disposeTab.dispose();
    disposeTab = null;
  }
  if (disposeOutputProcessor) {
    disposeOutputProcessor.dispose();
    disposeOutputProcessor = null;
  }
}
