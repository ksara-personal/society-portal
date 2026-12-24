"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { toast } from "@/components/ui/use-toast";
import { Pencil, Plus, Trash2, Upload } from "lucide-react";
import {
  createExpenseItem,
  deleteExpenseItem,
  updateExpenseItem,
  getExpenseItems,
  getExpenseItemsPageData,
  importExpenseItems,
  type ExpenseImportRow,
  type ExpenseImportRowResult,
} from "@/actions/expense-master";
import { parseCsv } from "@/lib/utils";

interface ExpenseItemsAdminClientProps {
  currentUserId: string;
  isAdmin: boolean;
}

export default function ExpenseItemsAdminClient({ currentUserId, isAdmin }: ExpenseItemsAdminClientProps) {
  const [items, setItems] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [types, setTypes] = useState<any[]>([]);
  const [quarters, setQuarters] = useState<any[]>([]);
  const [admins, setAdmins] = useState<any[]>([]);
  // "" means "not resolved yet" — the initial fetch below applies the current
  // quarter once it resolves. Distinct from "ALL", which the user can still
  // pick explicitly from the quarter select.
  const [selectedQuarterId, setSelectedQuarterId] = useState<string>("");
  const [selectedAdminId, setSelectedAdminId] = useState<string>("ALL");
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editingItem, setEditingItem] = useState<any | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importResults, setImportResults] = useState<ExpenseImportRowResult[] | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Single request for everything the page needs. On mount the server
  // resolves the current quarter and returns the item list already scoped to
  // it, instead of the page fetching every expense item first and refetching
  // once the quarter arrives a moment later.
  useEffect(() => {
    (async () => {
      const res = await getExpenseItemsPageData({ useCurrentQuarterIfUnset: true });
      setQuarters(res.quarters);
      setCategories(res.categories);
      setTypes(res.types);
      setAdmins(res.admins);
      setItems(res.items);
      setSelectedQuarterId(res.appliedQuarterId);
    })();
  }, []);

  const pageTitle = useMemo(() => {
    if (selectedQuarterId === "ALL" || selectedQuarterId === "") return "All Expenses";
    const quarter = quarters.find((q) => q.id === selectedQuarterId);
    return quarter ? `${quarter.name} Expenses` : "All Expenses";
  }, [selectedQuarterId, quarters]);

  async function load() {
    const itemsRes = await getExpenseItems(itemsFilter());
    setItems(itemsRes);
  }

  function itemsFilter() {
    return selectedQuarterId && selectedQuarterId !== "ALL" ? { quarterId: selectedQuarterId } : undefined;
  }

  async function handleQuarterChange(id: string) {
    setSelectedQuarterId(id);
    const itemsRes = await getExpenseItems(id !== "ALL" ? { quarterId: id } : undefined);
    setItems(itemsRes);
  }

  const filteredItems = useMemo(
    () => (selectedAdminId === "ALL" ? items : items.filter((i) => i.createdBy?.id === selectedAdminId || i.createdById === selectedAdminId)),
    [items, selectedAdminId]
  );

  const categoryTotals = useMemo(() => {
    const totals = new Map<string, number>();
    for (const item of filteredItems) {
      const name = item.expenseCategory?.name ?? "Uncategorized";
      totals.set(name, (totals.get(name) ?? 0) + Number(item.amount));
    }
    return Array.from(totals.entries()).sort((a, b) => b[1] - a[1]);
  }, [filteredItems]);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSaving(true);
    const form = new FormData(e.currentTarget);
    const result = editingItem ? await updateExpenseItem(editingItem.id, form) : await createExpenseItem(form);
    if ("error" in result) {
      toast({ title: "Error", description: result.error, variant: "destructive" });
    } else {
      toast({ title: editingItem ? "Expense item updated" : "Expense item created" });
      setEditingItem(null);
      setOpen(false);
      await load();
    }
    setSaving(false);
  }

  function handleEdit(item: any) {
    setEditingItem(item);
    setOpen(true);
  }

  async function handleDelete(id: string) {
    if (!confirm("Delete this expense item?")) return;
    const result = await deleteExpenseItem(id);
    if ("error" in result) {
      toast({ title: "Error", description: result.error, variant: "destructive" });
    } else {
      toast({ title: "Expense item deleted" });
      await load();
    }
  }

  async function handleImportFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    setImporting(true);
    setImportResults(null);
    try {
      const text = await file.text();
      const rows = parseCsv(text) as unknown as ExpenseImportRow[];
      if (rows.length === 0) {
        toast({ title: "Error", description: "No rows found in CSV", variant: "destructive" });
        return;
      }

      const result = await importExpenseItems(rows);
      if ("error" in result) {
        toast({ title: "Error", description: result.error, variant: "destructive" });
      } else {
        setImportResults(result.results);
        const successCount = result.results.filter((r) => r.success).length;
        const failCount = result.results.length - successCount;
        toast({
          title: "Import complete",
          description: `${successCount} imported, ${failCount} failed`,
          variant: failCount > 0 ? "destructive" : undefined,
        });
        await load();
      }
    } finally {
      setImporting(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">{pageTitle}</h1>
          <p className="text-sm text-gray-500">Manage administrative expense entry records.   <b>Total :{filteredItems.reduce((sum, qa) => sum + Number(qa.amount), 0).toLocaleString("en-IN", { minimumFractionDigits: 2 })}</b></p>
        </div>

        <div className="flex items-center gap-3">
          <div>
            <Select onValueChange={handleQuarterChange} value={selectedQuarterId}>
              <SelectTrigger>
                <SelectValue placeholder="All quarters" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All quarters</SelectItem>
                {quarters.map((q) => (
                  <SelectItem key={q.id} value={q.id}>{q.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div>
            <Select onValueChange={setSelectedAdminId} value={selectedAdminId}>
              <SelectTrigger>
                <SelectValue placeholder="User" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">User</SelectItem>
                {admins.map((a) => (
                  <SelectItem key={a.id} value={a.id}>{a.name ?? a.email}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {isAdmin && <Dialog
            open={importOpen}
            onOpenChange={(v) => {
              setImportOpen(v);
              if (!v) setImportResults(null);
            }}
          >
            <DialogTrigger asChild>
              <Button variant="outline" onClick={() => setImportOpen(true)}>
                <Upload className="mr-2 h-4 w-4" />
                Import CSV
              </Button>
            </DialogTrigger>

            <DialogContent className="max-w-lg">
              <DialogHeader>
                <DialogTitle>Import Expenses from CSV</DialogTitle>
              </DialogHeader>

              <div className="space-y-4">
                <p className="text-sm text-gray-500">
                  CSV must have the columns: <code className="text-xs">Date, Quarter, Category, Description, Amount (₹), Paid By, Expense Type</code>.
                  Date must be in <code className="text-xs">yyyy-MM-dd</code> format. Quarter, Category, Expense Type and Paid By must match existing
                  names/emails exactly.
                </p>

                <Input
                  ref={fileInputRef}
                  type="file"
                  accept=".csv,text/csv"
                  disabled={importing}
                  onChange={handleImportFile}
                />

                {importing && <p className="text-sm text-gray-500">Importing…</p>}

                {importResults && (
                  <div className="max-h-64 overflow-y-auto rounded border">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead className="w-16">Row</TableHead>
                          <TableHead>Status</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {importResults.map((r) => (
                          <TableRow key={r.row}>
                            <TableCell>{r.row}</TableCell>
                            <TableCell className={r.success ? "text-green-600" : "text-red-600"}>
                              {r.success ? "Imported" : r.error}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </div>
            </DialogContent>
          </Dialog>}

          {isAdmin && <Dialog
            open={open}
            onOpenChange={(v) => {
              setOpen(v);
              if (!v) setEditingItem(null);
            }}
          >
            <DialogTrigger asChild>
              <Button onClick={() => { setEditingItem(null); setOpen(true); }}>
                <Plus className="mr-2 h-4 w-4" />
                Add Expense Item
              </Button>
            </DialogTrigger>

            <DialogContent className="max-w-3xl">
              <DialogHeader>
                <DialogTitle>{editingItem ? "Edit Expense Item" : "New Expense Item"}</DialogTitle>
              </DialogHeader>

              <form key={editingItem?.id ?? "new"} onSubmit={onSubmit} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <Label htmlFor="date">Date</Label>
                    <Input id="date" name="date" type="date" defaultValue={new Date(editingItem?.date ?? Date.now()).toISOString().slice(0, 10)} required />
                  </div>

                  <div>
                    <Label htmlFor="quarterId">Quarter</Label>
                    <Select name="quarterId" defaultValue={editingItem?.quarterId} required>
                      <SelectTrigger>
                        <SelectValue placeholder="Select quarter" />
                      </SelectTrigger>
                      <SelectContent>
                        {quarters.map((q) => (
                          <SelectItem key={q.id} value={q.id}>{q.name}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div>
                    <Label htmlFor="expenseCategoryId">Expense Category</Label>
                    <Select name="expenseCategoryId" defaultValue={editingItem?.expenseCategoryId} required>
                      <SelectTrigger>
                        <SelectValue placeholder="Select category" />
                      </SelectTrigger>
                      <SelectContent>
                        {categories.map((category) => (
                          <SelectItem key={category.id} value={category.id}>{category.name}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div>
                    <Label htmlFor="expenseTypeId">Expense Type</Label>
                    <Select name="expenseTypeId" defaultValue={editingItem?.expenseTypeId} required>
                      <SelectTrigger>
                        <SelectValue placeholder="Select type" />
                      </SelectTrigger>
                      <SelectContent>
                        {types.map((type) => (
                          <SelectItem key={type.id} value={type.id}>{type.name}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div>
                  <Label htmlFor="description">Description</Label>
                  <Input id="description" name="description" defaultValue={editingItem?.description ?? ""} />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <Label htmlFor="amount">Amount</Label>
                    <Input id="amount" name="amount" type="number" step="0.01" min="0.01" defaultValue={editingItem ? Number(editingItem.amount) : undefined} required />
                  </div>

                  <div>
                    <Label htmlFor="createdById">Paid by</Label>
                    <Select name="createdById" defaultValue={editingItem?.createdById ?? currentUserId} required>
                      <SelectTrigger>
                        <SelectValue placeholder="Select admin" />
                      </SelectTrigger>
                      <SelectContent>
                        {admins.map((admin) => (
                          <SelectItem key={admin.id} value={admin.id}>{admin.name ?? admin.email}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <Button type="submit" className="w-full" disabled={saving}>
                  {saving ? "Saving…" : editingItem ? "Update Expense Item" : "Create Expense Item"}
                </Button>
              </form>
            </DialogContent>
          </Dialog>}
        </div>
      </div>

      {categoryTotals.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-gray-600">
          {categoryTotals.map(([name, total]) => (
            <span key={name} className="whitespace-nowrap">
              <span className="font-medium text-gray-800">{name}:</span>{" "}
              ₹{total.toLocaleString("en-IN", { minimumFractionDigits: 2 })}
            </span>
          ))}
        </div>
      )}

      <div className="rounded-lg border bg-white overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Date</TableHead>
              <TableHead>Quarter</TableHead>
              <TableHead>Category</TableHead>
              <TableHead>Type</TableHead>
              <TableHead>Description</TableHead>
              <TableHead>Amount</TableHead>
              <TableHead>Created By</TableHead>
              {isAdmin && <TableHead className="w-28">Actions</TableHead>}
            </TableRow>
          </TableHeader>

          <TableBody>
            {filteredItems.map((item) => (
              <TableRow key={item.id}>
                <TableCell>{new Date(item.date).toLocaleDateString()}</TableCell>
                <TableCell>{item.quarter?.name}</TableCell>
                <TableCell>{item.expenseCategory?.name}</TableCell>
                <TableCell>{item.expenseType?.name}</TableCell>
                <TableCell className="max-w-xs truncate">{item.description}</TableCell>
                <TableCell>₹{Number(item.amount).toLocaleString("en-IN", { minimumFractionDigits: 2 })}</TableCell>
                <TableCell>{item.createdBy?.name ?? item.createdBy?.email ?? "Admin"}</TableCell>
                {isAdmin && <TableCell className="whitespace-nowrap">
                  <Button variant="ghost" size="icon" onClick={() => handleEdit(item)} aria-label="Edit expense item">
                    <Pencil className="h-4 w-4" />
                  </Button>
                  <Button variant="ghost" size="icon" className="text-red-500 hover:text-red-700" onClick={() => handleDelete(item.id)}>
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </TableCell>}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
