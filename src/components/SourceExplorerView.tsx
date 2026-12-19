import React, { useMemo, useState } from 'react';
import { Check, Copy, Download, FileCode2, FolderOpen, Search } from 'lucide-react';
import { ProjectFile, ProjectFileCategory } from '../types/project';
import { copyToClipboard, downloadSingleFile } from '../utils/zipExporter';
import { SyntaxCodeViewer } from './SyntaxCodeViewer';

interface SourceExplorerViewProps {
  files: ProjectFile[];
  selectedCategory: ProjectFileCategory | 'all';
  onSelectCategory: (cat: ProjectFileCategory | 'all') => void;
  selectedFilePath: string;
  onSelectFilePath: (path: string) => void;
  onDownloadZip: () => void;
  isZipping: boolean;
}

const CATEGORY_LABELS: Record<ProjectFileCategory | 'all', string> = {
  all: 'All Files',
  'build-config': 'Gradle & Build',
  'manifest-res': 'Manifest & Res',
  'rust-core': 'Rust Core',
  'cpp-jni': 'C++20 JNI / Oboe',
  'kotlin-core': 'Kotlin Core',
  'kotlin-ui': 'Compose UI',
  'assets-scripts': 'Assets & Scripts',
};

export const SourceExplorerView: React.FC<SourceExplorerViewProps> = ({
  files,
  selectedCategory,
  onSelectCategory,
  selectedFilePath,
  onSelectFilePath,
  onDownloadZip,
  isZipping,
}) => {
  const [search, setSearch] = useState('');
  const [copied, setCopied] = useState(false);

  const filteredFiles = useMemo(() => {
    const q = search.trim().toLowerCase();
    return files.filter((f) => {
      const catOk = selectedCategory === 'all' || f.category === selectedCategory;
      const qOk =
        !q ||
        f.path.toLowerCase().includes(q) ||
        f.summary.toLowerCase().includes(q) ||
        f.language.toLowerCase().includes(q);
      return catOk && qOk;
    });
  }, [files, selectedCategory, search]);

  const activeFile = useMemo(() => {
    return (
      filteredFiles.find((f) => f.path === selectedFilePath) ||
      files.find((f) => f.path === selectedFilePath) ||
      filteredFiles[0] ||
      files[0]
    );
  }, [files, filteredFiles, selectedFilePath]);

  const handleCopy = async () => {
    if (!activeFile) return;
    const ok = await copyToClipboard(activeFile.content);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }
  };

  return (
    <div className="flex flex-col h-[calc(100vh-88px)] min-h-[640px] gap-4">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#232b3a]">
        <div className="flex items-center gap-1 overflow-x-auto pb-1 sm:pb-0">
          {(Object.keys(CATEGORY_LABELS) as (ProjectFileCategory | 'all')[]).map((cat) => {
            const active = selectedCategory === cat;
            return (
              <button
                key={cat}
                onClick={() => onSelectCategory(cat)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-[#1f2737] text-amber-400'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-white/[0.04]'
                }`}
              >
                {CATEGORY_LABELS[cat]}
              </button>
            );
          })}
        </div>

        <button
          onClick={onDownloadZip}
          disabled={isZipping}
          className="px-4 py-2 text-xs font-semibold rounded-md bg-amber-600 text-[#0b0e14] hover:bg-amber-500 transition-colors flex items-center gap-2 whitespace-nowrap shrink-0 disabled:opacity-60 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" />
          {isZipping ? 'Packaging...' : `Download ZIP (${files.length} files)`}
        </button>
      </div>

      {/* Split Explorer */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 border border-[#232b3a] rounded-lg overflow-hidden bg-[#111620]">
        {/* File list */}
        <aside className="lg:col-span-4 xl:col-span-3 border-b lg:border-b-0 lg:border-r border-[#232b3a] flex flex-col min-h-[220px] lg:min-h-0">
          <div className="p-3 border-b border-[#232b3a]">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter source files..."
                className="w-full pl-8 pr-3 py-1.5 text-xs rounded-md bg-[#0b0e14] border border-[#232b3a] text-slate-200 placeholder:text-slate-500 focus:border-amber-500"
              />
            </div>
            <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500 tabular-nums">
              <span>{filteredFiles.length} visible</span>
              <span>{files.length} total files</span>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-[#1a2130]">
            {filteredFiles.map((file) => {
              const isSelected = activeFile?.path === file.path;
              const shortName = file.path.split('/').pop() || file.path;
              const dirName = file.path.includes('/')
                ? file.path.slice(0, file.path.lastIndexOf('/'))
                : 'root';
              return (
                <button
                  key={file.path}
                  onClick={() => onSelectFilePath(file.path)}
                  className={`w-full text-left px-3 py-2.5 transition-colors flex flex-col gap-0.5 cursor-pointer ${
                    isSelected
                      ? 'bg-[#1a2333] text-amber-300'
                      : 'text-slate-300 hover:bg-white/[0.03]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-mono font-medium truncate flex items-center gap-1.5">
                      <FileCode2 className="w-3.5 h-3.5 shrink-0 opacity-70" />
                      {shortName}
                    </span>
                    <span className="text-[11px] text-slate-500 uppercase shrink-0">
                      {file.language}
                    </span>
                  </div>
                  <span className="text-[11px] text-slate-500 truncate pl-5">{dirName}</span>
                </button>
              );
            })}

            {filteredFiles.length === 0 && (
              <div className="p-6 text-center text-xs text-slate-500">
                <FolderOpen className="w-6 h-6 mx-auto mb-2 opacity-50" />
                No files match that filter.
              </div>
            )}
          </div>
        </aside>

        {/* Code Viewer */}
        <section className="lg:col-span-8 xl:col-span-9 flex flex-col min-h-0">
          {activeFile && (
            <>
              <div className="px-4 py-3 border-b border-[#232b3a] bg-[#141a26] flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-xs font-mono text-slate-100 truncate">
                    {activeFile.path}
                  </div>
                  <div className="text-xs text-slate-400 mt-0.5 truncate">
                    {activeFile.summary} · {activeFile.content.split('\n').length} lines
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={handleCopy}
                    className="px-3 py-1.5 text-xs font-medium rounded-md border border-[#323d52] text-slate-200 hover:bg-white/[0.06] transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                  >
                    {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    {copied ? 'Copied' : 'Copy'}
                  </button>
                  <button
                    onClick={() => downloadSingleFile(activeFile)}
                    className="px-3 py-1.5 text-xs font-medium rounded-md border border-[#323d52] text-slate-200 hover:bg-white/[0.06] transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Save File
                  </button>
                </div>
              </div>
              <div className="flex-1 min-h-0 overflow-auto">
                <SyntaxCodeViewer code={activeFile.content} language={activeFile.language} />
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
};
