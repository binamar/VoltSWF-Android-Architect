import React from 'react';
import { ProjectFile } from '../types/project';

interface SyntaxCodeViewerProps {
  code: string;
  language: ProjectFile['language'];
}

const KEYWORD_SET = new Set([
  'package', 'import', 'class', 'data', 'object', 'interface', 'fun', 'val', 'var',
  'return', 'if', 'else', 'when', 'for', 'while', 'in', 'true', 'false', 'null',
  'override', 'private', 'public', 'companion', 'external', 'lateinit', 'suspend',
  'pub', 'fn', 'let', 'mut', 'struct', 'enum', 'impl', 'match', 'use', 'mod',
  'unsafe', 'extern', 'async', 'await', 'where', 'const', 'static', 'ref', 'self', 'Self',
  'namespace', 'inline', 'void', 'int', 'float', 'double', 'bool', 'char', 'auto',
  'template', 'typename', 'include', 'pragma', 'ifdef', 'else', 'endif', 'define',
  'plugins', 'android', 'dependencies', 'defaultConfig', 'buildTypes', 'release', 'debug',
  'set', 'echo', 'export', 'fi', 'done', 'then', 'do', 'case', 'esac', 'exit',
]);

function renderLineTokens(line: string, language: ProjectFile['language']): React.ReactNode {
  const trimmed = line.trimStart();

  // Comments
  if (
    trimmed.startsWith('//') ||
    trimmed.startsWith('/*') ||
    trimmed.startsWith('*') ||
    (trimmed.startsWith('#') && language !== 'markdown' && language !== 'cpp') ||
    trimmed.startsWith('<!--')
  ) {
    return <span className="text-slate-500">{line}</span>;
  }

  // XML / HTML simple highlight
  if (language === 'xml') {
    const parts = line.split(/(<[^>]+>)/g);
    return parts.map((part, idx) => {
      if (part.startsWith('<') && part.endsWith('>')) {
        return (
          <span key={idx} className="text-amber-300/90">
            {part}
          </span>
        );
      }
      return <span key={idx} className="text-slate-200">{part}</span>;
    });
  }

  // JSON highlight
  if (language === 'json') {
    const m = line.match(/^(\s*)("[^"]+")(\s*:\s*)(.*)$/);
    if (m) {
      return (
        <>
          <span>{m[1]}</span>
          <span className="text-amber-300/90">{m[2]}</span>
          <span className="text-slate-400">{m[3]}</span>
          <span className={m[4].startsWith('"') ? 'text-emerald-300/90' : 'text-sky-300/90'}>
            {m[4]}
          </span>
        </>
      );
    }
    return <span className="text-slate-300">{line}</span>;
  }

  // Generic safe tokenizer for Kotlin, Rust, C++, Gradle, Bash, TOML
  const tokens = line.split(/("(?:\\.|[^"\\])*"|[A-Za-z_][A-Za-z0-9_]*|\b\d+(?:\.\d+)?f?\b)/g);
  return tokens.map((tok, i) => {
    if (!tok) return null;
    if (tok.startsWith('"') && tok.endsWith('"')) {
      return <span key={i} className="text-emerald-300/90">{tok}</span>;
    }
    if (/^\d+(?:\.\d+)?f?$/.test(tok)) {
      return <span key={i} className="text-sky-300/90">{tok}</span>;
    }
    if (KEYWORD_SET.has(tok)) {
      return <span key={i} className="text-amber-400">{tok}</span>;
    }
    if (/^[A-Z][A-Za-z0-9_]*$/.test(tok)) {
      return <span key={i} className="text-slate-100 font-medium">{tok}</span>;
    }
    return <span key={i} className="text-slate-300">{tok}</span>;
  });
}

export const SyntaxCodeViewer: React.FC<SyntaxCodeViewerProps> = ({ code, language }) => {
  const lines = code.split('\n');
  return (
    <div className="overflow-auto bg-[#0d1118] text-[12.5px] leading-[1.6] font-mono tabular-nums select-text">
      <table className="w-full border-collapse">
        <tbody>
          {lines.map((line, idx) => (
            <tr key={idx} className="hover:bg-white/[0.025]">
              <td className="w-12 select-none px-3 py-0 text-right align-top text-slate-600 border-r border-[#1e2636]">
                {idx + 1}
              </td>
              <td className="px-4 py-0 whitespace-pre">{renderLineTokens(line, language)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};
