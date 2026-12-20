import { formatDate, interestLabel } from "@/lib/format";
import type { ContactInquiry } from "@/lib/types";

export default function MessageInbox({ inquiries }: { inquiries: ContactInquiry[] }) {
  return (
    <section className="mx-auto max-w-3xl px-4 pt-10 sm:px-6">
      <h2 className="font-display text-3xl text-forest-dark">Messages</h2>
      <p className="mt-2 text-muted">
        Sponsors who contact you from your public profile show up here.
      </p>
      <div className="mt-4 space-y-3">
        {inquiries.length === 0 ? (
          <p className="rounded-2xl border border-line bg-card p-5 text-muted">
            No messages yet.
          </p>
        ) : (
          inquiries.map((inquiry) => (
            <article key={inquiry.id} className="rounded-2xl border border-line bg-card p-5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h3 className="font-semibold text-forest-dark">{inquiry.name}</h3>
                  <p className="text-sm text-muted">
                    {inquiry.email}
                    {inquiry.organization ? ` · ${inquiry.organization}` : ""}
                  </p>
                </div>
                <p className="text-sm text-muted">
                  {formatDate(inquiry.createdAt.slice(0, 10))}
                </p>
              </div>
              <p className="mt-2 text-sm font-semibold text-forest">
                {inquiry.offerType === "general"
                  ? "General inquiry"
                  : interestLabel(inquiry.offerType)}
              </p>
              <p className="mt-2 text-charcoal/85">{inquiry.message}</p>
            </article>
          ))
        )}
      </div>
    </section>
  );
}
