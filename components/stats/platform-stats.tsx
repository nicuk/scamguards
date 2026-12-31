"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { FileText, Search, AlertTriangle, Database, ArrowRight } from "lucide-react";
import { useLanguage } from "@/lib/language-context";

interface Stats {
  totalReports: number;
  verifiedReports: number;
  totalSearches: number;
  totalAmountLost: number;
  totalDataPoints: number;
}

function formatMoney(amount: number): string {
  if (amount >= 1_000_000) return `RM${(amount / 1_000_000).toFixed(1)}M`;
  if (amount >= 1_000) return `RM${(amount / 1_000).toFixed(1)}K`;
  return `RM${amount.toLocaleString()}`;
}

export function PlatformStats() {
  const { tr } = useLanguage();
  const [stats, setStats] = useState<Stats | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchStats() {
      try {
        const response = await fetch("/api/stats", { cache: "no-store" });
        if (response.ok) {
          const data = await response.json();
          setStats(data);
        }
      } catch (error) {
        console.error("Failed to fetch stats:", error);
      } finally {
        setLoading(false);
      }
    }

    fetchStats();
  }, []);

  if (loading) {
    return (
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {[1, 2, 3, 4].map((i) => (
          <div
            key={i}
            className="rounded-xl p-5 animate-pulse h-28 bg-muted/50"
          />
        ))}
      </div>
    );
  }

  if (!stats) {
    return null;
  }

  const statItems = [
    {
      label: tr("Scammers Reported", "Scammer Dilaporkan"),
      value: stats.totalReports.toLocaleString(),
      icon: FileText,
      iconColor: "text-primary",
      accent: "border-l-primary",
    },
    {
      label: tr("Numbers & Accounts Flagged", "Nombor & Akaun Ditanda"),
      value: stats.totalDataPoints.toLocaleString(),
      icon: Database,
      iconColor: "text-blue-500",
      accent: "border-l-blue-500",
      sublabel: tr("phones, emails, bank accounts", "telefon, e-mel, akaun bank"),
    },
    {
      label: tr("Lost to Scams", "Kerugian Akibat Scam"),
      value: stats.totalAmountLost > 0 ? formatMoney(stats.totalAmountLost) : "RM0",
      icon: AlertTriangle,
      iconColor: "text-destructive",
      accent: "border-l-destructive",
      sublabel: tr("reported by victims", "dilaporkan oleh mangsa"),
    },
    {
      label: tr("Checks Run", "Semakan Dibuat"),
      value: stats.totalSearches.toLocaleString(),
      icon: Search,
      iconColor: "text-emerald-500",
      accent: "border-l-emerald-500",
    },
  ];

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {statItems.map((item) => (
          <div
            key={item.label}
            className={`rounded-xl p-5 bg-card border border-border/50 border-l-4 ${item.accent} hover:shadow-md transition-shadow`}
          >
            <div className="flex items-center gap-2 mb-2">
              <item.icon className={`h-5 w-5 ${item.iconColor}`} />
              <p className="text-xs text-muted-foreground font-medium">{item.label}</p>
            </div>
            <p className="text-3xl font-bold tracking-tight">{item.value}</p>
            {item.sublabel && (
              <p className="text-xs text-muted-foreground mt-1">{item.sublabel}</p>
            )}
          </div>
        ))}
      </div>

      <p className="text-center text-sm text-muted-foreground">
        {tr("Every report helps protect someone else.", "Setiap laporan membantu melindungi orang lain.")}{" "}
        <Link href="/submit" className="text-primary font-medium hover:underline inline-flex items-center gap-1">
          {tr("Report a scammer", "Lapor scammer")} <ArrowRight className="h-3 w-3" />
        </Link>
      </p>
    </div>
  );
}
