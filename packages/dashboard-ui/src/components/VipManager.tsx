import { useCallback, useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";

interface VipContact {
  id: string;
  display_name: string;
  email_address: string | null;
  phone: string | null;
  company: string | null;
  notes: string | null;
  teams_id: string | null;
  created_at: string;
  updated_at: string;
}

interface FormData {
  display_name: string;
  email_address: string;
  phone: string;
  company: string;
  notes: string;
}

const EMPTY_FORM: FormData = {
  display_name: "",
  email_address: "",
  phone: "",
  company: "",
  notes: "",
};

export function VipManager({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [contacts, setContacts] = useState<VipContact[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<VipContact | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<FormData>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<Partial<FormData>>({});

  const fetchContacts = useCallback(async () => {
    try {
      const res = await fetch("/api/vip-contacts");
      if (res.ok) setContacts(await res.json());
    } catch {
      // API unavailable
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (open) {
      fetchContacts();
    }
  }, [open, fetchContacts]);

  if (!open) return null;

  function validate(data: FormData): Partial<FormData> {
    const errs: Partial<FormData> = {};
    if (!data.display_name.trim()) errs.display_name = "Name is required";
    if (data.email_address && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email_address)) {
      errs.email_address = "Invalid email";
    }
    return errs;
  }

  function openNew() {
    setEditing(null);
    setForm(EMPTY_FORM);
    setErrors({});
    setShowForm(true);
  }

  function openEdit(contact: VipContact) {
    setEditing(contact);
    setForm({
      display_name: contact.display_name,
      email_address: contact.email_address ?? "",
      phone: contact.phone ?? "",
      company: contact.company ?? "",
      notes: contact.notes ?? "",
    });
    setErrors({});
    setShowForm(true);
  }

  async function handleSave() {
    const errs = validate(form);
    if (Object.keys(errs).length > 0) {
      setErrors(errs);
      return;
    }

    setSaving(true);
    const payload = {
      display_name: form.display_name.trim(),
      email_address: form.email_address.trim() || undefined,
      phone: form.phone.trim() || null,
      company: form.company.trim() || null,
      notes: form.notes.trim() || null,
    };

    const url = editing ? `/api/vip-contacts/${editing.id}` : "/api/vip-contacts";
    const method = editing ? "PATCH" : "POST";

    const res = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    if (res.ok) {
      setShowForm(false);
      setEditing(null);
      setForm(EMPTY_FORM);
      fetchContacts();
    }
    setSaving(false);
  }

  async function handleDelete(id: string) {
    const res = await fetch(`/api/vip-contacts/${id}`, { method: "DELETE" });
    if (res.ok) {
      setContacts((prev) => prev.filter((c) => c.id !== id));
      if (editing?.id === id) {
        setShowForm(false);
        setEditing(null);
      }
    }
  }

  function setField(key: keyof FormData, value: string) {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (errors[key]) setErrors((prev) => ({ ...prev, [key]: undefined }));
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 lg:items-center" onClick={onClose}>
      <div
        className="w-full rounded-t-2xl border bg-white shadow-lg animate-in slide-in-from-bottom lg:mx-4 lg:max-w-lg lg:rounded-lg lg:rounded-t-lg"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Drag handle (mobile) */}
        <div className="flex justify-center pt-2 lg:hidden">
          <div className="h-1 w-8 rounded-full bg-gray-300" />
        </div>

        {/* Header */}
        <div className="flex items-center justify-between border-b px-4 py-3 lg:px-5 lg:py-4">
          <div className="flex items-center gap-2">
            <span className="text-lg">⭐</span>
            <h2 className="text-base font-semibold text-gray-900">VIP Contacts</h2>
            <Badge variant="secondary" className="text-xs">{contacts.length}</Badge>
          </div>
          <button onClick={onClose} className="rounded-md p-1 text-gray-400 hover:text-gray-600 text-lg leading-none">&times;</button>
        </div>

        {/* Body */}
        <div className="max-h-[70vh] overflow-y-auto overscroll-contain px-4 py-4 lg:max-h-[60vh] lg:px-5">
          {showForm ? (
            <div className="space-y-3">
              <h3 className="text-sm font-medium text-gray-700">
                {editing ? "Edit Contact" : "New VIP Contact"}
              </h3>
              <FormField label="Name *" value={form.display_name} error={errors.display_name}
                onChange={(v) => setField("display_name", v)} />
              <FormField label="Email" value={form.email_address} error={errors.email_address}
                onChange={(v) => setField("email_address", v)} type="email" />
              <FormField label="Phone" value={form.phone}
                onChange={(v) => setField("phone", v)} />
              <FormField label="Company" value={form.company}
                onChange={(v) => setField("company", v)} />
              <FormField label="Notes" value={form.notes}
                onChange={(v) => setField("notes", v)} />
              <div className="flex gap-2 pt-1">
                <button
                  onClick={handleSave}
                  disabled={saving}
                  className="rounded-md bg-gray-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-gray-800 disabled:opacity-50"
                >
                  {saving ? "Saving..." : editing ? "Update" : "Add Contact"}
                </button>
                <button
                  onClick={() => { setShowForm(false); setEditing(null); }}
                  className="rounded-md px-3 py-1.5 text-xs font-medium text-gray-500 hover:bg-gray-100"
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : loading ? (
            <p className="py-6 text-center text-sm text-gray-400">Loading...</p>
          ) : contacts.length === 0 ? (
            <div className="flex flex-col items-center py-8 text-center text-gray-400">
              <span className="mb-2 text-2xl">⭐</span>
              <p className="text-sm">No VIP contacts yet</p>
              <p className="text-xs">Add contacts to flag important messages in your inbox</p>
            </div>
          ) : (
            <ul className="space-y-1">
              {contacts.map((c) => (
                <li
                  key={c.id}
                  className="group flex items-center gap-3 rounded-md px-2 py-2 hover:bg-gray-50"
                >
                  <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full bg-amber-100 text-sm font-medium text-amber-700">
                    {c.display_name.charAt(0).toUpperCase()}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="text-sm font-medium text-gray-900">{c.display_name}</span>
                      {c.company && (
                        <span className="text-xs text-gray-400">({c.company})</span>
                      )}
                    </div>
                    <div className="flex gap-3 text-xs text-gray-500">
                      {c.email_address && <span>{c.email_address}</span>}
                      {c.phone && <span>{c.phone}</span>}
                    </div>
                    {c.notes && (
                      <p className="truncate text-xs text-gray-400">{c.notes}</p>
                    )}
                  </div>
                  <div className="flex gap-1 transition-opacity lg:opacity-0 lg:group-hover:opacity-100">
                    <button
                      onClick={() => openEdit(c)}
                      className="rounded px-1.5 py-0.5 text-xs text-gray-500 hover:bg-gray-200"
                    >
                      Edit
                    </button>
                    <button
                      onClick={() => handleDelete(c.id)}
                      className="rounded px-1.5 py-0.5 text-xs text-red-500 hover:bg-red-50"
                    >
                      Delete
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Footer */}
        {!showForm && (
          <div className="border-t px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] lg:px-5">
            <button
              onClick={openNew}
              className="w-full rounded-md bg-gray-900 px-3 py-2.5 text-sm font-medium text-white hover:bg-gray-800 lg:w-auto lg:py-1.5 lg:text-xs"
            >
              + Add VIP Contact
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

function FormField({
  label,
  value,
  error,
  onChange,
  type = "text",
}: {
  label: string;
  value: string;
  error?: string;
  onChange: (v: string) => void;
  type?: string;
}) {
  return (
    <div>
      <label className="mb-1 block text-xs font-medium text-gray-600">{label}</label>
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={`w-full rounded-md border px-2.5 py-1.5 text-sm outline-none transition-colors focus:border-gray-400 ${
          error ? "border-red-300" : "border-gray-200"
        }`}
      />
      {error && <p className="mt-0.5 text-xs text-red-500">{error}</p>}
    </div>
  );
}
