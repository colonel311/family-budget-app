import type { MtdSnapshot } from "@/lib/ledger";
import type { YearMonth } from "@/lib/mtd-navigation";

export type MtdApiResponse = MtdSnapshot & {
  navAnchor: YearMonth;
};