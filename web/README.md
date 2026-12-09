# VELORA marketplace frontend

Plain HTML, CSS and JavaScript; no frontend build step.

## Run

Configure and start the API using [backend/README.md](../backend/README.md), then open the site from the API origin (or use a local static server with the API at `localhost:4000`). The app reads real catalog and account data from the backend.

## Main pages

- `index.html`: storefront, customer account, cart and checkout
- `register.html` / `signin.html`: customer accounts
- `seller/register.html` / `seller/index.html`: seller application and Seller Studio
- `admin/index.html`: Control Panel

Seller product prices display in the seller's selected USD or PKR currency. The cart groups products by seller, shows each seller's free-delivery progress, and splits mixed-currency carts into separate orders. Sellers use the Super Admin's shared three-level collection tree and cannot create categories. They can manage product status, import Shopify Products CSV files with a marketplace collection fallback, bulk-edit selected products, and upload product images when Supabase Storage is configured. Imported color/size combinations keep their own SKU, stock, price, and variant image, but appear as selectable options on one product page. Color swatches preview the matching photo on hover.

The seller's **Online store → Customize** opens the full-screen theme editor. Section changes are previewed live and saved as a draft; **Publish** makes the saved JSON theme visible on that seller's public storefront. The editor includes section ordering, visibility, blocks, responsive preview, theme settings, and undo/redo.

Administrators can open **Website design** in the Control Panel to edit homepage banners and section copy, set the brand accent, and create, hide, or delete public collections. Public collections support up to three levels: collection → subcollection → sub-sub-collection. The panel offers the correct add action at each level; the homepage shows subcollection links under each main collection, and category pages show their child collections. The storefront Shop menu, category filters, product paths, and seller-store collections include all three levels. Brand, size, and colour belong in product filters/attributes rather than this collection hierarchy. Banner and collection images use the configured Supabase Storage bucket. Homepage banners rotate forward and loop directly to the first banner, while respecting reduced-motion preferences. New Arrivals, Top Rated, Best Sellers, and discounted Flash Deals are populated from product dates, ratings, completed/non-cancelled order quantities, and real sale prices respectively.

Marketplace products open a dedicated product-detail page with pricing, availability, delivery information, seller profile, description, and available rating summary. The seller profile links to the seller's branded storefront, visible collections, store location, and live products, with pagination for larger stores.

Subscription plans are presented for comparison only; billing is not connected, and no plan is activated by clicking a plan.

Payout requests are stored for manual processing. Administrators must send funds separately before marking a payout as paid; no automatic payout provider is connected.
