import { Search } from "lucide-react";
import { T } from "@/components/i18n/t";

/**
 * Checks a bank account from the page itself. A plain form that opens the
 * same results address the search page builds, so it works before (and
 * without) JavaScript. The type is fixed here, so the results page calls it a
 * bank account.
 */
export function AccountCheckForm() {
  return (
    <form action="/results" method="get" className="my-8 rounded-xl border-2 border-primary/20 bg-primary/5 p-4 md:p-6">
      <input type="hidden" name="type_0" value="bank_account" />
      <input type="hidden" name="count" value="1" />
      <label htmlFor="account-number" className="mb-2 block text-lg font-semibold">
        <T en="Bank account number to check" ms="Nombor akaun bank untuk disemak" />
      </label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          id="account-number"
          name="value_0"
          type="text"
          inputMode="numeric"
          autoComplete="off"
          required
          pattern="[\s\-]*(\d[\s\-]*){8,20}"
          title="8-20 digit"
          aria-describedby="account-number-hint"
          className="h-12 w-full rounded-lg border-2 border-input bg-background px-4 text-lg focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
        />
        <button
          type="submit"
          className="flex h-12 flex-shrink-0 items-center justify-center gap-2 rounded-lg bg-primary px-6 font-semibold text-primary-foreground hover:bg-primary/90"
        >
          <Search className="h-5 w-5" aria-hidden="true" />
          <T en="Check" ms="Semak" />
        </button>
      </div>
      <p id="account-number-hint" className="mt-2 text-sm text-muted-foreground">
        <T
          en="Digits only; spaces and dashes are fine. Free, no sign-up."
          ms="Nombor sahaja; ruang dan sengkang tidak mengapa. Percuma, tanpa daftar."
        />
      </p>
    </form>
  );
}
