import { AdminShell } from "@/components/admin-shell";

export default function AdminOrderDetailLoading() {
  return (
    <AdminShell title="Order details">
      <div
        role="status"
        aria-label="Loading order details"
        className="space-y-6"
      >
        <div className="animate-pulse space-y-4 border-b border-sand-300 pb-6">
          <div className="h-3 w-32 animate-pulse bg-sand-200 motion-reduce:animate-none" />
          <div className="h-9 w-64 animate-pulse bg-sand-200 motion-reduce:animate-none" />
          <div className="h-4 w-44 animate-pulse bg-sand-200 motion-reduce:animate-none" />
        </div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }, (_, index) => (
            <div
              key={index}
              className="h-24 animate-pulse rounded-md border border-sand-300 bg-white motion-reduce:animate-none"
            />
          ))}
        </div>
        <div className="grid gap-5 xl:grid-cols-[minmax(0,7fr)_minmax(18rem,3fr)]">
          <div className="h-[30rem] animate-pulse rounded-md border border-sand-300 bg-white motion-reduce:animate-none" />
          <div className="space-y-5">
            {Array.from({ length: 3 }, (_, index) => (
              <div
                key={index}
                className="h-48 animate-pulse rounded-md border border-sand-300 bg-white motion-reduce:animate-none"
              />
            ))}
          </div>
        </div>
        <span className="sr-only">Loading order details…</span>
      </div>
    </AdminShell>
  );
}
