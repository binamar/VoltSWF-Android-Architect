import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  Check,
  Search,
  Terminal,
  Trash2,
} from 'lucide-react';
import {
  SAMPLE_CONSOLE_LOGS,
  SAMPLE_LIBRARY_ITEMS,
  SAMPLE_SOL_SAVES,
} from '../data/presets';
import {
  ConsoleLogEntry,
  GameLibraryItem,
  GraphicsBackend,
  SolSaveEntry,
} from '../types/project';

export const LibrarySavesView: React.FC = () => {
  const [games, setGames] = useState<GameLibraryItem[]>(SAMPLE_LIBRARY_ITEMS);
  const [saves, setSaves] = useState<SolSaveEntry[]>(SAMPLE_SOL_SAVES);
  const [logs, setLogs] = useState<ConsoleLogEntry[]>(SAMPLE_CONSOLE_LOGS);
  const [search, setSearch] = useState('');
  const [selectedTag, setSelectedTag] = useState<string>('All');
  const [crashActive, setCrashActive] = useState(false);
  const [toast, setToast] = useState<string>('');

  const tags = useMemo(() => {
    const s = new Set<string>(['All']);
    games.forEach((g) => g.tags.forEach((t) => s.add(t)));
    return Array.from(s);
  }, [games]);

  const filteredGames = useMemo(() => {
    const q = search.trim().toLowerCase();
    return games.filter((g) => {
      const tagOk = selectedTag === 'All' || g.tags.includes(selectedTag);
      const qOk =
        !q ||
        g.title.toLowerCase().includes(q) ||
        g.fileName.toLowerCase().includes(q) ||
        g.avmVersion.toLowerCase().includes(q);
      return tagOk && qOk;
    });
  }, [games, search, selectedTag]);

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 2400);
  };

  const toggleBackendOverride = (gameId: string) => {
    const order: GraphicsBackend[] = ['vulkan', 'gles32', 'gles20', 'software'];
    setGames((prev) =>
      prev.map((g) => {
        if (g.id !== gameId) return g;
        const idx = order.indexOf(g.overrideBackend || 'vulkan');
        const next = order[(idx + 1) % order.length];
        return { ...g, hasCustomConfig: true, overrideBackend: next };
      })
    );
    notify('Updated per-game backend override.');
  };

  const triggerSimulatedFault = () => {
    setCrashActive(true);
    setLogs((prev) => [
      ...prev,
      {
        id: `err_${Date.now()}`,
        timestamp: new Date().toTimeString().slice(0, 8),
        level: 'ERROR',
        source: 'CrashTrampoline',
        message: 'Caught SIGSEGV inside :emulator tick_and_render(); siglongjmp restored safe frame loop.',
      },
    ]);
  };

  return (
    <div className="space-y-8 pb-10">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#232b3a] pb-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-100">Library, Saves &amp; Diagnostics Preview</h1>
          <p className="text-sm text-slate-400 mt-1">
            Interactive reference preview of the Android SAF Game Library, per-game config overrides, <code className="text-amber-300 text-xs">.sol</code> manager, and crash-safe ActionScript console.
          </p>
        </div>
        {toast && (
          <div className="text-xs text-emerald-400 flex items-center gap-1.5">
            <Check className="w-3.5 h-3.5" />
            {toast}
          </div>
        )}
      </div>

      {/* 1. Game Library Preview */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 overflow-x-auto">
            {tags.map((t) => (
              <button
                key={t}
                onClick={() => setSelectedTag(t)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  selectedTag === t
                    ? 'bg-[#1f2737] text-amber-400'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-white/[0.04]'
                }`}
              >
                {t}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search titles or filenames..."
              className="w-full pl-8 pr-3 py-1.5 text-xs rounded-md bg-[#111620] border border-[#232b3a] text-slate-200 placeholder:text-slate-500"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredGames.map((game) => (
            <article
              key={game.id}
              className="p-5 rounded-lg border border-[#232b3a] bg-[#111620] flex flex-col justify-between gap-4"
            >
              <div>
                <div className="text-xs text-slate-400 mb-1.5 flex items-center gap-2">
                  <span>{game.format}</span>
                  <span aria-hidden="true">·</span>
                  <span>{game.avmVersion}</span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">{game.sizeMb} MB</span>
                </div>
                <h3 className="text-base font-semibold text-slate-100">{game.title}</h3>
                <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">{game.description}</p>
                <div className="text-[11px] font-mono text-slate-500 mt-2 tabular-nums">
                  {game.fileName} · {game.playTimeMinutes} min played · {game.lastPlayed}
                </div>
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-[#1d2534] gap-2">
                <span className="text-xs text-slate-400 font-mono">
                  Override: {game.overrideBackend ? game.overrideBackend.toUpperCase() : 'GLOBAL'}
                  {game.overrideFpsCap ? ` / ${game.overrideFpsCap} FPS` : ''}
                </span>
                <button
                  onClick={() => toggleBackendOverride(game.id)}
                  className="px-3 py-1.5 text-xs font-medium rounded-md border border-[#323d52] text-slate-200 hover:bg-white/[0.06] whitespace-nowrap cursor-pointer"
                >
                  Cycle Backend
                </button>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* 2. Save State & SharedObject Manager */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold text-slate-100">SharedObject (.sol) &amp; Snapshot Manager</h2>
          <button
            onClick={() => notify('Exported all offline saves to voltswf_saves_backup.zip')}
            className="px-3.5 py-2 text-xs font-medium rounded-md border border-[#323d52] text-slate-200 hover:bg-white/[0.06] flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Archive className="w-3.5 h-3.5" />
            Backup All (.zip)
          </button>
        </div>

        <div className="overflow-x-auto border border-[#232b3a] rounded-lg bg-[#111620]">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-[#232b3a] bg-[#141a26] text-slate-400">
                <th className="py-2.5 px-4 font-medium">Game</th>
                <th className="py-2.5 px-4 font-medium">Object / Slot</th>
                <th className="py-2.5 px-4 font-medium">Type</th>
                <th className="py-2.5 px-4 font-medium text-right">Size</th>
                <th className="py-2.5 px-4 font-medium">Updated</th>
                <th className="py-2.5 px-4 font-medium text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1b2332] text-slate-300 tabular-nums">
              {saves.map((s) => (
                <tr key={s.id} className="hover:bg-white/[0.025]">
                  <td className="py-2.5 px-4 font-medium text-slate-200">{s.gameTitle}</td>
                  <td className="py-2.5 px-4 font-mono text-amber-300/90">{s.objectName}</td>
                  <td className="py-2.5 px-4 text-slate-400">
                    {s.slotType === 'snapshot' ? 'Snapshot (.vsf)' : 'SharedObject (.sol)'}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono">{s.sizeKb.toFixed(1)} KB</td>
                  <td className="py-2.5 px-4 font-mono text-slate-500">{s.updatedAt}</td>
                  <td className="py-2.5 px-4 text-right">
                    <button
                      onClick={() => {
                        setSaves((prev) => prev.filter((item) => item.id !== s.id));
                        notify(`Removed ${s.objectName}`);
                      }}
                      className="text-slate-500 hover:text-red-400 p-1 cursor-pointer"
                      aria-label={`Delete ${s.objectName}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
              {saves.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-6 text-center text-slate-500">
                    All preview save entries cleared.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* 3. Live ActionScript Console & Crash Recovery */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold text-slate-100 flex items-center gap-2">
            <Terminal className="w-4 h-4 text-amber-400" />
            ActionScript Console &amp; Crash Recovery
          </h2>
          <div className="flex items-center gap-2">
            <button
              onClick={triggerSimulatedFault}
              className="px-3 py-1.5 text-xs font-medium rounded-md border border-amber-500/50 text-amber-300 hover:bg-amber-500/10 cursor-pointer whitespace-nowrap"
            >
              Simulate SWF Fault
            </button>
            <button
              onClick={() => {
                setLogs(SAMPLE_CONSOLE_LOGS);
                setCrashActive(false);
              }}
              className="px-3 py-1.5 text-xs font-medium rounded-md border border-[#323d52] text-slate-300 hover:bg-white/[0.05] cursor-pointer whitespace-nowrap"
            >
              Reset Log
            </button>
          </div>
        </div>

        {crashActive && (
          <div className="p-4 rounded-lg border border-amber-500/50 bg-amber-500/10 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 text-xs text-amber-200">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-400" />
              <div>
                <div className="font-semibold">Isolated :emulator Recovery Engaged</div>
                <div className="text-amber-200/80 mt-0.5">
                  The POSIX sigaction guard trapped a native fault without closing the Library UI or corrupting .sol saves.
                </div>
              </div>
            </div>
            <button
              onClick={() => setCrashActive(false)}
              className="px-3 py-1.5 text-xs font-semibold rounded-md bg-amber-600 text-[#0b0e14] cursor-pointer whitespace-nowrap"
            >
              Resume Session
            </button>
          </div>
        )}

        <div className="border border-[#232b3a] rounded-lg bg-[#0d1118] font-mono text-[12px] max-h-64 overflow-y-auto divide-y divide-[#181f2c]">
          {logs.map((entry) => (
            <div key={entry.id} className="px-4 py-2 flex items-start gap-3">
              <span className="text-slate-600 tabular-nums shrink-0">{entry.timestamp}</span>
              <span
                className={`w-12 shrink-0 font-semibold ${
                  entry.level === 'ERROR'
                    ? 'text-red-400'
                    : entry.level === 'WARN'
                    ? 'text-amber-400'
                    : entry.level === 'AVM'
                    ? 'text-sky-400'
                    : 'text-emerald-400'
                }`}
              >
                {entry.level}
              </span>
              <span className="text-slate-500 w-36 truncate shrink-0">{entry.source}</span>
              <span className="text-slate-300">{entry.message}</span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
