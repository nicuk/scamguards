import Link from "next/link";
import { T } from "@/components/i18n/t";

/** What someone sent here from a card group needs before the form. */
export function CardGroupIntro() {
  return (
    <div className="mb-6 rounded-lg border border-primary/30 bg-primary/5 p-4 text-sm space-y-4">
      <T
        en={
          <div lang="en-MY" className="space-y-1">
            <p>
              <strong>Just paid?</strong> Call your bank&apos;s fraud line, then{" "}
              <a href="tel:997" className="font-semibold text-primary underline">
                997
              </a>
              , before you fill this in.
            </p>
            <p>
              <strong>Haven&apos;t paid?</strong>{" "}
              <Link href="/search" className="font-semibold text-primary underline">
                Check the seller first
              </Link>
              .
            </p>
            <p>Your report is public. Leave out IC numbers, home addresses and your own details.</p>
          </div>
        }
        ms={
          <div lang="ms-MY" className="space-y-1">
            <p>
              <strong>Baru bayar?</strong> Telefon talian penipuan bank anda, kemudian{" "}
              <a href="tel:997" className="font-semibold text-primary underline">
                997
              </a>
              , sebelum isi borang ini.
            </p>
            <p>
              <strong>Belum bayar?</strong>{" "}
              <Link href="/search" className="font-semibold text-primary underline">
                Semak penjual itu dahulu
              </Link>
              .
            </p>
            <p>Laporan ini umum. Jangan masukkan nombor IC, alamat rumah atau maklumat anda sendiri.</p>
          </div>
        }
      />
    </div>
  );
}
