import type { Metadata } from "next";
import { KeyboardBuilder } from "@/components/builder/keyboard-builder";

export const metadata: Metadata = {
  title: "Keyboard Builder",
  description:
    "Design your own mechanical keyboard — layout, case shape and finish, keycap profile, legends, colours, per-key paints and switches — then take it into typing practice.",
};

export default function BuilderPage() {
  return <KeyboardBuilder />;
}
