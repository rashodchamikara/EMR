import { useEffect } from "react";
import { apiFetch } from "../api/api-client";
export const leaveEncounter = () =>
  window.dispatchEvent(new Event("emr:leave-encounter", { cancelable: true }));
let dirtyCount = 0;
const warn = (e: BeforeUnloadEvent) => {
  e.preventDefault();
  e.returnValue = "";
};
const leave = (e: Event) => {
  if (
    !window.confirm(
      "There are unsaved encounter changes or a recording in progress. Discard and continue?",
    )
  )
    e.preventDefault();
};
const links = (e: MouseEvent) => {
  if (e.defaultPrevented) return;
  const link = (e.target as Element).closest(
    "a[href]",
  ) as HTMLAnchorElement | null;
  if (
    link &&
    link.target !== "_blank" &&
    link.href !== window.location.href &&
    !window.confirm("Discard unsaved encounter changes and leave?")
  ) {
    e.preventDefault();
    e.stopPropagation();
  }
};
export function useCareDirty(dirty: boolean) {
  useEffect(() => {
    if (!dirty) return;
    if (dirtyCount++ === 0) {
      window.addEventListener("beforeunload", warn);
      window.addEventListener("emr:leave-encounter", leave);
      document.addEventListener("click", links, true);
    }
    return () => {
      if (--dirtyCount === 0) {
        window.removeEventListener("beforeunload", warn);
        window.removeEventListener("emr:leave-encounter", leave);
        document.removeEventListener("click", links, true);
      }
    };
  }, [dirty]);
}
export async function downloadReport(
  base: string,
  orderId: string,
  report: { id: string; name: string },
) {
  const response = await apiFetch(
    `${base}/orders/${orderId}/reports/${report.id}`,
  );
  if (!response.ok)
    throw new Error("Report download failed or access was denied.");
  const url = URL.createObjectURL(await response.blob()),
    a = document.createElement("a");
  a.href = url;
  a.download = report.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
