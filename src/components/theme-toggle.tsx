"use client";
import { useTheme } from "next-themes";
import { Monitor, Moon, Sun } from "lucide-react";
import { useEffect, useState } from "react";
const modes = ["system", "light", "dark"] as const;
export function ThemeToggle() {
  const { theme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    const id = requestAnimationFrame(() => setMounted(true));
    return () => cancelAnimationFrame(id);
  }, []);
  const current =
    mounted && modes.includes(theme as (typeof modes)[number])
      ? (theme as (typeof modes)[number])
      : "system";
  const Icon = current === "system" ? Monitor : current === "dark" ? Moon : Sun;
  return (
    <button
      className="icon-button"
      aria-label={`Theme: ${current}. Switch to ${modes[(modes.indexOf(current) + 1) % 3]} mode`}
      title={`Theme: ${current}`}
      onClick={() => setTheme(modes[(modes.indexOf(current) + 1) % 3])}
    >
      <Icon size={18} aria-hidden="true" />
    </button>
  );
}
