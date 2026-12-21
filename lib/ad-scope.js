// Whether an ad runs on this path: "jobs" ads only on /jobs and each job.
// Shared by the server layout and the browser (kept tiny on purpose).
export function adInScope(unit, pathname = "/") {
  if (unit.pages !== "jobs") return true;
  return pathname === "/jobs" || pathname.startsWith("/jobs/");
}
