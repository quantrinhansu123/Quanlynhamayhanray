import type { ComponentPropsWithoutRef } from 'react';
import { Plus } from 'lucide-react';

export function AddNewButton({ children = 'Thêm mới', ...props }: ComponentPropsWithoutRef<'button'>) {
  return (
    <button
      type="button"
      className="inline-flex shrink-0 items-center gap-1.5 rounded-md bg-blue-700 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
      {...props}
    >
      <Plus className="h-4 w-4" aria-hidden="true" />
      {children}
    </button>
  );
}
