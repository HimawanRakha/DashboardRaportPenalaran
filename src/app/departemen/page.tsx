"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, useData } from "@/lib/client/api";
import type { Department, Staff, Template } from "@/lib/types";
import { resolveTemplate } from "@/lib/util";
import { Badge, Empty, ErrorBox, Loading, Modal, PageHeader, toast } from "@/components/ui";

export default function DepartmentsPage() {
  const router = useRouter();
  const { data, error, loading } = useData(async () => {
    const [departments, staff, templates] = await Promise.all([
      api.list<Department>("departments"),
      api.list<Staff>("staff", { active: true }),
      api.list<Template>("templates"),
    ]);
    return { departments: departments.sort((a, b) => a.sort - b.sort), staff, templates };
  });
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [label, setLabel] = useState("");
  const [templateId, setTemplateId] = useState("");

  return (
    <>
      <PageHeader
        title="Departemen & Staff"
        desc="Atur template raport, atribut keahlian, dan daftar staff tiap departemen."
        actions={<button className="btn-primary" onClick={() => setOpen(true)}>+ Departemen</button>}
      />
      {loading && !data ? (
        <Loading />
      ) : error ? (
        <ErrorBox>{error}</ErrorBox>
      ) : !data?.departments.length ? (
        <Empty>Belum ada departemen.</Empty>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {data.departments.map((d) => {
            const t = resolveTemplate(d.template_id, data.templates);
            const n = data.staff.filter((s) => s.department_id === d.id).length;
            return (
              <Link key={d.id} href={`/departemen/${d.id}`} className="card p-5 transition hover:border-brand-300 hover:shadow-md">
                <div className="font-semibold">{d.name}</div>
                <div className="text-xs text-zinc-500">Label di raport: {d.label}</div>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  <Badge>{n} staff</Badge>
                  <Badge tone={t ? "brand" : "red"}>{t ? t.name + (d.template_id === t.id ? "" : " (default)") : "Belum ada template"}</Badge>
                  <Badge tone={d.attributes.length ? "zinc" : "amber"}>{d.attributes.length} atribut keahlian</Badge>
                </div>
              </Link>
            );
          })}
        </div>
      )}
      <Modal open={open} onClose={() => setOpen(false)} title="Departemen baru">
        <form
          className="space-y-4"
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              const d = await api.create<Department>("departments", {
                name: name.trim(),
                label: (label.trim() || name.trim()).toUpperCase(),
                template_id: templateId || null,
                sort: (data?.departments.length ?? 0) + 1,
              });
              router.push(`/departemen/${d.id}`);
            } catch (err) {
              toast((err as Error).message, "err");
            }
          }}
        >
          <div>
            <label className="label">Nama departemen / biro</label>
            <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Personalia" required autoFocus />
          </div>
          <div>
            <label className="label">Label di raport (opsional)</label>
            <input className="input" value={label} onChange={(e) => setLabel(e.target.value)} placeholder={name.toUpperCase() || "PERSONALIA"} />
          </div>
          <div>
            <label className="label">Template raport</label>
            <select className="input" value={templateId} onChange={(e) => setTemplateId(e.target.value)}>
              <option value="">— pilih nanti —</option>
              {data?.templates.map((t) => (
                <option key={t.id} value={t.id}>{t.name}</option>
              ))}
            </select>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" className="btn-secondary" onClick={() => setOpen(false)}>Batal</button>
            <button className="btn-primary" disabled={!name.trim()}>Buat</button>
          </div>
        </form>
      </Modal>
    </>
  );
}
