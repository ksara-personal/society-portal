"use client";

import { useState, useEffect, useRef } from "react";
import { useSession } from "next-auth/react";
import { getPaymentsPageData, createPayment, updatePayment, deletePayment, generateBulkPayments } from "@/actions/payments";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { toast } from "@/components/ui/use-toast";
import { Plus, Pencil, Trash2, Download } from "lucide-react";
import { useFlatsForWing } from "@/hooks/use-wings";

export default function PaymentsPage() {
  const [payments, setPayments] = useState<any[]>([]);
  const [quarters, setQuarters] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [filters, setFilters] = useState({ quarterId: "", wing: "", flatNo: "", status: "", collectedById: "" });
  const [editing, setEditing] = useState<any>(null);
  const [open, setOpen] = useState(false);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [selectedWing, setSelectedWing] = useState("");
  const [selectedFlats, setSelectedFlats] = useState<string[]>([]);
  const [selectedQuarterId, setSelectedQuarterId] = useState("");
  const [paymentTypes, setPaymentTypes] = useState<any[]>([]);
  const [admins, setAdmins] = useState<any[]>([]);
  const [formWing, setFormWing] = useState("");
  const [formFlatNo, setFormFlatNo] = useState("");
  const [formPaymentTypeId, setFormPaymentTypeId] = useState("");
  const [formTransferredToId, setFormTransferredToId] = useState("");
  const { data: session } = useSession();
  // Wings arrive with the page payload rather than via their own request.
  const [wings, setWings] = useState<string[]>([]);
  const formFlats = useFlatsForWing(formWing);

  const maintenanceTypeId = paymentTypes.find((t) => t.slug === "maintenance" || t.name === "Maintenance")?.id;
  const internalTransferTypeId = paymentTypes.find((t) => t.slug === "internal-transfer")?.id;
  // Untyped/legacy records and the Maintenance type itself require a wing/flat; other types don't.
  const isMaintenancePayment = !formPaymentTypeId || formPaymentTypeId === maintenanceTypeId;
  const isInternalTransfer = !!internalTransferTypeId && formPaymentTypeId === internalTransferTypeId;

  // One request covers the list plus every dropdown's options. `servedKey`
  // holds the filter/page combination currently on screen: on first load the
  // server resolves the current quarter and writes it into `filters`, and
  // without this guard that state change would refetch identical data.
  const servedKey = useRef<string | null>(null);
  const requestKey = (p: number, f: typeof filters) => JSON.stringify({ page: p, ...f });

  useEffect(() => {
    const key = requestKey(page, filters);
    if (servedKey.current === key) return;
    load(key);
  }, [page, filters]);

  async function load(key?: string) {
    const firstLoad = servedKey.current === null;
    const res = await getPaymentsPageData({
      ...filters,
      page,
      limit: 20,
      useCurrentQuarterIfUnset: firstLoad,
    });

    setQuarters(res.quarters);
    setPaymentTypes(res.paymentTypes);
    setAdmins(res.admins);
    setWings(res.wings);
    setPayments(res.payments.items);
    setTotal(res.payments.total);

    if (firstLoad && res.appliedQuarterId) {
      const resolved = { ...filters, quarterId: res.appliedQuarterId };
      // Record the key the resolved filters will produce before applying them,
      // so the effect recognises this data as already served.
      servedKey.current = requestKey(page, resolved);
      setSelectedQuarterId(res.appliedQuarterId);
      setFilters(resolved);
    } else {
      if (firstLoad && res.quarters.length > 0) setSelectedQuarterId(res.quarters[0].id);
      servedKey.current = key ?? requestKey(page, filters);
    }
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    form.set("wing", isMaintenancePayment ? formWing : "");
    form.set("flatNo", isMaintenancePayment ? formFlatNo : "");
    form.set("transferredToId", isInternalTransfer ? formTransferredToId : "");
    const res = editing
      ? await updatePayment(editing.id, form)
      : await createPayment(form);

    if ("error" in res) {
      toast({ title: "Error", description: res.error, variant: "destructive" });
      return;
    }
    toast({ title: editing ? "Payment updated" : "Payment created" });
    setOpen(false);
    setEditing(null);
    load();
  }

  async function handleDelete(id: string) {
    if (!confirm("Delete this payment record?")) return;
    const res = await deletePayment(id);
    if ("error" in res) {
      toast({ title: "Error", description: res.error, variant: "destructive" });
      return;
    }
    toast({ title: "Deleted" });
    load();
  }

  async function handleBulk(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    form.set("flatNos", JSON.stringify(selectedFlats));
    const res = await generateBulkPayments(form);
    if ("error" in res) {
      toast({ title: "Error", description: res.error, variant: "destructive" });
      return;
    }
    toast({ title: `Generated ${res.count} payments` });
    setBulkOpen(false);
    setSelectedFlats([]);
    load();
  }

  const flats = useFlatsForWing(selectedWing);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Payments</h1>
        <div className="flex gap-2">
          <Dialog open={bulkOpen} onOpenChange={setBulkOpen}>
            <DialogTrigger asChild>
              <Button variant="outline"><Download className="mr-2 h-4 w-4" />Bulk Generate</Button>
            </DialogTrigger>
            <DialogContent className="max-w-lg">
              <DialogHeader><DialogTitle>Bulk Generate Payments</DialogTitle></DialogHeader>
              <form onSubmit={handleBulk} className="space-y-4">
                <div>
                  <Label>Quarter</Label>
                  <Select name="quarterId" required value={selectedQuarterId} onValueChange={setSelectedQuarterId}>
                    <SelectTrigger><SelectValue placeholder="Select quarter" /></SelectTrigger>
                    <SelectContent>
                      {quarters.map(q => <SelectItem key={q.id} value={q.id}>{q.name}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label>Amount (₹)</Label>
                  <Input
                    name="amount"
                    type="number"
                    step="0.01"
                    defaultValue={selectedQuarterId ? String(quarters.find(q => q.id === selectedQuarterId)?.defaultAmount ?? "") : ""}
                    placeholder="Uses quarter default if left blank"
                  />
                </div>
                <div>
                  <Label>Wing (optional)</Label>
                  <Select onValueChange={v => { setSelectedWing(v); setSelectedFlats([]); }}>
                    <SelectTrigger><SelectValue placeholder="All wings or select one" /></SelectTrigger>
                    <SelectContent>
                      {wings.map(w => <SelectItem key={w} value={w}>{w}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                {selectedWing && (
                  <div>
                    <Label>Flats</Label>
                    <div className="grid grid-cols-5 gap-2 max-h-48 overflow-y-auto border rounded-md p-2">
                      {flats.map(f => (
                        <label key={f} className="flex items-center space-x-1 text-sm">
                          <input
                            type="checkbox"
                            checked={selectedFlats.includes(f)}
                            onChange={e => {
                              setSelectedFlats(prev => e.target.checked ? [...prev, f] : prev.filter(x => x !== f));
                            }}
                          />
                          <span>{f}</span>
                        </label>
                      ))}
                    </div>
                    <div className="flex gap-2 mt-2">
                      <Button type="button" variant="outline" size="sm" onClick={() => setSelectedFlats(flats)}>Select All</Button>
                      <Button type="button" variant="outline" size="sm" onClick={() => setSelectedFlats([])}>Clear</Button>
                    </div>
                  </div>
                )}
                <Button type="submit" className="w-full" disabled={selectedFlats.length === 0}>
                  Generate {selectedFlats.length > 0 && `(${selectedFlats.length})`}
                </Button>
              </form>
            </DialogContent>
          </Dialog>

          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button onClick={() => { setEditing(null); setFormWing(""); setFormFlatNo(""); setFormPaymentTypeId(maintenanceTypeId ?? ""); setFormTransferredToId(""); }}><Plus className="mr-2 h-4 w-4" />Add Payment</Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader><DialogTitle>{editing ? "Edit Payment" : "New Payment"}</DialogTitle></DialogHeader>
              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <Label>Quarter</Label>
                  <Select name="quarterId" defaultValue={editing?.quarterId} value={editing?.quarterId ?? selectedQuarterId} onValueChange={(value) => setSelectedQuarterId(value)}>
                    <SelectTrigger><SelectValue placeholder="Select quarter" /></SelectTrigger>
                    <SelectContent>
                      {quarters.map(q => <SelectItem key={q.id} value={q.id}>{q.name}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label>Payment Type</Label>
                  <Select name="paymentTypeId" value={formPaymentTypeId} onValueChange={setFormPaymentTypeId}>
                    <SelectTrigger><SelectValue placeholder="Select payment type" /></SelectTrigger>
                    <SelectContent>
                      {paymentTypes.map((type) => (
                        <SelectItem key={type.id} value={type.id}>{type.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                {isMaintenancePayment && (
                  <div className="grid grid-cols-2 gap-4">
                    <div><Label>Wing</Label>
                      <Select value={formWing} onValueChange={(v) => { setFormWing(v); setFormFlatNo(""); }}>
                        <SelectTrigger><SelectValue placeholder="Select wing" /></SelectTrigger>
                        <SelectContent>{wings.map(w => <SelectItem key={w} value={w}>{w}</SelectItem>)}</SelectContent>
                      </Select>
                    </div>
                    <div><Label>Flat No</Label>
                      <Select value={formFlatNo} onValueChange={setFormFlatNo} disabled={!formWing}>
                        <SelectTrigger><SelectValue placeholder={formWing ? "Select flat" : "Select wing first"} /></SelectTrigger>
                        <SelectContent>{formFlats.map(f => <SelectItem key={f} value={f}>{f}</SelectItem>)}</SelectContent>
                      </Select>
                    </div>
                  </div>
                )}
                <div>
                  <Label>Amount (₹)</Label>
                  <Input
                    name="amount"
                    type="number"
                    step="0.01"
                    defaultValue={editing?.amount ?? (selectedQuarterId ? String(quarters.find(q => q.id === selectedQuarterId)?.defaultAmount ?? "") : "")}
                    placeholder="Uses quarter default if left blank"
                  />
                </div>
                <div>
                  <Label>Status</Label>
                  <Select name="status" defaultValue={editing?.status ?? "PAID"}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="PENDING">Pending</SelectItem>
                      <SelectItem value="PAID">Paid</SelectItem>
                      <SelectItem value="PARTIAL">Partial</SelectItem>
                      <SelectItem value="OVERDUE">Overdue</SelectItem>
                      <SelectItem value="WAIVED">Waived</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                {editing && (
                  <>
                    <div><Label>Paid Date</Label><Input name="paidAt" type="date" defaultValue={editing?.paidAt?.split("T")[0]} /></div>
                    <div><Label>Payment Method</Label><Input name="paymentMethod" defaultValue={editing?.paymentMethod} /></div>
                    <div><Label>Transaction ID</Label><Input name="transactionId" defaultValue={editing?.transactionId} /></div>
                  </>
                )}
                <div>
                  <Label>{isInternalTransfer ? "Paid By" : "Collected By"}</Label>
                  <Select name="collectedById" defaultValue={editing?.collectedById ?? session?.user?.id}>
                    <SelectTrigger><SelectValue placeholder="Select admin" /></SelectTrigger>
                    <SelectContent>
                      {admins.map((a) => <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                {isInternalTransfer && (
                  <div>
                    <Label>Transferred To</Label>
                    <Select value={formTransferredToId} onValueChange={setFormTransferredToId}>
                      <SelectTrigger><SelectValue placeholder="Select admin" /></SelectTrigger>
                      <SelectContent>
                        {admins.map((a) => <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                )}
                <div><Label>Notes</Label><Input name="notes" defaultValue={editing?.notes} /></div>
                <Button type="submit" className="w-full">{editing ? "Update" : "Create"}</Button>
              </form>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <Select value={filters.quarterId} onValueChange={v => setFilters(p => ({ ...p, quarterId: v }))}>
          <SelectTrigger className="w-[180px]"><SelectValue placeholder="All quarters" /></SelectTrigger>
          <SelectContent>{quarters.map(q => <SelectItem key={q.id} value={q.id}>{q.name}</SelectItem>)}</SelectContent>
        </Select>
        <Select onValueChange={v => setFilters(p => ({ ...p, wing: v }))}>
          <SelectTrigger className="w-[120px]"><SelectValue placeholder="All wings" /></SelectTrigger>
        <SelectContent>{wings.map(w => <SelectItem key={w} value={w}>{w}</SelectItem>)}</SelectContent>
        </Select>
        <Input placeholder="Flat No" className="w-[120px]" onChange={e => setFilters(p => ({ ...p, flatNo: e.target.value }))} />
        <Select onValueChange={v => setFilters(p => ({ ...p, status: v }))}>
          <SelectTrigger className="w-[140px]"><SelectValue placeholder="All statuses" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="PENDING">Pending</SelectItem>
            <SelectItem value="PAID">Paid</SelectItem>
            <SelectItem value="PARTIAL">Partial</SelectItem>
            <SelectItem value="OVERDUE">Overdue</SelectItem>
            <SelectItem value="WAIVED">Waived</SelectItem>
          </SelectContent>
        </Select>
        <Select value={filters.collectedById || "ALL"} onValueChange={v => { setPage(1); setFilters(p => ({ ...p, collectedById: v === "ALL" ? "" : v })); }}>
          <SelectTrigger className="w-[160px]"><SelectValue placeholder="Collected by" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">Collected by</SelectItem>
            {admins.map(a => <SelectItem key={a.id} value={a.id}>{a.name ?? a.email}</SelectItem>)}
          </SelectContent>
        </Select>
        <div className="mb-4 rounded-lg bg-muted/50 border divide-y">
          <div className="flex items-center justify-between px-4 py-2.5"> 
            <span className="text-sm font-semibold align-right">Total Amount: {payments.reduce((sum, e) => sum + Number(e.amount), 0)}</span>
          </div>
        </div>
      </div>

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Quarter</TableHead>
            <TableHead>Flat</TableHead>
            <TableHead>Amount</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>Type</TableHead>
            <TableHead>Collected By</TableHead>
            <TableHead>Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {payments.map((p) => (
            <TableRow key={p.id}>
              <TableCell>{p.quarter.name}</TableCell>
              <TableCell>{p.wing && p.flatNo ? `${p.wing}-${p.flatNo}` : "—"}</TableCell>
              <TableCell>₹{Number(p.amount).toLocaleString("en-IN", { minimumFractionDigits: 2 })}</TableCell>
              <TableCell>
                <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${
                  p.status === "PAID" ? "bg-green-100 text-green-800" :
                  p.status === "PARTIAL" ? "bg-amber-100 text-amber-800" :
                  p.status === "OVERDUE" ? "bg-red-100 text-red-800" :
                  p.status === "WAIVED" ? "bg-gray-100 text-gray-800" :
                  "bg-yellow-100 text-yellow-800"
                }`}>
                  {p.status}
                </span>
              </TableCell>
              <TableCell>{p.paymentType?.name ?? "—"}</TableCell>
              <TableCell>
                {p.collectedBy?.name ?? "—"}
                {p.transferredTo?.name && <span className="text-muted-foreground"> → {p.transferredTo.name}</span>}
              </TableCell>
              <TableCell>
                <div className="flex gap-2">
                  <Button variant="ghost" size="icon" onClick={() => { setEditing(p); setFormWing(p.wing ?? ""); setFormFlatNo(p.flatNo ?? ""); setFormPaymentTypeId(p.paymentTypeId ?? maintenanceTypeId ?? ""); setFormTransferredToId(p.transferredToId ?? ""); setOpen(true); }}><Pencil className="h-4 w-4" /></Button>
                  <Button variant="ghost" size="icon" onClick={() => handleDelete(p.id)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                </div>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>

      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">Total: {total}</p>
        <div className="flex gap-2">
          <Button variant="outline" disabled={page === 1} onClick={() => setPage(p => p - 1)}>Previous</Button>
          <Button variant="outline" disabled={payments.length < 20} onClick={() => setPage(p => p + 1)}>Next</Button>
        </div>
      </div>
    </div>
  );
}