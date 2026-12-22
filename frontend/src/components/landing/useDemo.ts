"use client";
import { useRouter } from "next/navigation";
import { useCallback, useState } from "react";
import { useToast } from "@/components/ui/Toast";
import { api } from "@/lib/api";
import { Audience, usePrefs } from "@/lib/audience/context";
import { queueEntrance } from "@/lib/entrance";

/** Starts the in-browser demo workspace (optionally in a given audience view) and routes to the dashboard. */
export function useDemo() {
  const router = useRouter();
  const { toast } = useToast();
  const { setAudience } = usePrefs();
  const [busy, setBusy] = useState<Audience | "any" | null>(null);

  const start = useCallback(async (aud?: Audience) => {
    setBusy(aud ?? "any");
    try {
      if (aud) setAudience(aud);
      const { user, mode } = await api.tryDemo();
      const cinematic = queueEntrance("demo", user.full_name);
      if (!cinematic) toast({ title: `Welcome, ${user.full_name.split(" ")[0]}`, description: mode === "demo" ? "Demo workspace running privately in your browser." : "Connected to the finVerse AI API." });
      router.push("/dashboard");
    } catch (e) {
      toast({ type: "error", title: "Could not start demo", description: String(e) });
      setBusy(null);
    }
  }, [router, setAudience, toast]);

  return { start, busy };
}
