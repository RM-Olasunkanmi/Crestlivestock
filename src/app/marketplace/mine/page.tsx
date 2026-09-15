import Link from "next/link";
import { resolveContext } from "../../../server/context";
import { database } from "../../../server/database";
import { MarketplaceService } from "../../../server/marketplace";
import { roleHasCapability } from "../../../domain/auth";
import { Heading, Empty } from "../../view-components";
import { ProductForm } from "../../product-form";
import { marketplaceAction } from "../../marketplace-actions";
import { categoryLabels } from "../../marketplace-taxonomy";

const statusLabel: Record<string, string> = { draft: "Draft", published: "Active", withdrawn: "Withdrawn" };
const orderStatusLabel: Record<string, string> = { requested: "Requested", accepted: "Accepted", fulfilled: "Completed", rejected: "Rejected", cancelled: "Cancelled" };

export default async function MyMarketPage() {
  const { membership: m } = await resolveContext();
  if (!roleHasCapability(m.role, "economics.write")) return <p>Owner or manager permission is required to manage listings and orders.</p>;
  const s = new MarketplaceService(database(), m.organizationId, m.userId);
  const [mine, orders] = await Promise.all([s.mine(), s.orders()]);
  const groups: { key: string; label: string }[] = [{ key: "published", label: "Active" }, { key: "draft", label: "Draft" }, { key: "withdrawn", label: "Withdrawn" }];

  return <>
    <Heading eyebrow="SELLER" title="My listings & orders" detail="Manage what you're selling and respond to buyer requests. Browsing the public market happens on the Market page." />
    <p><Link href="/marketplace">← Back to Market</Link> · <Link href="/marketplace/new">Sell from production</Link> · <Link href="/api/marketplace/export?format=csv">Export as CSV</Link> · <Link href="/api/marketplace/export?format=json">Export as JSON</Link></p>
    <p className="hint">Export shares only what the public market already shows -- no farm id, pen id or coordinate. Useful for listing the same products manually on another market; not a substitute for a real integration.</p>
    <section>
      <h2>My listings</h2>
      {!mine.length && <Empty>You haven&apos;t listed anything yet. Sell directly from one of your livestock groups or production records.</Empty>}
      {groups.map(g => {
        const rows = mine.filter(l => l.status === g.key);
        if (!rows.length) return null;
        return <div key={g.key} className="market-listing-group">
          <h3>{g.label} ({rows.length})</h3>
          {rows.map(l => <article className="evidence" key={l.id}>
            <div className="row"><h3>{l.title}</h3><span className={`badge status-${l.status}`}>{statusLabel[l.status]}</span></div>
            <p>{categoryLabels[l.category] ?? l.category} · {l.quantity} {l.unit} · {l.currency} {l.price} per {l.unit}</p>
            <p>Public area: {[l.public_district, l.public_region, l.public_country].filter(Boolean).join(" · ")}</p>
            {l.status === "draft" && <>
              <p>Confirm only this listing information should become visible to other members. Private production records and farm maps are not published.</p>
              <ProductForm action={marketplaceAction.bind(null, "publish")} submit="Confirm and publish listing" fields={[{ name: "id", label: "", type: "hidden", value: l.id }]} />
            </>}
            {l.status === "published" && <ProductForm action={marketplaceAction.bind(null, "withdraw")} submit="Withdraw listing" fields={[{ name: "id", label: "", type: "hidden", value: l.id }]} />}
            {l.status === "withdrawn" && <p className="hint">Withdrawn listings can&apos;t be republished -- start a new draft with current terms from the source area.</p>}
          </article>)}
        </div>;
      })}
    </section>
    <section className="panel">
      <h2>Orders and enquiries</h2>
      <p className="hint">Acceptance reserves listing quantity. Fulfillment does not remove animals or create revenue automatically: record the actual sale in the area ledger and optionally confirm revenue below.</p>
      {!orders.length && <Empty>No orders or enquiries yet.</Empty>}
      {orders.map(o => {
        const seller = o.seller_organization_id === m.organizationId;
        const states = o.status === "requested" ? (seller ? ["accepted", "rejected", "cancelled"] : ["cancelled"]) : o.status === "accepted" ? (seller ? ["fulfilled", "cancelled"] : ["cancelled"]) : [];
        return <article className="evidence" key={o.id}>
          <div className="row"><h3>{seller ? "Sale" : "Purchase"}</h3><span className={`badge status-${o.status}`}>{orderStatusLabel[o.status]}</span></div>
          <small>Order {o.id}</small>
          <p>{o.quantity} × {o.currency} {o.price} · {o.fulfillment}</p>
          <p>{o.note}</p>
          {states.length > 0 && <ProductForm action={marketplaceAction.bind(null, "transition")} submit="Confirm order update" fields={[{ name: "id", label: "", type: "hidden", value: o.id }, { name: "status", label: "Next order status", options: states.map(v => ({ value: v, label: orderStatusLabel[v] })) }]} />}
          {seller && o.status === "fulfilled" && <details><summary>Record this sale as revenue</summary>
            <p>Confirm this amount belongs in the financial ledger. Repeated confirmation is safe; the same order cannot create revenue twice.</p>
            <ProductForm action={marketplaceAction.bind(null, "revenue")} submit="Confirm sale revenue" fields={[{ name: "id", label: "", type: "hidden", value: o.id }]} />
          </details>}
        </article>;
      })}
    </section>
  </>;
}
