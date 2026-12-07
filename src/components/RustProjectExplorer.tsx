import React, { useEffect, useState } from 'react';
import { Check, Copy, Download, FileCode2, FolderTree, Terminal } from 'lucide-react';
import type { RustProjectFile } from '../types/rail';

export const RustProjectExplorer: React.FC = () => {
  const [files, setFiles] = useState<RustProjectFile[]>([]);
  const [totalLines, setTotalLines] = useState(0);
  const [selectedPath, setSelectedPath] = useState<string>('Cargo.toml');
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    fetch('/api/rust-project/files')
      .then((res) => res.json())
      .then((data: { files: RustProjectFile[]; totalLines: number }) => {
        setFiles(data.files || []);
        setTotalLines(data.totalLines || 0);
        if (data.files?.length > 0) {
          const defaultFile =
            data.files.find((f) => f.path === 'src/domain/stack_math.rs') ?? data.files[0];
          setSelectedPath(defaultFile.path);
        }
      })
      .finally(() => setLoading(false));
  }, []);

  const currentFile = files.find((f) => f.path === selectedPath) ?? files[0];

  function handleCopy() {
    if (!currentFile) return;
    navigator.clipboard.writeText(currentFile.content);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  return (
    <div className="space-y-6">
      {/* Header giới thiệu dự án Rust & nút tải ZIP */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Mã nguồn Dự án Rust — <span className="font-mono">rust-rail-welding</span>
          </h2>
          <p className="text-xs text-slate-600 mt-1 tabular-nums">
            Axum 0.8 · Tokio · SQLx (SQLite) · Serde · Đầy đủ 6 phân hệ & unit tests ·{' '}
            {files.length} tệp tin ({totalLines.toLocaleString('vi-VN')} dòng mã)
          </p>
        </div>

        <a
          href="/api/rust-project/download-zip"
          download="rust-rail-welding.zip"
          className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-md transition-colors whitespace-nowrap shrink-0"
        >
          <Download className="w-4 h-4" />
          Tải toàn bộ dự án Rust (.zip)
        </a>
      </div>

      {/* Hướng dẫn lệnh Cargo */}
      <div className="bg-slate-950 text-slate-200 rounded-lg p-4 font-mono text-xs flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <Terminal className="w-4 h-4 text-amber-400 shrink-0" />
          <span>
            <span className="text-slate-400">$</span> unzip rust-rail-welding.zip && cd rust-rail-welding &&{' '}
            <span className="text-emerald-400">cargo test</span> &&{' '}
            <span className="text-sky-400">cargo run</span>
          </span>
        </div>
        <span className="text-slate-400">Rust Edition 2021 · SQLite Auto-Migration</span>
      </div>

      {/* Trình duyệt mã nguồn 2 cột */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-0 bg-white border border-slate-200 rounded-lg overflow-hidden">
        {/* Cây thư mục */}
        <aside className="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-slate-200 bg-slate-50/70">
          <div className="px-4 py-3 border-b border-slate-200 flex items-center gap-2 text-xs font-semibold text-slate-700">
            <FolderTree className="w-4 h-4" />
            Cấu trúc workspace Rust
          </div>
          {loading ? (
            <div className="p-4 text-xs text-slate-500">Đang tải danh sách tệp...</div>
          ) : (
            <div className="divide-y divide-slate-100 max-h-[600px] overflow-y-auto">
              {files.map((file) => {
                const active = currentFile?.path === file.path;
                return (
                  <button
                    key={file.path}
                    type="button"
                    onClick={() => setSelectedPath(file.path)}
                    className={`w-full text-left px-4 py-2.5 flex items-center justify-between gap-2 transition-colors ${
                      active ? 'bg-blue-50 text-blue-800 font-semibold' : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2 min-w-0">
                      <FileCode2 className="w-3.5 h-3.5 shrink-0 opacity-70" />
                      <span className="text-xs font-mono truncate">{file.path}</span>
                    </span>
                    <span className="text-[11px] font-mono text-slate-400 tabular-nums shrink-0">
                      {file.lines}L
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </aside>

        {/* Nội dung mã nguồn */}
        <div className="lg:col-span-8 flex flex-col min-w-0">
          <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-3 bg-white">
            <div className="min-w-0">
              <p className="text-xs font-mono font-semibold text-slate-900 truncate">
                rust-rail-welding/{currentFile?.path ?? ''}
              </p>
              <p className="text-[11px] text-slate-500 font-mono tabular-nums">
                {currentFile ? `${currentFile.lines} dòng · ${currentFile.bytes.toLocaleString('vi-VN')} bytes` : ''}
              </p>
            </div>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Đã sao chép' : 'Sao chép mã'}
            </button>
          </div>

          <div className="bg-slate-950 text-slate-100 p-4 overflow-auto max-h-[600px] font-mono text-xs leading-relaxed">
            {currentFile ? (
              <pre className="m-0">
                {currentFile.content.split('\n').map((line, idx) => (
                  <div key={idx} className="table-row">
                    <span className="table-cell pr-4 text-right select-none text-slate-600 tabular-nums w-9">
                      {idx + 1}
                    </span>
                    <span className="table-cell whitespace-pre">{line}</span>
                  </div>
                ))}
              </pre>
            ) : (
              <p className="text-slate-400">Không có nội dung tệp.</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
