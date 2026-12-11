"use client";

import { useEffect } from "react";
import type { FrontendBootstrap } from "@/lib/frontend/bootstrap";
import { runtimeSource } from "@/lib/frontend/generated/runtime-source";

declare global {
  interface Window {
    __HYFE_BOOTSTRAP?: FrontendBootstrap;
    anime?: unknown;
    Motion?: unknown;
    __HYFE_RUNTIME_PROMISE?: Promise<void>;
  }
}

const ANIMATED_PATHS = new Set(["/", "/about", "/alumni", "/curriculum", "/recruiting"]);

function loadScript(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = src;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("Failed to load " + src));
    document.body.append(script);
  });
}

export function FrontendRuntime({ bootstrap }: { bootstrap: FrontendBootstrap }) {
  useEffect(() => {
    window.__HYFE_BOOTSTRAP = bootstrap;
    const memberBar = document.querySelector<HTMLElement>(".member-bar");
    // 소제목 바가 붙는 위치(--top-h): 값이 바뀔 때만 다시 씀. 휴대폰은 스크롤 중 주소창 때문에 resize가 계속 와서, 매번 쓰면 바가 떨렸음
    let lastTopH = "";
    const updateHeaderHeight = () => {
      const next = `calc(var(--header-h) + ${Math.round(memberBar?.getBoundingClientRect().height ?? 0)}px)`;
      if (next === lastTopH) return;
      lastTopH = next;
      document.documentElement.style.setProperty("--top-h", next);
    };
    updateHeaderHeight();
    const observer = new ResizeObserver(updateHeaderHeight);
    if (memberBar) observer.observe(memberBar);
    window.addEventListener("resize", updateHeaderHeight);
    document.documentElement.dataset.rec = ["soon", "open", "closed"].includes(bootstrap.recruiting.status) ? bootstrap.recruiting.status : "soon";   // 리쿠르팅: 모집 예정일 때 일정 블러 · 지원 양식 잠금
    const status = ({ soon: ["모집 예정", "badge--soon"], open: ["모집 중", "badge--open"], closed: ["모집 마감", "badge--closed"] } as Record<string, string[]>)[bootstrap.recruiting.status];
    if (status) for (const id of ["recBadge", "recruitBadge"]) {
      const badge = document.getElementById(id);
      if (!badge) continue;
      badge.className = `badge ${status[1]}`;
      badge.replaceChildren();
      if (bootstrap.recruiting.status === "open") { const dot = document.createElement("span"); dot.className = "badge__dot"; badge.append(dot); }
      badge.append(document.createTextNode(status[0]));
    }
    if (bootstrap.recruiting.applyEmail) for (const button of document.querySelectorAll<HTMLElement>("#recPage .copy-mail")) {
      button.dataset.copy = bootstrap.recruiting.applyEmail;
      const address = [...(button.closest("li")?.querySelectorAll("b") ?? [])].find(element => element.textContent?.includes("@"));
      if (address) address.textContent = bootstrap.recruiting.applyEmail;
    }
    for (const section of document.querySelectorAll("#recruit, #recPage")) {
      const walker = document.createTreeWalker(section, NodeFilter.SHOW_TEXT);
      let node: Node | null;
      while ((node = walker.nextNode())) if (node.nodeValue?.includes("39기")) node.nodeValue = node.nodeValue.replaceAll("39기", `${bootstrap.recruiting.cohort}기`);
    }
    const applicationPhase = bootstrap.recruiting.schedule.rows.find(value => value && typeof value === "object" && (value as { k?: string }).k === "서류 접수") as { e?: string } | undefined;
    if (applicationPhase?.e && /^\d{2}-\d{2}$/.test(applicationPhase.e) && /^\d{4}-\d{2}-\d{2}$/.test(bootstrap.recruiting.schedule.start)) {
      const start = bootstrap.recruiting.schedule.start;
      const year = Number(start.slice(0, 4)) + (applicationPhase.e < start.slice(5) ? 1 : 0);
      const date = new Date(`${year}-${applicationPhase.e}T23:59:00+09:00`);
      if (Number.isFinite(date.getTime())) {
        const weekday = new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", weekday: "short" }).format(date);
        const deadline = `${Number(applicationPhase.e.slice(0, 2))}월 ${Number(applicationPhase.e.slice(3))}일(${weekday}) 23:59까지.`;
        for (const paragraph of document.querySelectorAll("#recPage .apply-steps p")) for (const child of paragraph.childNodes) {
          if (child.nodeType === Node.TEXT_NODE && child.nodeValue) child.nodeValue = child.nodeValue.replace(/\d+월\s*\d+일\([^)]*\)\s*23:59까지\./, deadline);
        }
      }
    }
    const cleanup = () => { observer.disconnect(); window.removeEventListener("resize", updateHeaderHeight); };
    if (window.__HYFE_RUNTIME_PROMISE) return cleanup;
    window.__HYFE_RUNTIME_PROMISE = (async () => {
      if (ANIMATED_PATHS.has(bootstrap.routePath || location.pathname)) {
        try {
          await Promise.race([
            Promise.all([
              loadScript("https://cdn.jsdelivr.net/npm/animejs@3.2.2/lib/anime.min.js"),
              loadScript("https://cdn.jsdelivr.net/npm/motion@11.11.13/dist/motion.js"),
            ]),
            new Promise((resolve) => setTimeout(resolve, 500)),
          ]);
        } catch {
          // Reduced-motion and missing-CDN paths preserve the authored static layout.
        }
      }
      const runtime = document.createElement("script");
      runtime.text = runtimeSource;
      document.body.append(runtime);
    })();
    return cleanup;
  }, [bootstrap]);
  return null;
}
