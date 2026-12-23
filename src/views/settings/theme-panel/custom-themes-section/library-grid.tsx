import type { ThemePreset } from "@/lib/theme";

export type LibraryEntry = {
  theme: ThemePreset;
  category: "Built-in" | "Featured" | "Template" | "Yours";
  removable: boolean;
};
