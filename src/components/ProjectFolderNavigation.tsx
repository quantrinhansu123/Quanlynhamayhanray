import { useEffect, useState } from 'react';
import { File, Folder } from 'lucide-react';
import { PROJECT_FOLDERS, type ProjectFolderEntry } from '../projectFolders';

function folderHref(parts: string[]) {
  return `/?${new URLSearchParams({ folder: parts.join('/') })}`;
}

export function ProjectFolderNavigation() {
  const folder = new URLSearchParams(window.location.search).get('folder');
  const parts = folder?.split('/') ?? [];
  const [entries, setEntries] = useState<ProjectFolderEntry[]>();
  const [error, setError] = useState(false);

  useEffect(() => {
    if (!folder) return;

    const controller = new AbortController();
    fetch(`/api/project-folder?${new URLSearchParams({ folder })}`, { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error();
        return response.json() as Promise<ProjectFolderEntry[]>;
      })
      .then(setEntries)
      .catch(() => {
        if (!controller.signal.aborted) setError(true);
      });

    return () => controller.abort();
  }, [folder]);

  return (
    <section className="no-print mb-6 rounded-xl border border-slate-200 bg-white p-4">
      <h2 className="mb-2 text-sm font-semibold text-slate-900">Thư mục dự án</h2>
      <nav aria-label="Thư mục dự án" className="flex flex-wrap gap-2">
        {PROJECT_FOLDERS.map((name) => (
          <a
            key={name}
            href={folderHref([name])}
            aria-current={parts[0] === name ? 'true' : undefined}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs text-slate-700 hover:bg-slate-50 aria-[current=true]:border-blue-200 aria-[current=true]:bg-blue-50 aria-[current=true]:text-blue-800"
          >
            <Folder className="h-4 w-4" aria-hidden="true" />
            {name}
          </a>
        ))}
      </nav>
      {folder && (
        <div className="mt-4 border-t border-slate-200 pt-3">
          <nav aria-label="Đường dẫn thư mục" className="flex flex-wrap gap-2 text-sm">
            <a href="/" className="text-blue-700 hover:underline">Tổng quan</a>
            {parts.map((part, index) => (
              <span key={index} className="flex gap-2">
                <span aria-hidden="true">/</span>
                {index === parts.length - 1 ? (
                  <span aria-current="page" className="font-mono">{part}</span>
                ) : (
                  <a href={folderHref(parts.slice(0, index + 1))} className="font-mono text-blue-700 hover:underline">{part}</a>
                )}
              </span>
            ))}
          </nav>
          {!entries && <p role="status" className="mt-3 text-sm text-slate-600">{error ? 'Không thể mở thư mục.' : 'Đang tải thư mục…'}</p>}
          {entries?.length === 0 && <p className="mt-3 text-sm text-slate-600">Thư mục trống.</p>}
          {!!entries?.length && (
            <ul className="mt-3 divide-y divide-slate-100">
              {entries.map(({ name, isDirectory }) => (
                <li key={name} className="flex items-center gap-2 py-2 font-mono text-sm text-slate-700">
                  {isDirectory ? (
                    <a href={folderHref([...parts, name])} className="inline-flex items-center gap-2 text-blue-700 hover:underline">
                      <Folder className="h-4 w-4" aria-hidden="true" />
                      {name}
                    </a>
                  ) : (
                    <>
                      <File className="h-4 w-4" aria-hidden="true" />
                      {name}
                    </>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
