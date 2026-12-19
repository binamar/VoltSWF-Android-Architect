/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useMemo, useState } from 'react';
import { Download, Menu, X } from 'lucide-react';
import { ArchitectureView } from './components/ArchitectureView';
import { BuildGuideView } from './components/BuildGuideView';
import { ControlStudioView } from './components/ControlStudioView';
import { EngineConfiguratorView } from './components/EngineConfiguratorView';
import { LibrarySavesView } from './components/LibrarySavesView';
import { SourceExplorerView } from './components/SourceExplorerView';
import { buildAndroidProjectFiles } from './data/androidProject';
import {
  DEFAULT_CONTROL_PROFILES,
  DEFAULT_PROJECT_METADATA,
  ENGINE_PRESETS,
} from './data/presets';
import {
  ControlProfile,
  EngineConfig,
  ProjectFileCategory,
  ProjectMetadata,
} from './types/project';
import { downloadProjectZip } from './utils/zipExporter';

type TabId =
  | 'architecture'
  | 'source'
  | 'engine'
  | 'controls'
  | 'library'
  | 'build';

const NAV_ITEMS: { id: TabId; label: string }[] = [
  { id: 'architecture', label: 'Architecture' },
  { id: 'source', label: 'Source Code' },
  { id: 'engine', label: 'Engine' },
  { id: 'controls', label: 'Controls' },
  { id: 'library', label: 'Library' },
  { id: 'build', label: 'Build Guide' },
];

const STORAGE_KEYS = {
  meta: 'voltswf_meta_v1',
  engine: 'voltswf_engine_v1',
  controls: 'voltswf_controls_v1',
};

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export default function App() {
  const [activeTab, setActiveTab] = useState<TabId>('architecture');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [meta, setMeta] = useState<ProjectMetadata>(() =>
    loadJson(STORAGE_KEYS.meta, DEFAULT_PROJECT_METADATA)
  );
  const [engineConfig, setEngineConfig] = useState<EngineConfig>(() =>
    loadJson(STORAGE_KEYS.engine, ENGINE_PRESETS.max_performance)
  );
  const [controlProfiles, setControlProfiles] = useState<ControlProfile[]>(() =>
    loadJson(STORAGE_KEYS.controls, DEFAULT_CONTROL_PROFILES)
  );

  const [selectedCategory, setSelectedCategory] = useState<ProjectFileCategory | 'all'>('all');
  const [selectedFilePath, setSelectedFilePath] = useState<string>('native/src/lib.rs');
  const [isZipping, setIsZipping] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.meta, JSON.stringify(meta));
    } catch {
      // ignore quota errors
    }
  }, [meta]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.engine, JSON.stringify(engineConfig));
    } catch {
      // ignore quota errors
    }
  }, [engineConfig]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.controls, JSON.stringify(controlProfiles));
    } catch {
      // ignore quota errors
    }
  }, [controlProfiles]);

  const projectFiles = useMemo(
    () => buildAndroidProjectFiles(meta, engineConfig, controlProfiles),
    [meta, engineConfig, controlProfiles]
  );

  const handleDownloadZip = async () => {
    setIsZipping(true);
    try {
      const slug = meta.appName.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'voltswf';
      await downloadProjectZip(projectFiles, `${slug}-android-native-project.zip`);
    } finally {
      setIsZipping(false);
    }
  };

  const handleJumpToCategory = (cat: ProjectFileCategory) => {
    setSelectedCategory(cat);
    const first = projectFiles.find((f) => f.category === cat);
    if (first) setSelectedFilePath(first.path);
    setActiveTab('source');
  };

  const selectTab = (id: TabId) => {
    setActiveTab(id);
    setMobileMenuOpen(false);
  };

  return (
    <div className="min-h-screen bg-[#0b0e14] text-[#e6eaf2] flex flex-col">
      {/* Clean 3-zone top navigation bar */}
      <header className="sticky top-0 z-30 h-16 px-4 sm:px-6 lg:px-8 border-b border-[#232b3a] bg-[#0b0e14]/95 backdrop-blur-sm flex items-center justify-between gap-8">
        {/* Zone 1: Single-line Brand Wordmark */}
        <button
          onClick={() => selectTab('architecture')}
          className="text-lg font-bold tracking-tight text-slate-100 whitespace-nowrap shrink-0 cursor-pointer font-[var(--font-display)]"
        >
          VoltSWF
        </button>

        {/* Zone 2: Single-line text navigation links */}
        <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
          {NAV_ITEMS.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => selectTab(item.id)}
                className={`py-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer border-b-2 ${
                  active
                    ? 'text-amber-400 border-amber-500'
                    : 'text-slate-400 border-transparent hover:text-slate-100'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single Primary Action */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            onClick={handleDownloadZip}
            disabled={isZipping}
            className="hidden sm:inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-md bg-amber-600 text-[#0b0e14] hover:bg-amber-500 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
          >
            <Download className="w-3.5 h-3.5" />
            {isZipping ? 'Packaging...' : 'Download APK Src'}
          </button>

          <button
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="md:hidden p-2 rounded-md border border-[#232b3a] text-slate-300 hover:bg-white/[0.05] cursor-pointer"
            aria-label="Toggle navigation menu"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </header>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="md:hidden border-b border-[#232b3a] bg-[#111620] px-4 py-3 flex flex-col gap-1">
          {NAV_ITEMS.map((item) => (
            <button
              key={item.id}
              onClick={() => selectTab(item.id)}
              className={`text-left px-3 py-2 text-sm rounded-md cursor-pointer ${
                activeTab === item.id
                  ? 'bg-[#1f2737] text-amber-400 font-medium'
                  : 'text-slate-300 hover:bg-white/[0.04]'
              }`}
            >
              {item.label}
            </button>
          ))}
          <button
            onClick={handleDownloadZip}
            disabled={isZipping}
            className="mt-2 px-4 py-2.5 text-xs font-semibold rounded-md bg-amber-600 text-[#0b0e14] flex items-center justify-center gap-2 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            {isZipping ? 'Packaging...' : 'Download Android Project (.zip)'}
          </button>
        </div>
      )}

      {/* Main Content Container */}
      <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 pt-6">
        {activeTab === 'architecture' && (
          <ArchitectureView
            meta={meta}
            files={projectFiles}
            onJumpToCategory={handleJumpToCategory}
            onDownloadZip={handleDownloadZip}
            isZipping={isZipping}
          />
        )}

        {activeTab === 'source' && (
          <SourceExplorerView
            files={projectFiles}
            selectedCategory={selectedCategory}
            onSelectCategory={setSelectedCategory}
            selectedFilePath={selectedFilePath}
            onSelectFilePath={setSelectedFilePath}
            onDownloadZip={handleDownloadZip}
            isZipping={isZipping}
          />
        )}

        {activeTab === 'engine' && (
          <EngineConfiguratorView
            config={engineConfig}
            onChange={setEngineConfig}
          />
        )}

        {activeTab === 'controls' && (
          <ControlStudioView
            profiles={controlProfiles}
            onChangeProfiles={setControlProfiles}
            engineConfig={engineConfig}
          />
        )}

        {activeTab === 'library' && <LibrarySavesView />}

        {activeTab === 'build' && (
          <BuildGuideView
            meta={meta}
            onChangeMeta={setMeta}
            onDownloadZip={handleDownloadZip}
            isZipping={isZipping}
          />
        )}
      </main>
    </div>
  );
}
