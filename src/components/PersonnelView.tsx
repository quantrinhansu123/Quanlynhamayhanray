import { useState, type FormEvent } from 'react';
import { Plus } from 'lucide-react';
import type { PersonnelInput, PersonnelRecord } from '../types/rail';

interface PersonnelViewProps {
  projectName: string;
  personnel: PersonnelRecord[];
  onAdd: (person: PersonnelInput) => Promise<void>;
}

const EMPTY_FORM: PersonnelInput = { employeeCode: '', fullName: '', role: '' };

const FIELDS = [
  { key: 'employeeCode', label: 'Mã nhân sự', maxLength: 30 },
  { key: 'fullName', label: 'Họ và tên', maxLength: 120 },
  { key: 'role', label: 'Chức vụ', maxLength: 100 },
] as const;

export function PersonnelView({ projectName, personnel, onAdd }: PersonnelViewProps) {
  const [form, setForm] = useState(EMPTY_FORM);
  const [adding, setAdding] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  function closeForm() {
    setAdding(false);
    setForm(EMPTY_FORM);
    setError('');
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setError('');
    try {
      await onAdd(form);
      closeForm();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể lưu nhân sự.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <section aria-labelledby="personnel-title" className="rounded-lg border border-slate-200 bg-white p-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
        <div>
          <h2 id="personnel-title" className="text-sm font-semibold text-slate-900">Danh sách nhân sự</h2>
          <p className="mt-1 text-xs text-slate-500">{projectName} · {personnel.length} người</p>
        </div>
        <button
          type="button"
          aria-expanded={adding}
          disabled={saving}
          onClick={() => adding ? closeForm() : setAdding(true)}
          className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
        >
          <Plus className="h-4 w-4" /> {adding ? 'Đóng form' : 'Thêm mới'}
        </button>
      </div>

      {adding && (
        <form onSubmit={handleSubmit} className="mt-4 space-y-3 rounded-md border border-slate-200 bg-slate-50 p-4">
          <div className="grid gap-3 sm:grid-cols-3">
            {FIELDS.map(({ key, label, maxLength }) => (
              <label key={key} className="text-xs font-medium text-slate-700">
                {label}
                <input
                  required
                  maxLength={maxLength}
                  value={form[key]}
                  disabled={saving}
                  onChange={(event) => setForm({ ...form, [key]: event.target.value })}
                  className="mt-1 block w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
                />
              </label>
            ))}
          </div>
          {error && <p role="alert" className="text-xs font-medium text-red-700">{error}</p>}
          <button
            type="submit"
            disabled={saving}
            className="rounded-md bg-blue-700 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
          >
            {saving ? 'Đang lưu...' : 'Lưu nhân sự'}
          </button>
        </form>
      )}

      <div className="mt-3 overflow-x-auto">
        <table role="table" className="responsive-table w-full border-collapse text-left text-xs">
          <thead role="rowgroup" className="border-b border-slate-200 text-slate-500">
            <tr role="row">
              {FIELDS.map(({ key, label }) => (
                <th role="columnheader" key={key} scope="col" className="py-2 pr-3 font-medium">{label}</th>
              ))}
            </tr>
          </thead>
          <tbody role="rowgroup" className="divide-y divide-slate-100 text-slate-800">
            {personnel.length === 0 && (
              <tr role="row"><td colSpan={3} className="py-3 text-slate-500">Dự án chưa có nhân sự.</td></tr>
            )}
            {personnel.map((person) => (
              <tr role="row" key={person.id} className="hover:bg-slate-50">
                <td role="cell" data-label="M? nh?n vi?n" className="py-3 pr-3 font-mono font-semibold">{person.employeeCode}</td>
                <td role="cell" data-label="H? v? t?n" className="py-3 pr-3">{person.fullName}</td>
                <td role="cell" data-label="Vai tr?" className="py-3 pr-3">{person.role}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
