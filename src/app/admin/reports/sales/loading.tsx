import { AdminShell } from "@/components/admin-shell";

export default function SalesReportsLoading() {
  return (
    <AdminShell title="Sales Reports">
      <div
        className="animate-pulse space-y-5"
        aria-label="Loading sales report"
      >
        <div className="h-32 border border-sand-300 bg-white" />
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {[0, 1, 2, 3].map((item) => (
            <div key={item} className="h-24 border border-sand-300 bg-white" />
          ))}
        </div>
        <div className="h-80 border border-sand-300 bg-white" />
      </div>
    </AdminShell>
  );
}
