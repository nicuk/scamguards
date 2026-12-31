"use client";

import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { DATA_POINT_TYPES, type DataPointType } from "@/lib/constants";
import { dataPointLabel } from "@/lib/labels";
import { useLanguage } from "@/lib/language-context";

export interface DataPointEntry {
  id: string;
  type: DataPointType;
  value: string;
}

const PLACEHOLDERS: Record<DataPointType, string> = {
  phone: "012-345 6789",
  email: "example@email.com",
  bank_account: "1234567890",
  whatsapp: "+60123456789",
  telegram: "@username",
  ewallet: "012-3456789",
  social_media: "facebook.com/username",
  website: "https://example.com",
  crypto_wallet: "0x1234...",
  name: "John Smith",
  company: "ABC Company Sdn Bhd",
};

const INPUT_MODES: Record<DataPointType, React.HTMLAttributes<HTMLInputElement>["inputMode"]> = {
  phone: "tel",
  whatsapp: "tel",
  ewallet: "tel",
  email: "email",
  bank_account: "numeric",
  website: "url",
  social_media: "url",
  telegram: "text",
  crypto_wallet: "text",
  name: "text",
  company: "text",
};

const AUTOCOMPLETE: Record<DataPointType, string> = {
  phone: "tel",
  whatsapp: "tel",
  ewallet: "off",
  email: "email",
  bank_account: "off",
  website: "url",
  social_media: "url",
  telegram: "off",
  crypto_wallet: "off",
  name: "name",
  company: "organization",
};

interface DataPointInputProps {
  dataPoints: DataPointEntry[];
  onChange: (dataPoints: DataPointEntry[]) => void;
  errors?: Record<string, string>;
}

export function DataPointInput({
  dataPoints,
  onChange,
  errors = {},
}: DataPointInputProps) {
  const { lang, tr } = useLanguage();
  const typeOptions = Object.keys(DATA_POINT_TYPES).map((value) => ({
    value,
    label: dataPointLabel(value, lang),
  }));

  const addDataPoint = () => {
    const newPoint: DataPointEntry = {
      id: crypto.randomUUID(),
      type: "phone",
      value: "",
    };
    onChange([...dataPoints, newPoint]);
  };

  const removeDataPoint = (id: string) => {
    if (dataPoints.length > 1) {
      onChange(dataPoints.filter((dp) => dp.id !== id));
    }
  };

  const updateDataPoint = (
    id: string,
    field: "type" | "value",
    value: string
  ) => {
    onChange(
      dataPoints.map((dp) =>
        dp.id === id ? { ...dp, [field]: value } : dp
      )
    );
  };

  return (
    <div className="space-y-4">
      <Label>{tr("Information to Check", "Maklumat")}</Label>
      
      {dataPoints.map((dp, index) => (
        <div key={dp.id} className="flex flex-col sm:flex-row gap-2 sm:gap-3 sm:items-start">
          <div className="w-full sm:w-40 sm:flex-shrink-0">
            <Select
              value={dp.type}
              onChange={(e) =>
                updateDataPoint(dp.id, "type", e.target.value)
              }
              options={typeOptions}
              aria-label={tr(`Field ${index + 1} type`, `Jenis maklumat ${index + 1}`)}
            />
          </div>
          <div className="flex gap-2 sm:flex-1 sm:gap-3">
            <div className="flex-1 min-w-0">
              <Input
                value={dp.value}
                onChange={(e) => updateDataPoint(dp.id, "value", e.target.value)}
                placeholder={`${tr("e.g.", "cth.")} ${PLACEHOLDERS[dp.type]}`}
                inputMode={INPUT_MODES[dp.type]}
                autoComplete={AUTOCOMPLETE[dp.type]}
                aria-label={dataPointLabel(dp.type, lang)}
                className={errors[dp.id] ? "border-destructive" : ""}
              />
              {errors[dp.id] && (
                <p className="text-sm text-destructive mt-1">{errors[dp.id]}</p>
              )}
            </div>
            {dataPoints.length > 1 && (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => removeDataPoint(dp.id)}
                className="flex-shrink-0"
                aria-label={tr("Remove this field", "Buang ruangan ini")}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            )}
          </div>
        </div>
      ))}

      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={addDataPoint}
        className="w-full"
      >
        <Plus className="h-4 w-4 mr-2" />
        {tr("Add Another Field", "Tambah Maklumat Lain")}
      </Button>
    </div>
  );
}
