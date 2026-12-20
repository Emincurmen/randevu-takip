"use client";

import { useState, useTransition } from "react";
import { Plus, X } from "lucide-react";
import { toast } from "sonner";
import type { Gender } from "@prisma/client";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { createCustomer, updateCustomer } from "@/lib/actions/customers";
import {
  createCustomerSchema,
  GENDER_LABELS_TR,
} from "@/lib/schemas/customer";

export interface CustomerFormInitialValues {
  id: string;
  fullName: string;
  phone: string;
  email: string;
  birthDate: string;
  gender: Gender;
  tags: string[];
}

interface CustomerFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  customerLabel?: string;
  mode?: "create" | "edit";
  initialValues?: CustomerFormInitialValues;
  onSuccess?: (result: { customerId: string; fullName: string }) => void;
}

export function CustomerFormDialog({
  open,
  onOpenChange,
  customerLabel = "Müşteri",
  mode = "create",
  initialValues,
  onSuccess,
}: CustomerFormDialogProps) {
  const formKey = open
    ? `${mode}-${initialValues?.id ?? "new"}`
    : "closed";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {mode === "edit"
              ? `${customerLabel} Düzenle`
              : `Yeni ${customerLabel}`}
          </DialogTitle>
          <DialogDescription>
            Telefon numaraları otomatik olarak standart biçime dönüştürülür ve
            tekrar kayıtlar engellenir.
          </DialogDescription>
        </DialogHeader>

        {open ? (
          <CustomerFormBody
            key={formKey}
            onOpenChange={onOpenChange}
            customerLabel={customerLabel}
            mode={mode}
            initialValues={initialValues}
            onSuccess={onSuccess}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function CustomerFormBody({
  onOpenChange,
  customerLabel = "Müşteri",
  mode = "create",
  initialValues,
  onSuccess,
}: Omit<CustomerFormDialogProps, "open">) {
  const [isPending, startTransition] = useTransition();
  const [fullName, setFullName] = useState(
    mode === "edit" && initialValues ? initialValues.fullName : ""
  );
  const [phone, setPhone] = useState(
    mode === "edit" && initialValues ? initialValues.phone : ""
  );
  const [email, setEmail] = useState(
    mode === "edit" && initialValues ? initialValues.email : ""
  );
  const [birthDate, setBirthDate] = useState(
    mode === "edit" && initialValues ? initialValues.birthDate : ""
  );
  const [gender, setGender] = useState<Gender>(
    mode === "edit" && initialValues ? initialValues.gender : "UNSPECIFIED"
  );
  const [tags, setTags] = useState<string[]>(
    mode === "edit" && initialValues ? initialValues.tags : []
  );
  const [tagInput, setTagInput] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});

  function addTag() {
    const cleaned = tagInput.trim();
    if (!cleaned) return;
    const exists = tags.some(
      (t) => t.toLocaleLowerCase("tr-TR") === cleaned.toLocaleLowerCase("tr-TR")
    );
    if (!exists) {
      setTags((prev) => [...prev, cleaned.slice(0, 40)]);
    }
    setTagInput("");
  }

  function removeTag(tag: string) {
    setTags((prev) => prev.filter((t) => t !== tag));
  }

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const pendingTags = tagInput.trim()
      ? Array.from(new Set([...tags, tagInput.trim()]))
      : tags;

    const payload = {
      fullName,
      phone,
      email,
      birthDate,
      gender,
      tags: pendingTags,
    };

    const check = createCustomerSchema.safeParse(payload);
    if (!check.success) {
      const fieldErrors: Record<string, string> = {};
      for (const issue of check.error.issues) {
        const key = String(issue.path[0] ?? "form");
        if (!fieldErrors[key]) {
          fieldErrors[key] = issue.message;
        }
      }
      setErrors(fieldErrors);
      return;
    }

    setErrors({});
    startTransition(async () => {
      if (mode === "edit" && initialValues) {
        const res = await updateCustomer(initialValues.id, payload);
        if (!res.ok) {
          toast.error(res.error);
          setErrors({ form: res.error });
          return;
        }
        toast.success(`${customerLabel} bilgileri güncellendi.`);
        onOpenChange(false);
        onSuccess?.({ customerId: res.customerId, fullName: fullName.trim() });
      } else {
        const res = await createCustomer(payload);
        if (!res.ok) {
          toast.error(res.error);
          setErrors({ form: res.error });
          return;
        }
        toast.success(`${res.fullName} kaydedildi.`);
        onOpenChange(false);
        onSuccess?.({ customerId: res.customerId, fullName: res.fullName });
      }
    });
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
          {errors.form ? (
            <div className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {errors.form}
            </div>
          ) : null}

          <div className="space-y-1.5">
            <Label htmlFor="cust-fullname">Ad Soyad *</Label>
            <Input
              id="cust-fullname"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Örn. Ayşe Yılmaz"
              autoComplete="off"
              className="h-11 sm:h-9"
            />
            {errors.fullName ? (
              <p className="text-xs text-destructive">{errors.fullName}</p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="cust-phone">Telefon *</Label>
            <Input
              id="cust-phone"
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="0532 123 45 67"
              autoComplete="off"
              className="h-11 sm:h-9"
            />
            {errors.phone ? (
              <p className="text-xs text-destructive">{errors.phone}</p>
            ) : (
              <p className="text-xs text-muted-foreground">
                05xx, +90 5xx veya 5xx biçiminde girebilirsiniz.
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="cust-email">E-posta</Label>
              <Input
                id="cust-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="ornek@mail.com"
                autoComplete="off"
                className="h-11 sm:h-9"
              />
              {errors.email ? (
                <p className="text-xs text-destructive">{errors.email}</p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="cust-gender">Cinsiyet</Label>
              <Select
                value={gender}
                onValueChange={(v) => setGender(v as Gender)}
              >
                <SelectTrigger id="cust-gender" className="h-11 w-full sm:h-9">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(["UNSPECIFIED", "FEMALE", "MALE"] as Gender[]).map((g) => (
                    <SelectItem key={g} value={g}>
                      {GENDER_LABELS_TR[g]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="cust-birthdate">Doğum Tarihi</Label>
            <Input
              id="cust-birthdate"
              type="date"
              value={birthDate}
              onChange={(e) => setBirthDate(e.target.value)}
              className="h-11 sm:h-9"
            />
            {errors.birthDate ? (
              <p className="text-xs text-destructive">{errors.birthDate}</p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="cust-tag-input">Etiketler</Label>
            <div className="flex gap-2">
              <Input
                id="cust-tag-input"
                value={tagInput}
                onChange={(e) => setTagInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addTag();
                  }
                }}
                placeholder="VIP, Yeni, Referans..."
                className="h-11 sm:h-9"
              />
              <Button
                type="button"
                variant="outline"
                onClick={addTag}
                className="h-11 shrink-0 sm:h-9"
              >
                <Plus className="mr-1 h-4 w-4" />
                Ekle
              </Button>
            </div>
            {tags.length > 0 ? (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {tags.map((tag) => (
                  <Badge
                    key={tag}
                    variant="secondary"
                    className="gap-1 pr-1 font-normal"
                  >
                    {tag}
                    <button
                      type="button"
                      onClick={() => removeTag(tag)}
                      className="rounded-full p-0.5 hover:bg-foreground/10"
                      aria-label={`${tag} etiketini kaldır`}
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </Badge>
                ))}
              </div>
            ) : null}
          </div>

          <DialogFooter className="pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={isPending}
              className="h-11 sm:h-9"
            >
              Vazgeç
            </Button>
            <Button
              type="submit"
              disabled={isPending}
              className="h-11 sm:h-9"
            >
              {isPending
                ? "Kaydediliyor..."
                : mode === "edit"
                ? "Değişiklikleri Kaydet"
                : `${customerLabel} Oluştur`}
            </Button>
          </DialogFooter>
    </form>
  );
}
